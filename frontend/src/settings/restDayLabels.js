/** Nombres de los días con lunes = 0, compartidos por la tarjeta y el formulario. */
export const WEEKDAY_NAMES = [
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
  'domingo',
];

/** Etiquetas de la tarjeta «Días libres». */
export const FIXED_DAYS_LABEL = 'Días libres fijos';
export const LOOSE_DAYS_LABEL = 'Días de descanso disponibles';

/**
 * Nombres de los días fijos ordenados: «sábado» o «sábado y domingo».
 * Devuelve una cadena vacía si no hay días válidos.
 */
export function formatFixedDayNames(fixedDays = []) {
  const names = [...fixedDays]
    .sort((a, b) => a - b)
    .map((day) => WEEKDAY_NAMES[day])
    .filter(Boolean);

  if (names.length === 0) return '';
  if (names.length === 1) return names[0];

  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}
