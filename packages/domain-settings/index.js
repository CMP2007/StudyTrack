/**
 * Reglas puras de la configuración diaria: meta, cupo semanal de días libres,
 * vigencias por fecha, consumo de días sueltos y racha.
 *
 * No accede a disco ni a HTTP. Backend y frontend comparten estas funciones para
 * que la validación y el cálculo de descansos tengan un único criterio.
 */
import {
  DURATION_MAX,
  DURATION_MIN,
  GOAL_MINUTES,
  REST_QUOTA_MAX,
} from 'domain-constants';
import { compareDateStrings, isValidDateString } from 'domain-dates';

export { summarizeCompliance } from './compliance.js';

const DAYS_PER_WEEK = 7;
const WEEKDAY_MIN = 0;
const WEEKDAY_MAX = 6;

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** Configuración aplicada cuando no hay ninguna versión guardada. */
export const DEFAULT_SETTINGS = Object.freeze({
  goalMinutes: GOAL_MINUTES,
  quota: 0,
  fixedDays: Object.freeze([]),
});

const dateToUtcMs = (dateString) => {
  const [year, month, day] = dateString.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};

const msToDateString = (ms) => {
  const date = new Date(ms);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addDays = (dateString, amount) => msToDateString(dateToUtcMs(dateString) + amount * MS_PER_DAY);

/** Índice del día de la semana con lunes = 0 y domingo = 6. */
const weekdayIndex = (dateString) => (new Date(dateToUtcMs(dateString)).getUTCDay() + 6) % DAYS_PER_WEEK;

const startOfWeek = (dateString) => addDays(dateString, -weekdayIndex(dateString));

const endOfWeek = (dateString) => addDays(startOfWeek(dateString), DAYS_PER_WEEK - 1);

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Valida una configuración de entrada, venga del formulario o de otra vía.
 *
 * @param {unknown} input
 * @returns {{ field: string, message: string }[]} lista de errores; vacía si es válida
 */
export function validateSettingsInput(input) {
  if (!isPlainObject(input)) {
    return [{ field: 'settings', message: 'La configuración no es válida.' }];
  }

  const errors = [];

  const { goalMinutes, quota, fixedDays } = input;

  if (!Number.isInteger(goalMinutes) || goalMinutes < DURATION_MIN || goalMinutes > DURATION_MAX) {
    errors.push({
      field: 'goalMinutes',
      message: `La meta debe ser un número entero entre ${DURATION_MIN} minutos y 23:59 h.`,
    });
  }

  const quotaIsValid = Number.isInteger(quota) && quota >= 0 && quota <= REST_QUOTA_MAX;
  if (!quotaIsValid) {
    errors.push({
      field: 'quota',
      message: `El cupo semanal debe ser un número entero entre 0 y ${REST_QUOTA_MAX}.`,
    });
  }

  const daysAreValid =
    Array.isArray(fixedDays) &&
    fixedDays.every((day) => Number.isInteger(day) && day >= WEEKDAY_MIN && day <= WEEKDAY_MAX);
  const daysAreUnique = daysAreValid && new Set(fixedDays).size === fixedDays.length;

  if (!daysAreValid || !daysAreUnique) {
    errors.push({
      field: 'fixedDays',
      message: 'Los días fijos deben ser días de la semana válidos y sin repetir.',
    });
  } else if (quotaIsValid && fixedDays.length > quota) {
    errors.push({
      field: 'fixedDays',
      message: 'No puedes fijar más días libres que los definidos por semana.',
    });
  }

  return errors;
}

/**
 * Valida solo la estructura de una versión guardada y su fecha de vigencia.
 * Los rangos de negocio se validan al leer, para que la interfaz pueda arrancar
 * y permitir corregirlos desde el formulario.
 *
 * @param {unknown} version
 * @returns {{ field: string, message: string }[]}
 */
export function validateVersionShape(version) {
  if (!isPlainObject(version)) {
    return [{ field: 'version', message: 'La versión de configuración no es válida.' }];
  }

  const errors = [];

  if (!isValidDateString(version.effectiveDate)) {
    errors.push({ field: 'effectiveDate', message: 'La fecha de vigencia no es válida.' });
  }

  if (!Number.isInteger(version.goalMinutes)) {
    errors.push({ field: 'goalMinutes', message: 'La meta debe ser un número entero.' });
  }

  if (!Number.isInteger(version.quota)) {
    errors.push({ field: 'quota', message: 'El cupo semanal debe ser un número entero.' });
  }

  if (!Array.isArray(version.fixedDays) || version.fixedDays.some((day) => !Number.isInteger(day))) {
    errors.push({ field: 'fixedDays', message: 'Los días fijos deben ser números enteros.' });
  }

  return errors;
}

/**
 * Valida todas las versiones guardadas. Devuelve solo las inválidas, con su
 * fecha y sus errores, para que el servicio pueda informar y recuperarlas.
 *
 * @param {unknown} versions
 * @returns {{ effectiveDate: string|null, errors: { field: string, message: string }[] }[]}
 */
export function validateSettingsVersions(versions) {
  if (!Array.isArray(versions)) {
    return [
      {
        effectiveDate: null,
        errors: [{ field: 'versions', message: 'Las versiones de configuración no son válidas.' }],
      },
    ];
  }

  const invalid = [];

  for (const version of versions) {
    const shapeErrors = validateVersionShape(version);
    const errors = shapeErrors.length > 0 ? shapeErrors : validateSettingsInput(version);

    if (errors.length > 0) {
      invalid.push({ effectiveDate: version?.effectiveDate ?? null, errors });
    }
  }

  return invalid;
}

/**
 * Devuelve la configuración vigente en una fecha: la última versión cuya
 * vigencia no supera esa fecha. Si no hay ninguna, la configuración por defecto.
 *
 * @param {{ effectiveDate: string, goalMinutes: number, quota: number, fixedDays: number[] }[]} versions
 * @param {string} date
 * @returns {{ goalMinutes: number, quota: number, fixedDays: number[] }}
 */
export function configForDate(versions, date) {
  let current = null;

  if (Array.isArray(versions)) {
    for (const version of versions) {
      if (validateVersionShape(version).length > 0) continue;
      if (compareDateStrings(version.effectiveDate, date) > 0) continue;

      // Ante dos versiones con la misma fecha prevalece la última del archivo.
      if (!current || compareDateStrings(version.effectiveDate, current.effectiveDate) >= 0) {
        current = version;
      }
    }
  }

  if (!current) {
    return {
      goalMinutes: DEFAULT_SETTINGS.goalMinutes,
      quota: DEFAULT_SETTINGS.quota,
      fixedDays: [],
    };
  }

  return {
    goalMinutes: current.goalMinutes,
    quota: current.quota,
    fixedDays: [...current.fixedDays],
  };
}

/**
 * Añade una versión o sustituye la que tenga la misma fecha. Devuelve una copia
 * ordenada por fecha de vigencia y no muta el array de entrada.
 *
 * @param {{ effectiveDate: string }[]} versions
 * @param {{ effectiveDate: string }} version
 */
export function upsertVersion(versions, version) {
  const others = Array.isArray(versions)
    ? versions.filter((item) => item?.effectiveDate !== version.effectiveDate)
    : [];

  return [...others, version].sort((a, b) => compareDateStrings(a.effectiveDate, b.effectiveDate));
}

const minutesFor = (minutesByDate, date) => {
  if (minutesByDate instanceof Map) return minutesByDate.get(date) ?? 0;
  if (minutesByDate && typeof minutesByDate === 'object') return minutesByDate[date] ?? 0;
  return 0;
};

/**
 * Evalúa los días pedidos con la configuración vigente de cada fecha y consume
 * los días sueltos en orden cronológico dentro de cada semana natural.
 *
 * Recorre desde el lunes de la semana de la primera fecha hasta la última para
 * que el consumo de sueltos sea correcto, pero devuelve solo las fechas pedidas.
 *
 * @param {{
 *   dates: string[],
 *   minutesByDate: Map<string, number> | Record<string, number>,
 *   versions: { effectiveDate: string, goalMinutes: number, quota: number, fixedDays: number[] }[],
 *   today: string,
 * }} options
 * @returns {{ date: string, minutes: number, goalMinutes: number, goalMet: boolean, restDay: boolean, restKind: 'fixed'|'loose'|null }[]}
 */
export function evaluateDays({ dates, minutesByDate, versions, today }) {
  if (!Array.isArray(dates) || dates.length === 0) return [];

  // Para consumir bien el cupo de una semana solo hacen falta sus días desde el
  // lunes hasta cada fecha pedida. Así una consulta con fechas dispersas no
  // recorre los años intermedios.
  const targets = new Set();
  for (const date of dates) {
    for (
      let cursor = startOfWeek(date);
      compareDateStrings(cursor, date) <= 0;
      cursor = addDays(cursor, 1)
    ) {
      targets.add(cursor);
    }
  }

  const consumedByWeek = new Map();
  const byDate = new Map();

  for (const cursor of [...targets].sort(compareDateStrings)) {
    const config = configForDate(versions, cursor);
    const minutes = minutesFor(minutesByDate, cursor);
    const goalMet = minutes >= config.goalMinutes;
    const fixed = config.fixedDays.includes(weekdayIndex(cursor));

    let restDay = false;
    let restKind = null;

    if (fixed) {
      restDay = true;
      restKind = 'fixed';
    } else if (!goalMet && compareDateStrings(cursor, today) < 0) {
      // El cupo suelto es el total menos los fijos. No se reinicia al cambiar de
      // versión: lo ya consumido se descuenta del cupo nuevo (RF-23).
      const week = startOfWeek(cursor);
      const looseTotal = Math.max(0, config.quota - config.fixedDays.length);
      const consumed = consumedByWeek.get(week) ?? 0;

      if (consumed < looseTotal) {
        restDay = true;
        restKind = 'loose';
        consumedByWeek.set(week, consumed + 1);
      }
    }

    byDate.set(cursor, {
      date: cursor,
      minutes,
      goalMinutes: config.goalMinutes,
      goalMet,
      restDay,
      restKind,
    });
  }

  return dates.map((date) => byDate.get(date));
}

/**
 * Resumen de días libres de la semana en curso, independiente de la fecha de
 * referencia que se consulte en Inicio.
 *
 * @param {{
 *   versions: { effectiveDate: string, goalMinutes: number, quota: number, fixedDays: number[] }[],
 *   today: string,
 *   days: { date: string, restKind: 'fixed'|'loose'|null }[],
 * }} options
 */
export function weekRestSummary({ versions, today, days }) {
  const config = configForDate(versions, today);
  const weekStart = startOfWeek(today);
  const weekEnd = endOfWeek(today);

  const consumed = Array.isArray(days)
    ? days.filter(
      (day) =>
        day?.restKind === 'loose' &&
        compareDateStrings(day.date, weekStart) >= 0 &&
        compareDateStrings(day.date, weekEnd) <= 0,
    ).length
    : 0;

  const looseTotal = Math.max(0, config.quota - config.fixedDays.length);

  return {
    quota: config.quota,
    fixedDays: [...config.fixedDays].sort((a, b) => a - b),
    looseTotal,
    looseAvailable: Math.max(0, looseTotal - consumed),
  };
}

/**
 * Calcula la racha actual y la mejor racha a partir de los estados evaluados.
 * Los días libres no cumplidos no cuentan ni rompen; los no libres sin meta
 * rompen. Si hoy aún no alcanzó la meta, la racha sigue viva hasta el final del
 * día. `best` es el máximo histórico de la misma pasada, no un valor persistido.
 *
 * @param {{ date: string, goalMet: boolean, restDay: boolean }[]} days
 * @param {string} [today]
 * @returns {{ current: number, best: number }}
 */
export function computeStreak(days, today) {
  if (!Array.isArray(days) || days.length === 0) return { current: 0, best: 0 };

  const byDate = new Map(
    days.filter((day) => day && typeof day.date === 'string').map((day) => [day.date, day]),
  );
  if (byDate.size === 0) return { current: 0, best: 0 };

  const reference = today ?? [...byDate.keys()].sort(compareDateStrings).at(-1);
  const upToReference = [...byDate.values()]
    .filter((day) => compareDateStrings(day.date, reference) <= 0)
    .sort((a, b) => compareDateStrings(a.date, b.date));

  let run = 0;
  let best = 0;

  for (const day of upToReference) {
    if (day.goalMet) {
      run += 1;
      if (run > best) best = run;
    } else if (!day.restDay) {
      run = 0;
    }
  }

  // Si hoy ya alcanzó la meta se cuenta; si no, la racha se comprueba desde ayer
  // para no romperla antes de que termine el día. Los libres no cumplidos se
  // saltan; el primer día no libre sin meta la corta.
  let cursor = byDate.get(reference)?.goalMet ? reference : addDays(reference, -1);
  let current = 0;

  while (byDate.has(cursor)) {
    const day = byDate.get(cursor);

    if (day.goalMet) {
      current += 1;
    } else if (!day.restDay) {
      break;
    }

    cursor = addDays(cursor, -1);
  }

  return { current, best };
}
