import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DURATION_MAX, DURATION_MIN, NOTES_MAX, THEME_NAME_MAX } from 'domain-constants';
import { isValidDateString } from 'domain-dates';
import { validateSettingsVersions } from 'domain-settings';
import { normalizeThemeName } from 'domain-themes';

import { buildSeed } from '../../src/seed/seed.js';
import { addDays, fromDateString, getAllRange, getRange } from '../../src/utils/date.js';

describe('buildSeed · validez de la semilla (B4-5)', () => {
  it('genera temáticas y clases que cumplen las reglas de dominio', () => {
    const { themes, sessions } = buildSeed();

    assert.ok(themes.length > 0);
    assert.ok(sessions.length > 0);

    for (const theme of themes) {
      assert.equal(typeof theme.id, 'string');
      assert.ok(theme.name.length > 0);
      assert.ok(theme.name.length <= THEME_NAME_MAX);
    }

    for (const session of sessions) {
      assert.equal(typeof session.id, 'string');
      assert.equal(typeof session.themeId, 'string');
      assert.ok(themes.some((theme) => theme.id === session.themeId));
      assert.equal('title' in session, false);
      assert.ok(isValidDateString(session.date));
      assert.ok(session.notes.length <= NOTES_MAX);
      assert.ok(session.durationMinutes >= DURATION_MIN);
      assert.ok(session.durationMinutes <= DURATION_MAX);
    }
  });

  it('crea una sola temática por nombre normalizado', () => {
    const { themes, sessions } = buildSeed([
      { daysAgo: 0, theme: 'Matemáticas', hours: 1, minutes: 0, notes: '' },
      { daysAgo: 1, theme: '  matematicas  ', hours: 2, minutes: 0, notes: '' },
    ]);

    assert.equal(themes.length, 1);
    assert.equal(themes[0].name, 'Matemáticas');
    assert.equal(sessions.length, 2);
    assert.ok(sessions.every((session) => session.themeId === themes[0].id));
  });

  it('conserva temáticas distintas al cambiar la ñ por la n', () => {
    const { themes } = buildSeed([
      { daysAgo: 0, theme: 'Año', hours: 1, minutes: 0, notes: '' },
      { daysAgo: 1, theme: 'Ano', hours: 1, minutes: 0, notes: '' },
    ]);

    assert.equal(themes.length, 2);
    assert.deepEqual(themes.map((theme) => normalizeThemeName(theme.name)).sort(), ['ano', 'año']);
  });

  it('rechaza una entrada con la temática vacía antes de persistirla', () => {
    assert.throws(
      () => buildSeed([{ daysAgo: 0, theme: '   ', hours: 1, minutes: 0, notes: '' }]),
      { name: 'ValidationError', message: 'El nombre de la temática es obligatorio.' },
    );
  });

  it('rechaza una entrada con duración menor que el mínimo', () => {
    assert.throws(
      () => buildSeed([{ daysAgo: 0, theme: 'JavaScript', hours: 0, minutes: 5, notes: '' }]),
      { name: 'ValidationError', message: 'La clase debe durar al menos 15 minutos.' },
    );
  });
});

const FIXED_DATES = ['2026-01-15', '2026-12-31', '2024-02-29', '2026-06-07'];

describe('buildSeed · semilla relativa y por periodos', () => {
  it('genera entre 15 y 20 clases con fechas no futuras', () => {
    for (const today of FIXED_DATES) {
      const { sessions } = buildSeed(undefined, { today });

      assert.ok(sessions.length >= 15, `${today}: ${sessions.length} clases`);
      assert.ok(sessions.length <= 20, `${today}: ${sessions.length} clases`);
      for (const session of sessions) {
        assert.ok(session.date <= today, `${today}: fecha futura ${session.date}`);
      }
    }
  });

  it('reparte las clases en todos los periodos de estadísticas y del calendario', () => {
    for (const today of FIXED_DATES) {
      const { sessions } = buildSeed(undefined, { today });
      const dates = sessions.map((session) => session.date);

      for (const period of ['day', 'week', '2w', 'month', '3m', '6m', '12m', 'year']) {
        const { from, to } = getRange(period, today);
        assert.ok(
          dates.some((date) => date >= from && date <= to),
          `${today}: sin clases en el periodo ${period}`,
        );
      }

      const allRange = getAllRange(dates, today);
      assert.ok(dates.some((date) => date >= allRange.from && date <= allRange.to));
      assert.ok(
        dates.some((date) => date < addDays(today, -365)),
        `${today}: falta una clase de más de un año`,
      );
    }
  });

  it('incluye una configuración inicial válida con días libres y una clase en domingo', () => {
    for (const today of FIXED_DATES) {
      const { sessions, settings } = buildSeed(undefined, { today });

      assert.deepEqual(validateSettingsVersions([settings]), []);
      assert.equal(settings.goalMinutes, 180);
      assert.equal(settings.quota, 2);
      assert.deepEqual(settings.fixedDays, [6]);
      assert.ok(
        sessions.some((session) => fromDateString(session.date).getDay() === 0),
        `${today}: sin clase en domingo`,
      );

      const oldestDate = sessions.map((session) => session.date).sort()[0];
      assert.equal(settings.effectiveDate, oldestDate);
    }
  });

  it('valida las fechas de la semilla contra su today fijo y no contra el reloj real', () => {
    const { sessions } = buildSeed(
      [{ daysAgo: 0, theme: 'Matemáticas', hours: 1, minutes: 0, notes: '' }],
      { today: '2099-06-15' },
    );
    assert.equal(sessions[0].date, '2099-06-15');

    assert.throws(
      () =>
        buildSeed(
          [{ daysAgo: -1, theme: 'Matemáticas', hours: 1, minutes: 0, notes: '' }],
          { today: '2026-06-07' },
        ),
      {
        name: 'ValidationError',
        message: 'La fecha de la clase no puede ser posterior a hoy.',
      },
    );
  });
});
