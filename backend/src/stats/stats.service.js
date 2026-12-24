// @ts-check
import { ValidationError } from '../errors.js';
import { sessionsRepository } from '../sessions/sessions.repository.js';
import { settingsService } from '../settings/settings.service.js';
import { themesRepository } from '../themes/themes.repository.js';
import {
  addDays,
  enumerateDays,
  getAllRange,
  getRange,
  isValidPeriod,
  startOfWeek,
  todayString,
} from '../utils/date.js';
import { GOAL_MINUTES, HEATMAP_PERIODS, PERIODS } from 'domain-constants';
import {
  clampDateRange,
  compareDateStrings,
  isValidDateString,
  RANGE_CLAMP_NOTICE,
} from 'domain-dates';
import {
  computeStreak,
  evaluateDays,
  summarizeCompliance,
  weekRestSummary,
} from 'domain-settings';

/** Constante de meta diaria por defecto (3 h). */
export { GOAL_MINUTES };

function sumByDate(sessions) {
  const map = new Map();
  for (const session of sessions) {
    map.set(session.date, (map.get(session.date) ?? 0) + session.durationMinutes);
  }
  return map;
}

function totalMinutes(sessions) {
  return sessions.reduce((total, session) => total + session.durationMinutes, 0);
}

function groupBySubject(sessions, themeNames) {
  const map = new Map();
  for (const session of sessions) {
    const entry = map.get(session.themeId) ?? {
      themeId: session.themeId,
      name: themeNames.get(session.themeId),
      minutes: 0,
      sessions: 0,
    };
    entry.minutes += session.durationMinutes;
    entry.sessions += 1;
    map.set(session.themeId, entry);
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes);
}

/** Mapa `themeId → nombre` actual; falla si una clase referencia una temática inexistente. */
function buildThemeNames(sessions, themes) {
  const names = new Map(themes.map((theme) => [theme.id, theme.name]));

  for (const session of sessions) {
    if (!names.has(session.themeId)) {
      throw new Error(`La clase ${session.id} referencia una temática inexistente.`);
    }
  }

  return names;
}

function findLongest(sessions) {
  return sessions.reduce(
    (longest, session) => (!longest || session.durationMinutes > longest.durationMinutes ? session : longest),
    null,
  );
}

/** Enumeración interna sin el límite de rango de las entradas de usuario. */
function enumerateAllDays(from, to) {
  const days = [];
  for (let cursor = from; compareDateStrings(cursor, to) <= 0; cursor = addDays(cursor, 1)) {
    days.push(cursor);
  }
  return days;
}

/**
 * Firma de los estados que influyen en la racha. Incluye la meta, si se cumplió
 * y si el día era libre; así la caché no devuelve un resultado obsoleto.
 */
function streakSignature(days) {
  if (!Array.isArray(days)) return '';

  return days
    .map((day) =>
      typeof day === 'string'
        ? day
        : `${day.date}:${day.goalMinutes}:${day.goalMet ? 1 : 0}:${day.restDay ? 1 : 0}`,
    )
    .join(',');
}

/**
 * Memoiza el cálculo de la racha. La clave incluye el día de referencia y la
 * firma de los estados, así que se recalcula si cambian los datos o el día.
 */
export function createStreakMemo(compute = computeStreak) {
  let lastKey = null;
  let lastResult = null;

  return (days, today) => {
    const key = `${today}|${streakSignature(days)}`;
    if (key !== lastKey) {
      lastResult = compute(days, today);
      lastKey = key;
    }
    return lastResult;
  };
}

const streakMemo = createStreakMemo();

export const statsService = {
  /** @returns {Promise<import('domain-contracts').Stats>} */
  async getStats({ period, date, heatmap, heatmapDate } = {}) {
    if (period !== undefined && !isValidPeriod(period)) {
      throw new ValidationError(`Periodo inválido. Valores permitidos: ${PERIODS.join(', ')}.`);
    }
    if (heatmap !== undefined && !HEATMAP_PERIODS.includes(heatmap)) {
      throw new ValidationError(
        `Periodo del heatmap inválido. Valores permitidos: ${HEATMAP_PERIODS.join(', ')}.`,
      );
    }

    // Validación de fecha de referencia
    const reference = date && isValidDateString(date) ? date : todayString();
    if (date && !isValidDateString(date)) {
      throw new ValidationError('La fecha de referencia no es válida.');
    }

    // Validación de fecha del calendario
    const heatmapReference = heatmapDate && isValidDateString(heatmapDate) ? heatmapDate : reference;
    if (heatmapDate && !isValidDateString(heatmapDate)) {
      throw new ValidationError('La fecha del calendario no es válida.');
    }

    const periodKey = period ?? 'week';
    const heatmapKey = heatmap ?? 'week';
    const today = todayString();

    const [sessions, themes, versions] = await Promise.all([
      sessionsRepository.findAll(),
      themesRepository.findAll(),
      settingsService.getVersions(),
    ]);
    const themeNames = buildThemeNames(sessions, themes);

    // Las clases futuras preexistentes se conservan y se listan, pero no
    // participan en ninguna métrica histórica ni de periodo.
    const eligibleSessions = sessions.filter(
      (session) => compareDateStrings(session.date, today) <= 0,
    );

    const totalsByDate = sumByDate(eligibleSessions);
    const sessionDates = [...totalsByDate.keys()];
    const firstRecord = sessionDates.length > 0
      ? sessionDates.reduce((min, value) => (compareDateStrings(value, min) < 0 ? value : min))
      : null;

    // Calcular periodRange y heatmapRange
    const periodRange = periodKey === 'all'
      ? getAllRange(sessionDates, today)
      : getRange(periodKey, reference);
    const heatmapRange = getRange(heatmapKey, heatmapReference);

    // Recortar periodRange y heatmapRange usando clampDateRange
    const periodClamped = clampDateRange(periodRange.from, periodRange.to);
    const heatmapClamped = clampDateRange(heatmapRange.from, heatmapRange.to);

    const periodSessions = eligibleSessions.filter(
      (session) => session.date >= periodClamped.from && session.date <= periodClamped.to,
    );

    // La racha necesita todos los días desde la primera clase hasta hoy para no
    // confundir un hueco con un día libre. El resto de fechas (referencia,
    // calendario y semana en curso) se evalúan en la misma pasada.
    const firstRelevant = firstRecord ?? today;
    const historyStart = startOfWeek(compareDateStrings(firstRelevant, today) < 0 ? firstRelevant : today);
    const historyDates = enumerateAllDays(historyStart, today);

    const weekStart = startOfWeek(today);
    const currentWeekDates = enumerateAllDays(weekStart, addDays(weekStart, 6));
    const heatmapDates = enumerateDays(heatmapClamped.from, heatmapClamped.to);

    // Un periodo sin registros no define días libres. En el resto se evalúan
    // todos los días del periodo hasta hoy para detectar fijos y sueltos.
    const emptyAllPeriod = periodKey === 'all' && eligibleSessions.length === 0;
    const restWindowEnd = compareDateStrings(periodClamped.to, today) <= 0
      ? periodClamped.to
      : today;
    const periodDates = !emptyAllPeriod && compareDateStrings(periodClamped.from, restWindowEnd) <= 0
      ? enumerateAllDays(periodClamped.from, restWindowEnd)
      : [];

    const wanted = [
      ...new Set([
        ...historyDates,
        ...heatmapDates,
        ...currentWeekDates,
        ...sessionDates,
        ...periodDates,
        ...(reference ? [reference] : []),
      ]),
    ].sort(compareDateStrings);

    const states = evaluateDays({ dates: wanted, minutesByDate: totalsByDate, versions, today });
    const byDate = new Map(states.map((state) => [state.date, state]));

    const stateFor = (date) => byDate.get(date);

    const activityDates = new Set(sessionDates);
    const globalCompliance = summarizeCompliance({
      states,
      activityDates,
      firstRecord,
      from: firstRecord ?? today,
      to: today,
      today,
    });

    const periodCompliance = periodKey === 'all'
      ? globalCompliance
      : summarizeCompliance({
        states,
        activityDates,
        firstRecord,
        from: periodClamped.from,
        to: periodClamped.to,
        today,
      });

    // Global: días con clases y meta, solo con sesiones elegibles.
    const goalDays = globalCompliance.goalDays;
    const restDays = sessionDates.filter((sessionDate) => {
      const state = stateFor(sessionDate);
      return state?.restDay && !state.goalMet;
    }).length;

    const streakStates = states.filter(
      (state) => compareDateStrings(state.date, today) <= 0,
    );

    const periodTotals = sumByDate(periodSessions);
    const activeDaysInPeriod = periodTotals.size;
    const goalDaysInPeriod = periodCompliance.goalDays;

    const periodRestDates = periodDates.filter((date) => stateFor(date)?.restDay);
    const periodRestDateSet = new Set(periodRestDates);
    const totalDaysInPeriod = new Set([...periodTotals.keys(), ...periodRestDates]).size;
    const periodMinutes = totalMinutes(periodSessions);
    const averageActiveDayMinutes = activeDaysInPeriod > 0
      ? Math.round(periodMinutes / activeDaysInPeriod)
      : null;
    const averageTotalDayMinutes = totalDaysInPeriod > 0
      ? Math.round(periodMinutes / totalDaysInPeriod)
      : null;
    const compliancePercent = periodCompliance.compliancePercent;

    const restSessions = periodSessions.filter((session) => periodRestDateSet.has(session.date));
    const restPeriod = {
      takenDays: periodRestDates.length,
      activeDays: new Set(restSessions.map((session) => session.date)).size,
      goalDays: periodRestDates.filter((date) => stateFor(date)?.goalMet).length,
      totalMinutes: totalMinutes(restSessions),
      topSubjects: groupBySubject(restSessions, themeNames).slice(0, 3),
    };

    const longest = findLongest(periodSessions);

    const referenceState = stateFor(reference);
    const todayMinutes = totalsByDate.get(reference) ?? 0;

    // Determinar si hubo recorte
    const notice = (periodClamped.clamped || heatmapClamped.clamped)
      ? RANGE_CLAMP_NOTICE
      : null;

    return {
      period: {
        key: periodRange.key,
        label: periodRange.label,
        from: periodClamped.from,
        to: periodClamped.to,
      },
      summary: {
        totalMinutes: periodMinutes,
        totalSessions: periodSessions.length,
        activeDays: activeDaysInPeriod,
        goalDays: goalDaysInPeriod,
        lostDays: periodCompliance.lostDays,
        withoutGoalDays: periodCompliance.withoutGoalDays,
        computableDays: periodCompliance.computableDays,
        totalDays: totalDaysInPeriod,
        averageActiveDayMinutes,
        averageTotalDayMinutes,
        compliancePercent,
        longestClass: longest
          ? {
            id: longest.id,
            themeId: longest.themeId,
            name: themeNames.get(longest.themeId),
            date: longest.date,
            durationMinutes: longest.durationMinutes,
          }
          : null,
        subjects: groupBySubject(periodSessions, themeNames),
      },
      global: {
        totalMinutes: totalMinutes(eligibleSessions),
        totalSessions: eligibleSessions.length,
        activeDays: totalsByDate.size,
        goalDays,
        restDays,
        lostDays: globalCompliance.lostDays,
        computableDays: globalCompliance.computableDays,
        compliancePercent: globalCompliance.compliancePercent,
        streak: streakMemo(streakStates, today),
      },
      restPeriod,
      today: {
        date: reference,
        minutes: todayMinutes,
        goalMinutes: referenceState?.goalMinutes ?? GOAL_MINUTES,
        goalMet: referenceState?.goalMet ?? false,
        restDay: referenceState?.restDay ?? false,
      },
      heatmap: {
        range: heatmapRange.key,
        label: heatmapRange.label,
        from: heatmapClamped.from,
        to: heatmapClamped.to,
        days: heatmapDates.map((day) => {
          const state = stateFor(day);
          return {
            date: day,
            minutes: state?.minutes ?? 0,
            goalMinutes: state?.goalMinutes ?? GOAL_MINUTES,
            goalMet: state?.goalMet ?? false,
            restDay: state?.restDay ?? false,
          };
        }),
      },
      rest: weekRestSummary({
        versions,
        today,
        days: currentWeekDates.map((day) => stateFor(day)),
      }),
      notice,
    };
  },
};
