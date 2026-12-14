/** Porcentajes seguros para las métricas de Estadísticas. */

/**
 * Parte sobre total en escala 0–100. Sin total válido devuelve 0 para no
 * propagar `NaN` ni `Infinity`.
 *
 * @param {number} part
 * @param {number} total
 * @returns {number}
 */
export function percentOf(part, total) {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;

  return (Math.max(0, part) / total) * 100;
}

/**
 * Porcentaje redondeado al entero más cercano.
 *
 * @param {number} part
 * @param {number} total
 * @returns {number}
 */
export function roundPercent(part, total) {
  return Math.round(percentOf(part, total));
}

/**
 * Porcentaje legible. Si hay tiempo pero el entero redondeado es 0, usa «<1 %».
 *
 * @param {number} part
 * @param {number} total
 * @returns {string}
 */
export function formatPercent(part, total) {
  const rounded = roundPercent(part, total);
  const hasTime = Number.isFinite(part) && part > 0;
  const hasTotal = Number.isFinite(total) && total > 0;

  if (hasTime && hasTotal && rounded === 0) return '<1 %';

  return `${rounded} %`;
}
