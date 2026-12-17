// @ts-check
import { DURATION_MAX, DURATION_MIN, NOTES_MAX } from 'domain-constants';
import { isValidDateString } from 'domain-dates';

/** Tiempo máximo del cronómetro: 23:59:00 (1439 minutos). */
export const MAX_SECONDS = DURATION_MAX * 60;

/** Periodo de actualización y guardado según la visibilidad de la página. */
export const VISIBLE_TICK_MS = 1000;
export const HIDDEN_TICK_MS = 60000;

const pad = (value) => String(value).padStart(2, '0');

/**
 * Formatea segundos como `HH:MM:SS`. Recorta al rango válido para que un valor
 * corrupto nunca pinte un reloj negativo ni mayor que el máximo.
 *
 * @param {number} seconds
 * @returns {string}
 */
export function formatTimer(seconds) {
  const safe = Number.isFinite(seconds)
    ? Math.max(0, Math.min(MAX_SECONDS, Math.floor(seconds)))
    : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;

  return `${pad(hours)}:${pad(minutes)}:${pad(rest)}`;
}

/**
 * Duración propuesta: segundos redondeados al minuto más cercano.
 *
 * @param {number} seconds
 * @returns {number}
 */
export function proposedMinutes(seconds) {
  if (!Number.isFinite(seconds)) return 0;
  return Math.round(Math.max(0, seconds) / 60);
}

/**
 * @param {number} minutes
 * @returns {boolean}
 */
export function isBelowMinimum(minutes) {
  return minutes < DURATION_MIN;
}

/**
 * Segundos reales transcurridos desde un instante, sin acumular ticks. El
 * throttling de una pestaña oculta no provoca deriva.
 *
 * @param {number} baseSeconds
 * @param {number} startedAt
 * @param {number} now
 * @returns {number}
 */
export function elapsedSeconds(baseSeconds, startedAt, now) {
  // Un salto hacia atrás del reloj del sistema nunca resta tiempo ya medido.
  return Math.max(baseSeconds, baseSeconds + Math.floor((now - startedAt) / 1000));
}

/**
 * Valida y normaliza el estado guardado en el navegador. Devuelve `null` si no
 * encaja; no lanza. Un tiempo acumulado en el máximo se normaliza a `stopped`.
 *
 * @param {unknown} value
 * @returns {{ version: 1, themeId: string, notes: string, startedOn: string,
 *   status: 'running' | 'paused' | 'stopped', accumulatedSeconds: number } | null}
 */
export function validateStoredTimer(value) {
  if (!value || typeof value !== 'object') return null;

  const candidate = /** @type {Record<string, unknown>} */ (value);

  if (candidate.version !== 1) return null;
  if (typeof candidate.themeId !== 'string' || candidate.themeId === '') return null;
  if (typeof candidate.notes !== 'string' || candidate.notes.length > NOTES_MAX) return null;
  if (!isValidDateString(candidate.startedOn)) return null;
  if (candidate.status !== 'running' && candidate.status !== 'paused') return null;

  const seconds = candidate.accumulatedSeconds;
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_SECONDS) return null;

  return {
    version: 1,
    themeId: candidate.themeId,
    notes: candidate.notes,
    startedOn: candidate.startedOn,
    status: seconds === MAX_SECONDS ? 'stopped' : candidate.status,
    accumulatedSeconds: seconds,
  };
}
