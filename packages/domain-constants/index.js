/** Constantes de dominio compartidas entre backend y frontend. */

export const GOAL_MINUTES = 180;

export const THEME_NAME_MAX = 80;
export const NOTES_MAX = 500;
export const DURATION_MIN = 15;
export const HOURS_MAX = 23;
export const MINUTES_MAX = 59;
export const DURATION_MAX = HOURS_MAX * 60 + MINUTES_MAX;

/** Límites de la configuración diaria. */
export const REST_QUOTA_MAX = 6;
export const HEALTH_WARNING_MINUTES = 600;

export const PERIODS = ['day', 'week', '2w', 'month', '3m', '6m', '12m', 'year', 'all'];

/** Periodos admitidos por el calendario de actividad; «Todos los registros» no lo es. */
export const HEATMAP_PERIODS = PERIODS.filter((period) => period !== 'all');

export const PERIOD_OPTIONS = [
  { key: 'day', label: 'Día' },
  { key: 'week', label: 'Semana' },
  { key: '2w', label: '2 semanas' },
  { key: 'month', label: 'Mes' },
  { key: '3m', label: '3 meses' },
  { key: '6m', label: '6 meses' },
  { key: '12m', label: 'Últimos 12 meses' },
  { key: 'year', label: 'Año natural' },
  { key: 'all', label: 'Todos los registros' },
];
