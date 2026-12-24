import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ContractError,
  assertSession,
  assertSessionList,
  assertSettings,
  assertStats,
  assertTheme,
  assertThemeList,
  validateSession,
  validateSessionList,
  validateSettings,
  validateStats,
  validateTheme,
  validateThemeList,
} from '../index.js';

function buildTheme(overrides = {}) {
  return {
    id: 'theme-1',
    name: 'Matemáticas',
    sessionCount: 2,
    ...overrides,
  };
}

function buildSession(overrides = {}) {
  return {
    id: 'session-1',
    themeId: 'theme-1',
    themeName: 'Matemáticas',
    date: '2026-10-15',
    durationMinutes: 120,
    notes: '',
    createdAt: '2026-10-15T10:00:00.000Z',
    updatedAt: '2026-10-15T10:00:00.000Z',
    ...overrides,
  };
}

function buildSettings(overrides = {}) {
  return {
    goalMinutes: 180,
    quota: 2,
    fixedDays: [5],
    ...overrides,
  };
}

function buildStats(overrides = {}) {
  return {
    period: { key: 'week', label: 'Semana actual', from: '2026-10-12', to: '2026-10-18' },
    summary: {
      totalMinutes: 240,
      totalSessions: 2,
      activeDays: 2,
      goalDays: 1,
      lostDays: 1,
      withoutGoalDays: 1,
      computableDays: 3,
      totalDays: 3,
      averageActiveDayMinutes: 120,
      averageTotalDayMinutes: 80,
      compliancePercent: 33,
      longestClass: {
        id: 'session-1',
        themeId: 'theme-1',
        name: 'Matemáticas',
        date: '2026-10-15',
        durationMinutes: 120,
      },
      subjects: [{ themeId: 'theme-1', name: 'Matemáticas', minutes: 240, sessions: 2 }],
    },
    global: {
      totalMinutes: 1440,
      totalSessions: 10,
      activeDays: 8,
      goalDays: 6,
      restDays: 1,
      lostDays: 2,
      computableDays: 10,
      compliancePercent: 60,
      streak: { current: 2, best: 5 },
    },
    restPeriod: {
      takenDays: 1,
      activeDays: 1,
      goalDays: 0,
      totalMinutes: 60,
      topSubjects: [{ themeId: 'theme-1', name: 'Matemáticas', minutes: 60, sessions: 1 }],
    },
    today: {
      date: '2026-10-15',
      minutes: 120,
      goalMinutes: 180,
      goalMet: false,
      restDay: false,
    },
    heatmap: {
      range: 'week',
      label: 'Semana actual',
      from: '2026-10-12',
      to: '2026-10-18',
      days: [
        { date: '2026-10-12', minutes: 0, goalMinutes: 180, goalMet: false, restDay: false },
        { date: '2026-10-13', minutes: 200, goalMinutes: 180, goalMet: true, restDay: false },
      ],
    },
    rest: { quota: 2, fixedDays: [5], looseTotal: 1, looseAvailable: 1 },
    notice: null,
    ...overrides,
  };
}

describe('domain-contracts · métricas', () => {
  it('acepta una respuesta válida', () => {
    assert.deepEqual(validateStats(buildStats()), []);
  });

  it('acepta la clase más larga nula', () => {
    const stats = buildStats();
    stats.summary.longestClass = null;

    assert.deepEqual(validateStats(stats), []);
  });

  it('acepta promedios nulos cuando no hay denominador', () => {
    const stats = buildStats();
    stats.summary.averageActiveDayMinutes = null;
    stats.summary.averageTotalDayMinutes = null;

    assert.deepEqual(validateStats(stats), []);
  });

  it('señala un promedio ausente con su ruta', () => {
    const stats = buildStats();
    delete stats.summary.averageActiveDayMinutes;

    const issues = validateStats(stats);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /summary\.averageActiveDayMinutes/);
  });

  it('señala un bloque de días libres incompleto con su ruta', () => {
    const stats = buildStats();
    delete stats.restPeriod.takenDays;

    const issues = validateStats(stats);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /restPeriod\.takenDays/);
  });

  it('tolera campos adicionales', () => {
    const stats = buildStats({ extra: 'permitido' });
    stats.summary.extra = 42;

    assert.deepEqual(validateStats(stats), []);
  });

  it('señala un campo ausente con su ruta', () => {
    const stats = buildStats();
    delete stats.summary.totalMinutes;

    const issues = validateStats(stats);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /summary\.totalMinutes/);
  });

  it('señala un campo renombrado con su ruta', () => {
    const stats = buildStats();
    stats.global.racha = stats.global.streak;
    delete stats.global.streak;

    const issues = validateStats(stats);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /global\.streak/);
  });

  it('señala un tipo incorrecto con su ruta', () => {
    const stats = buildStats();
    stats.today.goalMet = 'sí';

    const issues = validateStats(stats);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /today\.goalMet/);
  });

  it('acepta notice como texto o nulo', () => {
    assert.deepEqual(validateStats(buildStats({ notice: 'Recortado' })), []);
    assert.deepEqual(validateStats(buildStats({ notice: null })), []);
  });

  it('señala un tipo incorrecto en notice', () => {
    const stats = buildStats({ notice: 123 });
    const issues = validateStats(stats);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /notice/);
  });

  it('señala el elemento inválido de una lista con índice y campo', () => {
    const stats = buildStats();
    stats.heatmap.days[1].minutes = 'mucho';

    const issues = validateStats(stats);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /heatmap\.days\[1\]\.minutes/);
  });

  it('señala los campos de temática en la clase más larga y en las materias', () => {
    const longest = buildStats();
    delete longest.summary.longestClass.themeId;
    assert.match(validateStats(longest)[0], /summary\.longestClass\.themeId/);

    const subjects = buildStats();
    delete subjects.summary.subjects[0].name;
    assert.match(validateStats(subjects)[0], /summary\.subjects\[0\]\.name/);
  });

  it('rechaza un cuerpo que no es un objeto', () => {
    const issues = validateStats(null);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /la respuesta debe ser un objeto/);
  });

  it('exige los campos nuevos de descansos y metas por día', () => {
    const withoutRestDays = buildStats();
    delete withoutRestDays.global.restDays;
    assert.match(validateStats(withoutRestDays)[0], /global\.restDays/);

    const withoutTodayRest = buildStats();
    delete withoutTodayRest.today.restDay;
    assert.match(validateStats(withoutTodayRest)[0], /today\.restDay/);

    const withoutDayGoal = buildStats();
    delete withoutDayGoal.heatmap.days[0].goalMinutes;
    assert.match(validateStats(withoutDayGoal)[0], /heatmap\.days\[0\]\.goalMinutes/);

    const withoutDayRest = buildStats();
    delete withoutDayRest.heatmap.days[0].restDay;
    assert.match(validateStats(withoutDayRest)[0], /heatmap\.days\[0\]\.restDay/);

    const withoutRest = buildStats();
    delete withoutRest.rest;
    assert.match(validateStats(withoutRest)[0], /rest/);
  });

  it('exige los campos del resumen semanal de descansos', () => {
    const stats = buildStats();
    delete stats.rest.looseAvailable;

    assert.match(validateStats(stats)[0], /rest\.looseAvailable/);
  });

  it('exige los campos de días perdidos y cumplimiento con su ruta', () => {
    const missingFields = [
      ['global.lostDays', (stats) => delete stats.global.lostDays],
      ['global.computableDays', (stats) => delete stats.global.computableDays],
      ['global.compliancePercent', (stats) => delete stats.global.compliancePercent],
      ['summary.lostDays', (stats) => delete stats.summary.lostDays],
      ['summary.withoutGoalDays', (stats) => delete stats.summary.withoutGoalDays],
      ['summary.computableDays', (stats) => delete stats.summary.computableDays],
    ];

    for (const [path, remove] of missingFields) {
      const stats = buildStats();
      remove(stats);

      const issues = validateStats(stats);
      assert.equal(issues.length, 1, path);
      assert.match(issues[0], new RegExp(path.replace('.', '\\.')));
    }
  });

  it('acepta los campos nuevos con cero', () => {
    const stats = buildStats();
    stats.global.lostDays = 0;
    stats.global.computableDays = 0;
    stats.global.compliancePercent = 0;
    stats.summary.lostDays = 0;
    stats.summary.withoutGoalDays = 0;
    stats.summary.computableDays = 0;
    stats.summary.compliancePercent = 0;

    assert.deepEqual(validateStats(stats), []);
  });
});

describe('domain-contracts · configuración', () => {
  it('acepta una configuración válida', () => {
    assert.deepEqual(validateSettings(buildSettings()), []);
  });

  it('tolera campos adicionales', () => {
    assert.deepEqual(validateSettings(buildSettings({ extra: true })), []);
  });

  it('señala un campo ausente con su ruta', () => {
    const settings = buildSettings();
    delete settings.goalMinutes;

    const issues = validateSettings(settings);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /goalMinutes/);
  });

  it('señala un tipo incorrecto en los días fijos', () => {
    const issues = validateSettings(buildSettings({ fixedDays: [5, 'domingo'] }));

    assert.equal(issues.length, 1);
    assert.match(issues[0], /fixedDays\[1\]/);
  });

  it('rechaza un cuerpo que no es un objeto', () => {
    const issues = validateSettings([]);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /debe ser un objeto/);
  });
});

describe('domain-contracts · sesiones', () => {
  it('acepta una sesión válida', () => {
    assert.deepEqual(validateSession(buildSession()), []);
  });

  it('tolera campos adicionales en una sesión', () => {
    assert.deepEqual(validateSession(buildSession({ extra: true })), []);
  });

  it('señala un campo de sesión con su ruta', () => {
    const session = buildSession();
    delete session.themeId;

    const issues = validateSession(session);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /themeId/);
  });

  it('señala el nombre de temática resuelto si falta', () => {
    const session = buildSession();
    delete session.themeName;

    const issues = validateSession(session);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /themeName/);
  });

  it('acepta una lista vacía y una lista válida', () => {
    assert.deepEqual(validateSessionList([]), []);
    assert.deepEqual(validateSessionList([buildSession()]), []);
  });

  it('señala el elemento inválido de una lista con índice y campo', () => {
    const sessions = [buildSession(), buildSession({ durationMinutes: 'dos horas' })];

    const issues = validateSessionList(sessions);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /\[1\]\.durationMinutes/);
  });

  it('rechaza una lista donde se espera un objeto', () => {
    const issues = validateSessionList({});

    assert.equal(issues.length, 1);
    assert.match(issues[0], /lista/);
  });
});

describe('domain-contracts · temáticas', () => {
  it('acepta una temática válida', () => {
    assert.deepEqual(validateTheme(buildTheme()), []);
  });

  it('tolera campos adicionales en una temática', () => {
    assert.deepEqual(validateTheme(buildTheme({ extra: true })), []);
  });

  it('señala un campo de temática con su ruta', () => {
    const theme = buildTheme();
    delete theme.sessionCount;

    const issues = validateTheme(theme);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /sessionCount/);
  });

  it('señala un tipo incorrecto en sessionCount', () => {
    const issues = validateTheme(buildTheme({ sessionCount: 'dos' }));

    assert.equal(issues.length, 1);
    assert.match(issues[0], /sessionCount/);
  });

  it('acepta una lista vacía y una lista válida', () => {
    assert.deepEqual(validateThemeList([]), []);
    assert.deepEqual(validateThemeList([buildTheme()]), []);
  });

  it('señala el elemento inválido de una lista con índice y campo', () => {
    const themes = [buildTheme(), buildTheme({ id: 42 })];

    const issues = validateThemeList(themes);

    assert.equal(issues.length, 1);
    assert.match(issues[0], /\[1\]\.id/);
  });

  it('rechaza una lista donde se espera un objeto', () => {
    const issues = validateThemeList({});

    assert.equal(issues.length, 1);
    assert.match(issues[0], /lista/);
  });
});

describe('domain-contracts · aserciones', () => {
  it('assertStats no lanza con una respuesta válida', () => {
    assert.doesNotThrow(() => assertStats(buildStats()));
  });

  it('assertStats lanza ContractError con el primer fallo', () => {
    const stats = buildStats();
    delete stats.summary.totalMinutes;

    assert.throws(
      () => assertStats(stats),
      (error) => {
        assert.ok(error instanceof ContractError);
        assert.equal(error.name, 'ContractError');
        assert.match(error.message, /summary\.totalMinutes/);
        return true;
      },
    );
  });

  it('assertSession y assertSessionList lanzan ContractError', () => {
    assert.throws(() => assertSession({}), ContractError);
    assert.throws(() => assertSessionList([{}]), ContractError);
  });

  it('assertTheme y assertThemeList lanzan ContractError', () => {
    assert.throws(() => assertTheme({}), ContractError);
    assert.throws(() => assertThemeList([{}]), ContractError);
  });

  it('assertSettings no lanza con una configuración válida y sí con una inválida', () => {
    assert.doesNotThrow(() => assertSettings(buildSettings()));
    assert.throws(() => assertSettings({}), ContractError);
  });
});
