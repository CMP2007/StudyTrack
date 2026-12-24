import { GOAL_MINUTES } from 'domain-constants';
import { compareDateStrings } from 'domain-dates';
import { validateSettingsVersions } from 'domain-settings';
import { isSameThemeName } from 'domain-themes';

import { ValidationError } from '../errors.js';
import { addDays, createId, fromDateString, todayString } from '../utils/date.js';
import { validateSessionInput } from '../sessions/sessions.validation.js';
import { validateThemeName } from '../themes/themes.validation.js';

/**
 * Datos de ejemplo que solo se cargan si el usuario los acepta y la aplicación
 * está vacía. Sirven para ver la app funcionando: racha, meta diaria, heatmap,
 * días libres, todos los periodos de estadísticas y «Todos los registros».
 *
 * Las fechas son siempre relativas al día de carga (`today`), nunca futuras.
 */
const SEED_ENTRIES = [
  { daysAgo: 0, theme: 'JavaScript', hours: 2, minutes: 0, notes: 'Repaso de closures y promesas.' },
  { daysAgo: 0, theme: 'CSS', hours: 0, minutes: 45, notes: '' },
  { daysAgo: 1, theme: 'Matemáticas', hours: 3, minutes: 30, notes: 'Ejercicios de derivadas.' },
  { daysAgo: 2, theme: 'Inglés', hours: 2, minutes: 0, notes: '' },
  { daysAgo: 2, theme: 'Historia', hours: 1, minutes: 0, notes: 'Resumen del tema 4.' },
  { daysAgo: 3, theme: 'Física', hours: 1, minutes: 30, notes: '' },
  { daysAgo: 4, theme: 'Química', hours: 3, minutes: 0, notes: 'Formulación orgánica.' },
  { daysAgo: 6, theme: 'Programación', hours: 4, minutes: 0, notes: 'Proyecto de práctica.' },
  { daysAgo: 7, theme: 'Redes', hours: 2, minutes: 0, notes: '' },
  { daysAgo: 9, theme: 'Álgebra', hours: 3, minutes: 15, notes: 'Matrices y determinantes.' },
  { daysAgo: 12, theme: 'Cálculo', hours: 2, minutes: 30, notes: '' },
  { daysAgo: 45, theme: 'JavaScript', hours: 1, minutes: 30, notes: 'Repaso de funciones y arrays.' },
  { daysAgo: 75, theme: 'Física', hours: 2, minutes: 0, notes: 'Problemas de dinámica.' },
  { daysAgo: 150, theme: 'Historia', hours: 2, minutes: 30, notes: 'Esquema de la Edad Moderna.' },
  { daysAgo: 300, theme: 'Programación', hours: 2, minutes: 0, notes: 'Primer proyecto de práctica.' },
  { daysAgo: 400, theme: 'Matemáticas', hours: 2, minutes: 0, notes: 'Repaso de límites y continuidad.' },
];

/** Configuración inicial: domingo fijo y un día suelto semanal. */
const SEED_SETTINGS = Object.freeze({
  goalMinutes: GOAL_MINUTES,
  quota: 2,
  fixedDays: Object.freeze([6]),
});

const SUNDAY_WEEKDAY = 0;

/**
 * Entradas por defecto más una clase en el domingo más reciente para que los
 * días libres fijos tengan actividad. El día se calcula con la fecha local.
 */
function defaultSeedEntries(today) {
  const daysAgo = (fromDateString(today).getDay() - SUNDAY_WEEKDAY + 7) % 7;

  return [
    ...SEED_ENTRIES,
    {
      daysAgo,
      theme: 'Inglés',
      hours: 0,
      minutes: 30,
      notes: 'Lectura y vocabulario en día libre.',
    },
  ];
}

/**
 * Construye la semilla validando cada temática, cada clase y la configuración
 * inicial con las mismas reglas que la API. Devuelve `{ themes, sessions, settings }`;
 * las clases referencian sus temáticas por `themeId` y comparten una única
 * temática por nombre normalizado.
 *
 * `entries` es un punto de inyección para los tests y `today` fija el día de
 * referencia para que las fechas sean reproducibles.
 */
export function buildSeed(entries, { today = todayString() } = {}) {
  const seedEntries = entries ?? defaultSeedEntries(today);
  const now = new Date().toISOString();
  const themes = [];
  const sessions = [];
  let effectiveDate = today;

  for (const entry of seedEntries) {
    const name = validateThemeName(entry.theme);
    let theme = themes.find((candidate) => isSameThemeName(candidate.name, name));

    if (!theme) {
      theme = { id: createId(), name };
      themes.push(theme);
    }

    const date = addDays(today, -entry.daysAgo);
    if (compareDateStrings(date, effectiveDate) < 0) {
      effectiveDate = date;
    }

    const data = validateSessionInput({
      themeId: theme.id,
      date,
      hours: entry.hours,
      minutes: entry.minutes,
      notes: entry.notes,
    }, today);

    sessions.push({
      id: createId(),
      ...data,
      createdAt: now,
      updatedAt: now,
    });
  }

  const settings = {
    effectiveDate,
    goalMinutes: SEED_SETTINGS.goalMinutes,
    quota: SEED_SETTINGS.quota,
    fixedDays: [...SEED_SETTINGS.fixedDays],
  };
  const settingsErrors = validateSettingsVersions([settings]);

  if (settingsErrors.length > 0) {
    throw new ValidationError(settingsErrors[0].errors[0].message);
  }

  return { themes, sessions, settings };
}
