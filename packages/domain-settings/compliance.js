/**
 * Clasificación pura de días perdidos y porcentaje de cumplimiento.
 *
 * Recibe los estados ya evaluados por fecha y las fechas con actividad. No
 * accede a disco ni al reloj: las reglas de hoy y de límites llegan como
 * parámetros para que Inicio y Estadísticas compartan el mismo criterio.
 */
import { compareDateStrings } from 'domain-dates';

/**
 * @param {{
 *   states: { date: string, goalMet: boolean, restDay: boolean }[],
 *   activityDates: Iterable<string>,
 *   firstRecord: string|null,
 *   from: string,
 *   to: string,
 *   today: string,
 * }} options
 * @returns {{
 *   goalDays: number,
 *   withoutGoalDays: number,
 *   lostDays: number,
 *   computableDays: number,
 *   compliancePercent: number,
 * }}
 */
export function summarizeCompliance({ states, activityDates, firstRecord, from, to, today }) {
  const empty = {
    goalDays: 0,
    withoutGoalDays: 0,
    lostDays: 0,
    computableDays: 0,
    compliancePercent: 0,
  };

  if (!firstRecord || !Array.isArray(states) || states.length === 0) return empty;

  const activity = activityDates instanceof Set ? activityDates : new Set(activityDates ?? []);
  const start = compareDateStrings(from, firstRecord) > 0 ? from : firstRecord;
  const end = compareDateStrings(to, today) < 0 ? to : today;

  let goalDays = 0;
  let withoutGoalDays = 0;
  let lostDays = 0;

  for (const state of states) {
    if (!state || typeof state.date !== 'string') continue;

    const { date } = state;
    if (compareDateStrings(date, start) < 0 || compareDateStrings(date, end) > 0) continue;

    // Hoy sin clases todavía no se evalúa: espera a que termine el día.
    if (compareDateStrings(date, today) === 0 && !activity.has(date)) continue;

    if (state.goalMet) {
      goalDays += 1;
    } else if (state.restDay) {
      // Un día libre sin meta no cuenta como perdido ni como computable.
      continue;
    } else if (activity.has(date)) {
      withoutGoalDays += 1;
    } else {
      lostDays += 1;
    }
  }

  const computableDays = goalDays + withoutGoalDays + lostDays;
  const compliancePercent = computableDays > 0
    ? Math.round((goalDays / computableDays) * 100)
    : 0;

  return { goalDays, withoutGoalDays, lostDays, computableDays, compliancePercent };
}
