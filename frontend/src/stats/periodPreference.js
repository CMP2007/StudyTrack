import { PERIODS } from 'domain-constants';

/** Claves versionadas del periodo recordado por pestaña. */
export const STORAGE_KEYS = {
  home: 'studytrack.period.home.v1',
  stats: 'studytrack.period.stats.v1',
};

export const DEFAULT_PERIOD = 'week';

/** Periodos que ofrece cada pestaña. Inicio no incluye el día suelto ni el histórico. */
const ALLOWED_PERIODS = {
  home: PERIODS.filter((period) => period !== 'day' && period !== 'all'),
  stats: PERIODS,
};

/** Devuelve el almacén local del navegador o `null` si no está disponible. */
export function defaultStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Lee el periodo guardado para una pestaña.
 *
 * Un valor ausente, desconocido o no admitido cae en `week`. Si el almacén no
 * está disponible o lanza, la vista arranca igualmente con el valor por defecto.
 *
 * @param {'home' | 'stats'} view
 * @param {Storage | null} [storage]
 * @returns {string}
 */
export function readStoredPeriod(view, storage = defaultStorage()) {
  const key = STORAGE_KEYS[view];
  if (!key || !storage) return DEFAULT_PERIOD;

  let raw;
  try {
    raw = storage.getItem(key);
  } catch {
    return DEFAULT_PERIOD;
  }

  return isAllowed(view, raw) ? raw : DEFAULT_PERIOD;
}

/**
 * Guarda el periodo de una pestaña sin lanzar hacia la vista.
 *
 * @param {'home' | 'stats'} view
 * @param {string} period
 * @param {Storage | null} [storage]
 * @returns {boolean} `true` si se escribió.
 */
export function saveStoredPeriod(view, period, storage = defaultStorage()) {
  const key = STORAGE_KEYS[view];
  if (!key || !storage || !isAllowed(view, period)) return false;

  try {
    storage.setItem(key, period);
    return true;
  } catch {
    return false;
  }
}

function isAllowed(view, period) {
  return ALLOWED_PERIODS[view]?.includes(period) ?? false;
}
