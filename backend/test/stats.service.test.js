import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import { assertStats } from 'domain-contracts';
import { sessionsRepository } from '../src/sessions/sessions.repository.js';
import { settingsRepository } from '../src/settings/settings.repository.js';
import { themesRepository } from '../src/themes/themes.repository.js';
import { createStreakMemo, GOAL_MINUTES, statsService } from '../src/stats/stats.service.js';
import { addDays, todayString } from '../src/utils/date.js';

const THEMES = [
  { id: 'theme-1', name: 'Matemáticas' },
  { id: 'theme-2', name: 'Física' },
];

/**
 * Construye una sesión con la forma del modelo de datos.
 * No importa el `id` para estos tests: basta con que sea único.
 */
function buildSession(date, durationMinutes, themeId = 'theme-1') {
  return {
    id: `${date}-${durationMinutes}-${themeId}`,
    themeId,
    date,
    durationMinutes,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

/** Sustituye la lectura de los repositorios por listas en memoria. */
function seed(sessions, themes = THEMES, versions = []) {
  mock.method(sessionsRepository, 'findAll', async () => sessions.map((session) => ({ ...session })));
  mock.method(themesRepository, 'findAll', async () => themes.map((theme) => ({ ...theme })));
  mock.method(settingsRepository, 'findAll', async () => structuredClone(versions));
}

function buildVersion(effectiveDate, overrides = {}) {
  return {
    effectiveDate,
    goalMinutes: 180,
    quota: 0,
    fixedDays: [],
    ...overrides,
  };
}

/** Índice de día de la semana con lunes = 0. */
function weekdayIndex(date) {
  const [year, month, day] = date.split('-').map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

afterEach(() => {
  mock.restoreAll();
});

describe('statsService.getStats · racha', () => {
  it('cuenta días consecutivos con meta cumplida hasta hoy (current y best)', async () => {
    const hoy = todayString();
    seed([
      buildSession(hoy, GOAL_MINUTES + 20),
      buildSession(addDays(hoy, -1), GOAL_MINUTES),
      buildSession(addDays(hoy, -2), GOAL_MINUTES + 10),
    ]);

    const stats = await statsService.getStats();

    assert.deepEqual(stats.global.streak, { current: 3, best: 3 });
  });

  it('guarda la mejor racha aunque no sea la actual', async () => {
    const hoy = todayString();
    seed([-10, -9, -8, -7, -6].map((offset) => buildSession(addDays(hoy, offset), 200)));

    const stats = await statsService.getStats();

    assert.equal(stats.global.streak.best, 5);
    assert.equal(stats.global.streak.current, 0);
  });

  it('mantiene viva la racha si hoy todavía no se alcanzó la meta', async () => {
    const hoy = todayString();
    seed([
      buildSession(addDays(hoy, -1), 200),
      buildSession(addDays(hoy, -2), 200),
      buildSession(hoy, 30), // hoy aún no llega a la meta
    ]);

    const stats = await statsService.getStats();

    assert.equal(stats.global.streak.current, 2);
  });

  it('no mezcla días con y sin meta cumplida', async () => {
    const hoy = todayString();
    seed([
      buildSession(hoy, 200),
      // hueco: el día -1 no cumple meta
      buildSession(addDays(hoy, -2), 200),
    ]);

    const stats = await statsService.getStats();

    assert.equal(stats.global.streak.current, 1);
    assert.equal(stats.global.streak.best, 1);
  });
});

describe('statsService.getStats · meta del día', () => {
  it('suma varias clases del mismo día para decidir si se cumple la meta', async () => {
    seed([buildSession('2026-10-15', 100), buildSession('2026-10-15', 80)]);

    const stats = await statsService.getStats({ date: '2026-10-15' });

    assert.equal(stats.today.minutes, 180);
    assert.equal(stats.today.goalMet, true);
    assert.equal(stats.today.goalMinutes, GOAL_MINUTES);
    assert.equal(stats.global.goalDays, 1);
  });

  it('marca la meta como no cumplida por debajo del umbral', async () => {
    seed([buildSession('2026-10-15', GOAL_MINUTES - 1)]);

    const stats = await statsService.getStats({ date: '2026-10-15' });

    assert.equal(stats.today.goalMet, false);
  });
});

describe('statsService.getStats · periodos y resumen', () => {
  it('limita el resumen al periodo pero mantiene los globales', async () => {
    seed([
      buildSession('2026-10-15', 100),
      buildSession('2026-10-14', 50),
      buildSession('2026-10-01', 30),
    ]);

    const stats = await statsService.getStats({ period: 'day', date: '2026-10-15' });

    assert.equal(stats.period.key, 'day');
    assert.equal(stats.summary.totalSessions, 1);
    assert.equal(stats.summary.totalMinutes, 100);
    assert.equal(stats.global.totalSessions, 3);
    assert.equal(stats.global.totalMinutes, 180);
  });

  it('ordena las temáticas por minutos y detecta la clase más larga', async () => {
    seed([
      buildSession('2026-10-15', 30, 'theme-2'),
      buildSession('2026-10-15', 120, 'theme-1'),
      buildSession('2026-10-16', 60, 'theme-1'),
    ]);

    const stats = await statsService.getStats({ period: 'month', date: '2026-10-15' });

    assert.deepEqual(stats.summary.longestClass, {
      id: '2026-10-15-120-theme-1',
      themeId: 'theme-1',
      name: 'Matemáticas',
      date: '2026-10-15',
      durationMinutes: 120,
    });
    assert.deepEqual(
      stats.summary.subjects.map((subject) => subject.name),
      ['Matemáticas', 'Física'],
    );
    assert.deepEqual(
      stats.summary.subjects.map((subject) => subject.themeId),
      ['theme-1', 'theme-2'],
    );
    assert.equal(stats.summary.subjects[0].minutes, 180);
    assert.equal(stats.summary.subjects[0].sessions, 2);
  });

  it('usa el nombre actual del catálogo aunque la temática se haya renombrado', async () => {
    seed(
      [buildSession('2026-10-15', 90, 'theme-1')],
      [{ id: 'theme-1', name: 'Matemáticas avanzadas' }],
    );

    const stats = await statsService.getStats({ period: 'day', date: '2026-10-15' });

    assert.equal(stats.summary.subjects[0].name, 'Matemáticas avanzadas');
    assert.equal(stats.summary.longestClass.name, 'Matemáticas avanzadas');
  });

  it('falla si una clase referencia una temática inexistente', async () => {
    seed([buildSession('2026-10-15', 90, 'no-existe')]);

    await assert.rejects(() => statsService.getStats({ period: 'day', date: '2026-10-15' }), {
      message: 'La clase 2026-10-15-90-no-existe referencia una temática inexistente.',
    });
  });

  it('rechaza un periodo inválido en vez de degradarlo a semana', async () => {
    seed([]);

    await assert.rejects(
      () => statsService.getStats({ period: 'foo', date: '2026-10-17' }),
      (error) => {
        assert.equal(error.status, 400);
        assert.match(error.message, /Periodo inválido/);
        return true;
      },
    );
  });

  it('rechaza un heatmap inválido', async () => {
    seed([]);

    await assert.rejects(
      () => statsService.getStats({ heatmap: 'foo', heatmapDate: '2026-10-17' }),
      (error) => {
        assert.equal(error.status, 400);
        assert.match(error.message, /Periodo del heatmap inválido/);
        return true;
      },
    );
  });
});

describe('statsService.getStats · heatmap', () => {
  it('devuelve un día por cada fecha del rango y marca la meta cumplida', async () => {
    seed([buildSession('2026-10-13', 200), buildSession('2026-10-15', 30)]);

    const stats = await statsService.getStats({ heatmap: 'week', heatmapDate: '2026-10-17' });

    assert.equal(stats.heatmap.days.length, 7);
    assert.deepEqual(stats.heatmap.days[0], {
      date: '2026-10-12',
      minutes: 0,
      goalMinutes: 180,
      goalMet: false,
      restDay: false,
    });

    const conMeta = stats.heatmap.days.find((day) => day.date === '2026-10-13');
    assert.equal(conMeta.minutes, 200);
    assert.equal(conMeta.goalMet, true);

    const sinMeta = stats.heatmap.days.find((day) => day.date === '2026-10-15');
    assert.equal(sinMeta.minutes, 30);
    assert.equal(sinMeta.goalMet, false);
  });

  it('2w: dos semanas naturales y catorce días en el periodo y el heatmap', async () => {
    seed([buildSession('2026-10-13', 200)]);

    const stats = await statsService.getStats({
      period: '2w',
      date: '2026-10-17',
      heatmap: '2w',
      heatmapDate: '2026-10-17',
    });

    assert.equal(stats.period.key, '2w');
    assert.equal(stats.period.from, '2026-10-05');
    assert.equal(stats.period.to, '2026-10-18');
    assert.equal(stats.heatmap.range, '2w');
    assert.equal(stats.heatmap.from, '2026-10-05');
    assert.equal(stats.heatmap.to, '2026-10-18');
    assert.equal(stats.heatmap.days.length, 14);
    assertStats(stats);
  });
});

describe('statsService.getStats · contrato de la respuesta (B0-6)', () => {
  it('la respuesta real cumple el contrato compartido', async () => {
    seed([buildSession('2026-10-13', 200)]);

    const stats = await statsService.getStats({ date: '2026-10-17' });

    assertStats(stats);
  });
});

describe('statsService.getStats · sin datos', () => {
  it('devuelve ceros y racha vacía cuando no hay sesiones', async () => {
    seed([]);

    const stats = await statsService.getStats({ date: '2026-10-17' });

    assert.equal(stats.summary.totalMinutes, 0);
    assert.equal(stats.global.totalSessions, 0);
    assert.deepEqual(stats.global.streak, { current: 0, best: 0 });
    assert.equal(stats.summary.longestClass, null);
    assert.deepEqual(stats.summary.subjects, []);
  });
});

describe('statsService.getStats · meta y descansos por fecha', () => {
  it('sin configuración usa 180 minutos, sin descansos y una tarjeta de descanso a cero', async () => {
    seed([buildSession('2026-10-13', 200)]);

    const stats = await statsService.getStats({ date: '2026-10-17' });

    assert.equal(stats.today.goalMinutes, GOAL_MINUTES);
    assert.equal(stats.today.restDay, false);
    assert.equal(stats.heatmap.days[1].goalMinutes, GOAL_MINUTES);
    assert.equal(stats.heatmap.days[1].restDay, false);
    assert.equal(stats.global.restDays, 0);
    assert.deepEqual(stats.rest, {
      quota: 0,
      fixedDays: [],
      looseTotal: 0,
      looseAvailable: 0,
    });
  });

  it('usa la meta vigente de cada fecha en la tarjeta, los días con meta y el calendario', async () => {
    seed(
      [
        buildSession('2026-10-14', 150),
        buildSession('2026-10-15', 200),
        buildSession('2026-10-16', 250),
      ],
      THEMES,
      [
        buildVersion('2026-01-01', { goalMinutes: 120 }),
        buildVersion('2026-10-15', { goalMinutes: 240 }),
      ],
    );

    const stats = await statsService.getStats({
      period: 'week',
      date: '2026-10-15',
      heatmap: 'week',
      heatmapDate: '2026-10-17',
    });

    assert.equal(stats.today.goalMinutes, 240);
    assert.equal(stats.today.goalMet, false);
    assert.equal(stats.summary.goalDays, 2);
    assert.equal(stats.global.goalDays, 2);

    const day14 = stats.heatmap.days.find((day) => day.date === '2026-10-14');
    const day15 = stats.heatmap.days.find((day) => day.date === '2026-10-15');
    const day16 = stats.heatmap.days.find((day) => day.date === '2026-10-16');

    assert.equal(day14.goalMinutes, 120);
    assert.equal(day14.goalMet, true);
    assert.equal(day15.goalMinutes, 240);
    assert.equal(day15.goalMet, false);
    assert.equal(day16.goalMinutes, 240);
    assert.equal(day16.goalMet, true);
    assertStats(stats);
  });

  it('indica un día fijo como libre y no lo cuenta como sin meta', async () => {
    const hoy = todayString();
    const ayer = addDays(hoy, -1);
    seed(
      [buildSession(ayer, 200), buildSession(hoy, 30)],
      THEMES,
      [buildVersion(addDays(hoy, -30), { quota: 1, fixedDays: [weekdayIndex(hoy)] })],
    );

    const stats = await statsService.getStats({ date: hoy, heatmap: 'week' });

    assert.equal(stats.today.restDay, true);
    assert.equal(stats.today.goalMet, false);
    assert.equal(stats.global.restDays, 1);
    assert.equal(stats.global.goalDays, 1);
    assert.equal(stats.global.streak.current, 1);

    const day = stats.heatmap.days.find((entry) => entry.date === hoy);
    assert.equal(day.restDay, true);
    assert.equal(day.minutes, 30);
    assertStats(stats);
  });

  it('un día libre que alcanza la meta suma a la racha y no cuenta como libre estudiado', async () => {
    const hoy = todayString();
    seed(
      [buildSession(hoy, 200)],
      THEMES,
      [buildVersion(addDays(hoy, -30), { quota: 1, fixedDays: [weekdayIndex(hoy)] })],
    );

    const stats = await statsService.getStats({ date: hoy });

    assert.equal(stats.today.restDay, true);
    assert.equal(stats.today.goalMet, true);
    assert.equal(stats.global.restDays, 0);
    assert.equal(stats.global.goalDays, 1);
    assert.equal(stats.global.streak.current, 1);
  });

  it('consume los sueltos en orden y no los marca como libres al agotarse', async () => {
    seed([], THEMES, [buildVersion('2026-01-01', { quota: 1 })]);

    const stats = await statsService.getStats({ heatmap: 'week', heatmapDate: '2026-10-17' });

    const days = stats.heatmap.days;
    assert.equal(days[0].date, '2026-10-12');
    assert.equal(days[0].restDay, true);
    assert.equal(days[1].restDay, false);
    assert.equal(days[2].restDay, false);
    assert.equal(days[3].restDay, false);
    assert.equal(days[4].restDay, false);
    assert.equal(days[5].restDay, false);
    assert.equal(days[6].restDay, false);
  });

  it('un suelto consumido no rompe la mejor racha aunque el resto de la semana no cumpla', async () => {
    seed(
      [
        buildSession('2026-10-12', 200),
        buildSession('2026-10-14', 200),
      ],
      THEMES,
      [buildVersion('2026-01-01', { quota: 1 })],
    );

    const stats = await statsService.getStats({ date: '2026-10-17' });

    assert.equal(stats.global.streak.best, 2);
    assert.equal(stats.global.streak.current, 0);
  });

  it('el resumen de la semana en curso no depende de la fecha de referencia', async () => {
    seed([], THEMES, [buildVersion('2026-01-01', { quota: 3, fixedDays: [5] })]);

    const oldReference = await statsService.getStats({ date: '2026-10-17' });
    const todayReference = await statsService.getStats({ date: todayString() });

    assert.deepEqual(oldReference.rest, todayReference.rest);
    assert.equal(oldReference.rest.quota, 3);
    assert.deepEqual(oldReference.rest.fixedDays, [5]);
    assert.equal(oldReference.rest.looseTotal, 2);
    assert.ok(oldReference.rest.looseAvailable >= 0);
    assert.ok(oldReference.rest.looseAvailable <= 2);
  });

  it('indica un día fijo futuro como libre sin consumir sueltos', async () => {
    const hoy = todayString();
    const futura = addDays(hoy, 7);
    seed(
      [],
      THEMES,
      [buildVersion(addDays(hoy, -30), { quota: 1, fixedDays: [weekdayIndex(hoy)] })],
    );

    const stats = await statsService.getStats({
      date: futura,
      heatmap: 'day',
      heatmapDate: futura,
    });

    assert.equal(stats.today.date, futura);
    assert.equal(stats.today.restDay, true);
    assert.equal(stats.today.minutes, 0);
    assert.equal(stats.heatmap.days[0].restDay, true);
  });

  it('funciona con una fecha de referencia anterior a la primera clase', async () => {
    seed([buildSession('2026-10-15', 200)]);

    const stats = await statsService.getStats({ date: '2020-01-01' });

    assert.equal(stats.today.minutes, 0);
    assert.equal(stats.today.goalMet, false);
    assert.equal(stats.today.restDay, false);
    assertStats(stats);
  });

  it('responde 422 si la configuración guardada es inválida', async () => {
    seed([], THEMES, [buildVersion('2026-01-01', { goalMinutes: 0 })]);

    await assert.rejects(
      () => statsService.getStats({ date: todayString() }),
      (error) => {
        assert.equal(error.status, 422);
        assert.match(error.message, /no es válida/);
        return true;
      },
    );
  });
});

describe('statsService.getStats · periodo «Todos los registros»', () => {
  it('abarca de la primera a la última clase e ignora la fecha de referencia', async () => {
    seed([
      buildSession('2025-03-01', 100),
      buildSession('2026-10-15', 200),
    ]);

    const stats = await statsService.getStats({ period: 'all', date: '2020-01-01' });

    assert.equal(stats.period.key, 'all');
    assert.equal(stats.period.label, 'Todos los registros');
    assert.equal(stats.period.from, '2025-03-01');
    assert.equal(stats.period.to, '2026-10-15');
    assert.equal(stats.summary.totalSessions, 2);
    assert.equal(stats.summary.totalMinutes, 300);
  });

  it('devuelve las horas históricas de cada temática', async () => {
    seed([
      buildSession('2025-03-01', 100, 'theme-2'),
      buildSession('2026-10-15', 200, 'theme-1'),
    ]);

    const stats = await statsService.getStats({ period: 'all' });

    assert.deepEqual(stats.summary.subjects, [
      { themeId: 'theme-1', name: 'Matemáticas', minutes: 200, sessions: 1 },
      { themeId: 'theme-2', name: 'Física', minutes: 100, sessions: 1 },
    ]);
  });

  it('no trunca un historial que supera el máximo de días de una entrada', async () => {
    seed([
      buildSession('2010-01-01', 100, 'theme-2'),
      buildSession('2026-12-01', 200, 'theme-1'),
    ]);

    const stats = await statsService.getStats({ period: 'all' });

    assert.equal(stats.period.from, '2010-01-01');
    assert.equal(stats.period.to, '2026-12-01');
    assert.equal(stats.summary.totalSessions, 2);
    assert.equal(stats.summary.totalMinutes, 300);
    assert.equal(stats.notice, null);
    assertStats(stats);
  });

  it('sin clases deja el periodo vacío y no inventa promedios ni días', async () => {
    seed([]);

    const stats = await statsService.getStats({ period: 'all', date: '2026-10-17' });

    assert.equal(stats.period.from, todayString());
    assert.equal(stats.period.to, todayString());
    assert.equal(stats.summary.totalSessions, 0);
    assert.equal(stats.summary.totalDays, 0);
    assert.equal(stats.summary.averageActiveDayMinutes, null);
    assert.equal(stats.summary.averageTotalDayMinutes, null);
    assert.equal(stats.summary.compliancePercent, 0);
    assert.deepEqual(stats.restPeriod, {
      takenDays: 0,
      activeDays: 0,
      goalDays: 0,
      totalMinutes: 0,
      topSubjects: [],
    });
    assertStats(stats);
  });

  it('rechaza «Todos los registros» como periodo del calendario', async () => {
    seed([]);

    await assert.rejects(
      () => statsService.getStats({ heatmap: 'all', heatmapDate: '2026-10-17' }),
      (error) => {
        assert.equal(error.status, 400);
        assert.match(error.message, /Periodo del heatmap inválido/);
        return true;
      },
    );
  });
});

describe('statsService.getStats · promedios y cumplimiento del periodo', () => {
  it('promedia por día activo y por día total sin duplicar activos libres', async () => {
    seed(
      [
        buildSession('2026-10-12', 200),
        buildSession('2026-10-13', 200),
      ],
      THEMES,
      [buildVersion('2026-01-01', { quota: 1, fixedDays: [2] })],
    );

    const stats = await statsService.getStats({ period: 'week', date: '2026-10-17' });

    assert.equal(stats.summary.activeDays, 2);
    assert.equal(stats.summary.totalDays, 3);
    assert.equal(stats.summary.averageActiveDayMinutes, 200);
    assert.equal(stats.summary.averageTotalDayMinutes, 133);
    assertStats(stats);
  });

  it('cuenta una sola vez el día que es activo y libre', async () => {
    seed(
      [
        buildSession('2026-10-12', 200),
        buildSession('2026-10-14', 200),
      ],
      THEMES,
      [buildVersion('2026-01-01', { quota: 1, fixedDays: [2] })],
    );

    const stats = await statsService.getStats({ period: 'week', date: '2026-10-17' });

    assert.equal(stats.summary.activeDays, 2);
    assert.equal(stats.summary.totalDays, 2);
    assert.equal(stats.summary.averageActiveDayMinutes, 200);
    assert.equal(stats.summary.averageTotalDayMinutes, 200);
  });

  it('sin días activos deja el promedio activo vacío y el total a 0m', async () => {
    seed(
      [],
      THEMES,
      [buildVersion('2026-01-01', { quota: 1, fixedDays: [2] })],
    );

    const stats = await statsService.getStats({ period: 'week', date: '2026-10-17' });

    assert.equal(stats.summary.activeDays, 0);
    assert.equal(stats.summary.totalDays, 1);
    assert.equal(stats.summary.averageActiveDayMinutes, null);
    assert.equal(stats.summary.averageTotalDayMinutes, 0);
  });

  it('sin días ni clases deja ambos promedios vacíos', async () => {
    seed([]);

    const stats = await statsService.getStats({ period: 'day', date: '2026-10-17' });

    assert.equal(stats.summary.totalDays, 0);
    assert.equal(stats.summary.averageActiveDayMinutes, null);
    assert.equal(stats.summary.averageTotalDayMinutes, null);
    assert.equal(stats.summary.compliancePercent, 0);
  });

  it('no penaliza un día libre con actividad que no alcanzó la meta', async () => {
    const hoy = todayString();
    const libre = addDays(hoy, -1);
    seed(
      [
        buildSession(addDays(hoy, -5), 200),
        buildSession(addDays(hoy, -3), 60),
        buildSession(libre, 60),
      ],
      THEMES,
      [buildVersion(addDays(hoy, -30), { quota: 1, fixedDays: [weekdayIndex(libre)] })],
    );

    const stats = await statsService.getStats({ period: 'day', date: libre });

    assert.equal(stats.summary.goalDays, 0);
    assert.equal(stats.summary.withoutGoalDays, 0);
    assert.equal(stats.summary.lostDays, 0);
    assert.equal(stats.summary.computableDays, 0);
    assert.equal(stats.summary.compliancePercent, 0);
  });

  it('muestra 0 % cuando no hay días computables', async () => {
    seed(
      [buildSession('2026-10-14', 60)],
      THEMES,
      [buildVersion('2026-01-01', { quota: 1, fixedDays: [2] })],
    );

    const stats = await statsService.getStats({ period: 'day', date: '2026-10-14' });

    assert.equal(stats.summary.activeDays, 1);
    assert.equal(stats.summary.goalDays, 0);
    assert.equal(stats.summary.compliancePercent, 0);
  });
});

describe('statsService.getStats · días libres del periodo', () => {
  it('resume días tomados, actividad, meta, tiempo y top 3 de temáticas', async () => {
    seed(
      [
        buildSession('2026-10-12', 30, 'theme-1'),
        buildSession('2026-10-14', 100, 'theme-1'),
        buildSession('2026-10-14', 50, 'theme-2'),
        buildSession('2026-10-15', 200, 'theme-3'),
      ],
      [...THEMES, { id: 'theme-3', name: 'Química' }],
      [buildVersion('2026-01-01', { quota: 2, fixedDays: [2, 3] })],
    );

    const stats = await statsService.getStats({ period: 'week', date: '2026-10-17' });

    assert.deepEqual(stats.restPeriod, {
      takenDays: 2,
      activeDays: 2,
      goalDays: 1,
      totalMinutes: 350,
      topSubjects: [
        { themeId: 'theme-3', name: 'Química', minutes: 200, sessions: 1 },
        { themeId: 'theme-1', name: 'Matemáticas', minutes: 100, sessions: 1 },
        { themeId: 'theme-2', name: 'Física', minutes: 50, sessions: 1 },
      ],
    });
  });

  it('devuelve ceros y lista vacía si los días libres no tienen actividad', async () => {
    seed(
      [buildSession('2026-10-12', 200)],
      THEMES,
      [buildVersion('2026-01-01', { quota: 1, fixedDays: [2] })],
    );

    const stats = await statsService.getStats({ period: 'week', date: '2026-10-17' });

    assert.equal(stats.restPeriod.takenDays, 1);
    assert.equal(stats.restPeriod.activeDays, 0);
    assert.equal(stats.restPeriod.goalDays, 0);
    assert.equal(stats.restPeriod.totalMinutes, 0);
    assert.deepEqual(stats.restPeriod.topSubjects, []);
  });

  it('no cuenta como tomado un día fijo futuro', async () => {
    const hoy = todayString();
    const futura = addDays(hoy, 7);
    seed(
      [],
      THEMES,
      [buildVersion(futura, { quota: 1, fixedDays: [weekdayIndex(futura)] })],
    );

    const stats = await statsService.getStats({
      period: '2w',
      date: futura,
      heatmap: 'day',
      heatmapDate: futura,
    });

    assert.equal(stats.restPeriod.takenDays, 0);
  });

  it('calcula la sección también con «Todos los registros»', async () => {
    seed(
      [
        buildSession('2026-10-14', 200),
        buildSession('2026-10-15', 200),
      ],
      THEMES,
      [buildVersion('2026-10-01', { quota: 1, fixedDays: [2] })],
    );

    const stats = await statsService.getStats({ period: 'all', date: '2026-10-17' });

    assert.equal(stats.restPeriod.takenDays, 1);
    assert.equal(stats.restPeriod.activeDays, 1);
    assert.equal(stats.restPeriod.goalDays, 1);
    assert.equal(stats.restPeriod.totalMinutes, 200);
    assert.equal(stats.summary.totalDays, 2);
  });
});

describe('statsService.getStats · días perdidos y cumplimiento (spec 017)', () => {
  const weekdays = (date) => weekdayIndex(date);

  it('clasifica días con meta, sin meta con actividad y perdidos en global y periodo', async () => {
    const hoy = todayString();
    const primero = addDays(hoy, -4);
    const sinMeta = addDays(hoy, -3);
    seed([
      buildSession(primero, 200),
      buildSession(sinMeta, 60),
    ]);

    const stats = await statsService.getStats({ period: 'day', date: primero });

    assert.equal(stats.global.goalDays, 1);
    assert.equal(stats.global.activeDays, 2);
    assert.equal(stats.global.lostDays, 2);
    assert.equal(stats.global.computableDays, 4);
    assert.equal(stats.global.compliancePercent, 25);

    assert.equal(stats.summary.goalDays, 1);
    assert.equal(stats.summary.withoutGoalDays, 0);
    assert.equal(stats.summary.lostDays, 0);
    assert.equal(stats.summary.computableDays, 1);
    assert.equal(stats.summary.compliancePercent, 100);

    const sinMetaStats = await statsService.getStats({ period: 'day', date: sinMeta });
    assert.equal(sinMetaStats.summary.goalDays, 0);
    assert.equal(sinMetaStats.summary.withoutGoalDays, 1);
    assert.equal(sinMetaStats.summary.lostDays, 0);
    assert.equal(sinMetaStats.summary.computableDays, 1);
    assert.equal(sinMetaStats.summary.compliancePercent, 0);
    assertStats(sinMetaStats);
  });

  it('cuenta un día terminado sin clases ni meta como perdido y otro con meta como cumplido', async () => {
    const hoy = todayString();
    const meta = addDays(hoy, -3);
    const perdido = addDays(hoy, -2);
    seed([buildSession(meta, 200)]);

    const perdidoStats = await statsService.getStats({ period: 'day', date: perdido });

    assert.equal(perdidoStats.summary.lostDays, 1);
    assert.equal(perdidoStats.summary.withoutGoalDays, 0);
    assert.equal(perdidoStats.summary.computableDays, 1);
    assert.equal(perdidoStats.summary.compliancePercent, 0);

    const metaStats = await statsService.getStats({ period: 'day', date: meta });
    assert.equal(metaStats.summary.lostDays, 0);
    assert.equal(metaStats.summary.computableDays, 1);
    assert.equal(metaStats.summary.compliancePercent, 100);
  });

  it('hoy sin clases no se clasifica como perdido ni computable', async () => {
    const hoy = todayString();
    seed([buildSession(addDays(hoy, -3), 200)]);

    const stats = await statsService.getStats({ period: 'day', date: hoy });

    assert.equal(stats.summary.lostDays, 0);
    assert.equal(stats.summary.withoutGoalDays, 0);
    assert.equal(stats.summary.computableDays, 0);
    assert.equal(stats.summary.compliancePercent, 0);
    assert.equal(stats.global.lostDays, 2);
    assert.equal(stats.global.computableDays, 3);
  });

  it('hoy con clases y sin meta cuenta como sin meta, no como perdido', async () => {
    const hoy = todayString();
    seed([
      buildSession(addDays(hoy, -3), 200),
      buildSession(hoy, 60),
    ]);

    const stats = await statsService.getStats({ period: 'day', date: hoy });

    assert.equal(stats.summary.withoutGoalDays, 1);
    assert.equal(stats.summary.lostDays, 0);
    assert.equal(stats.summary.computableDays, 1);
    assert.equal(stats.summary.compliancePercent, 0);
    assert.equal(stats.global.lostDays, 2);
    assert.equal(stats.global.computableDays, 4);
    assert.equal(stats.global.compliancePercent, 25);
  });

  it('hoy con clases que alcanzan la meta cuenta como meta cumplida', async () => {
    const hoy = todayString();
    seed([
      buildSession(addDays(hoy, -3), 200),
      buildSession(hoy, 200),
    ]);

    const stats = await statsService.getStats({ period: 'day', date: hoy });

    assert.equal(stats.summary.goalDays, 1);
    assert.equal(stats.summary.computableDays, 1);
    assert.equal(stats.summary.compliancePercent, 100);
    assert.equal(stats.global.goalDays, 2);
    assert.equal(stats.global.computableDays, 4);
    assert.equal(stats.global.compliancePercent, 50);
  });

  it('excluye días anteriores al primer registro y respeta los límites del periodo', async () => {
    const hoy = todayString();
    const primero = addDays(hoy, -3);
    seed([buildSession(primero, 200)]);

    const antes = await statsService.getStats({ period: 'day', date: addDays(primero, -2) });
    assert.equal(antes.summary.lostDays, 0);
    assert.equal(antes.summary.computableDays, 0);
    assert.equal(antes.summary.compliancePercent, 0);

    const stats = await statsService.getStats({ period: 'day', date: primero });
    assert.equal(stats.global.lostDays, 2);
    assert.equal(stats.global.computableDays, 3);
    assert.equal(stats.global.compliancePercent, 33);
  });

  it('un día libre sin meta no cuenta; con meta sí es computable; estudiado sin meta tampoco', async () => {
    const hoy = todayString();
    const primero = addDays(hoy, -5);
    const libre = addDays(hoy, -2);
    const versiones = [buildVersion(addDays(hoy, -30), {
      quota: 1,
      fixedDays: [weekdays(libre)],
    })];

    seed([buildSession(primero, 200)], THEMES, versiones);
    const vacio = await statsService.getStats({ period: 'day', date: libre });
    assert.equal(vacio.summary.lostDays, 0);
    assert.equal(vacio.summary.withoutGoalDays, 0);
    assert.equal(vacio.summary.computableDays, 0);
    assert.equal(vacio.summary.compliancePercent, 0);

    seed(
      [buildSession(primero, 200), buildSession(libre, 60)],
      THEMES,
      versiones,
    );
    const estudiado = await statsService.getStats({ period: 'day', date: libre });
    assert.equal(estudiado.summary.lostDays, 0);
    assert.equal(estudiado.summary.withoutGoalDays, 0);
    assert.equal(estudiado.summary.computableDays, 0);
    assert.equal(estudiado.summary.compliancePercent, 0);

    seed(
      [buildSession(primero, 200), buildSession(libre, 200)],
      THEMES,
      versiones,
    );
    const cumplido = await statsService.getStats({ period: 'day', date: libre });
    assert.equal(cumplido.summary.goalDays, 1);
    assert.equal(cumplido.summary.lostDays, 0);
    assert.equal(cumplido.summary.computableDays, 1);
    assert.equal(cumplido.summary.compliancePercent, 100);
  });

  it('«Todos los registros» iguala a Inicio en días perdidos y cumplimiento sin cambiar el resto', async () => {
    const hoy = todayString();
    const primera = addDays(hoy, -5);
    seed([buildSession(primera, 200)]);

    const all = await statsService.getStats({ period: 'all', date: '2020-01-01' });
    const inicio = await statsService.getStats({ period: 'week', date: hoy });

    assert.equal(all.global.lostDays, 4);
    assert.equal(all.global.computableDays, 5);
    assert.equal(all.global.compliancePercent, 20);
    assert.deepEqual(
      {
        lostDays: all.summary.lostDays,
        computableDays: all.summary.computableDays,
        compliancePercent: all.summary.compliancePercent,
        goalDays: all.summary.goalDays,
      },
      {
        lostDays: inicio.global.lostDays,
        computableDays: inicio.global.computableDays,
        compliancePercent: inicio.global.compliancePercent,
        goalDays: inicio.global.goalDays,
      },
    );
    assert.equal(all.period.from, primera);
    assert.equal(all.period.to, primera);
    assert.equal(all.summary.totalMinutes, 200);
    assert.equal(all.summary.averageActiveDayMinutes, 200);
    assert.equal(all.summary.averageTotalDayMinutes, 200);
    assertStats(all);
  });

  it('ignora clases futuras preexistentes en todas las métricas sin borrarlas', async () => {
    const hoy = todayString();
    const futura = addDays(hoy, 3);
    seed([
      buildSession(addDays(hoy, -1), 200, 'theme-1'),
      buildSession(futura, 1440, 'theme-2'),
    ]);

    const stats = await statsService.getStats({ period: 'all' });

    assert.equal(stats.period.to, addDays(hoy, -1));
    assert.equal(stats.global.totalSessions, 1);
    assert.equal(stats.global.totalMinutes, 200);
    assert.equal(stats.global.activeDays, 1);
    assert.equal(stats.global.computableDays, 1);
    assert.equal(stats.global.lostDays, 0);
    assert.equal(stats.global.compliancePercent, 100);
    assert.deepEqual(stats.summary.subjects, [
      { themeId: 'theme-1', name: 'Matemáticas', minutes: 200, sessions: 1 },
    ]);
    assert.equal(stats.summary.totalSessions, 1);
    assert.equal(stats.summary.totalMinutes, 200);
    assertStats(stats);
  });

  it('sin clases deja días perdidos y cumplimiento a cero con contrato válido', async () => {
    seed([]);

    const stats = await statsService.getStats({ period: 'all' });

    assert.equal(stats.global.lostDays, 0);
    assert.equal(stats.global.computableDays, 0);
    assert.equal(stats.global.compliancePercent, 0);
    assert.equal(stats.summary.lostDays, 0);
    assert.equal(stats.summary.withoutGoalDays, 0);
    assert.equal(stats.summary.computableDays, 0);
    assert.equal(stats.summary.compliancePercent, 0);
    assertStats(stats);
  });

  it('sigue validando temáticas incluso en clases futuras ignoradas', async () => {
    const hoy = todayString();
    seed([buildSession(addDays(hoy, 2), 60, 'no-existe')]);

    await assert.rejects(() => statsService.getStats(), {
      message: /referencia una temática inexistente/,
    });
  });
});

// === Tests de validación y recorte de fechas (T4) ===
describe('statsService.getStats · validación y recorte de fechas (T4)', () => {
  it('date inválido lanza ValidationError antes de findAll', async () => {
    await assert.rejects(
      () => statsService.getStats({ date: '2026-02-31' }),
      { name: 'ValidationError', message: 'La fecha de referencia no es válida.' },
    );
  });

  it('heatmapDate inválido lanza ValidationError antes de findAll', async () => {
    await assert.rejects(
      () => statsService.getStats({ heatmapDate: '2026-13-01' }),
      { name: 'ValidationError', message: 'La fecha del calendario no es válida.' },
    );
  });

  it('1990-01-01 con 12m devuelve period.from === 1990-01-01 y notice con mensaje exacto', async () => {
    seed([buildSession('1990-01-01', GOAL_MINUTES)]);

    const stats = await statsService.getStats({ period: '12m', date: '1990-01-01' });

    assert.equal(stats.period.from, '1990-01-01');
    assert.equal(stats.notice, 'El rango solicitado se ha recortado a los límites admitidos (1990-01-01 – 9999-12-31).');
  });

  it('9999-12-31 con week devuelve heatmap.to === 9999-12-31 y notice', async () => {
    seed([buildSession('9999-12-31', GOAL_MINUTES)]);

    const stats = await statsService.getStats({ heatmap: 'week', heatmapDate: '9999-12-31' });

    assert.equal(stats.heatmap.to, '9999-12-31');
    assert.equal(stats.notice, 'El rango solicitado se ha recortado a los límites admitidos (1990-01-01 – 9999-12-31).');
  });

  it('rango interior devuelve notice: null', async () => {
    seed([
      buildSession('2025-01-01', GOAL_MINUTES),
      buildSession('2025-12-31', GOAL_MINUTES),
    ]);

    const stats = await statsService.getStats({ period: 'year', date: '2025-06-15' });

    assert.equal(stats.notice, null);
  });

  it('date/heatmapDate no textuales o repetidos lanzan ValidationError antes de findAll', async () => {
    const findAll = mock.method(sessionsRepository, 'findAll', async () => []);

    const filters = [
      { date: 123 },
      { date: ['2026-10-15', '2026-10-16'] },
      { heatmapDate: 123 },
      { heatmapDate: ['2026-10-15', '2026-10-16'] },
    ];

    for (const input of filters) {
      await assert.rejects(
        () => statsService.getStats(input),
        { name: 'ValidationError' },
      );
    }

    assert.equal(findAll.mock.callCount(), 0);
  });

  it('date vacío usa hoy y heatmapDate vacío usa la fecha de referencia', async () => {
    seed([]);

    const stats = await statsService.getStats({ date: '', heatmapDate: '', period: 'day', heatmap: 'day' });

    assert.equal(stats.today.date, todayString());
    assert.equal(stats.heatmap.from, todayString());
  });

  it('el recorte de periodo y el del calendario se evalúan por separado', async () => {
    seed([]);

    const onlyPeriod = await statsService.getStats({
      period: '12m',
      date: '1990-01-01',
      heatmap: 'day',
      heatmapDate: '2025-06-15',
    });
    assert.equal(onlyPeriod.period.from, '1990-01-01');
    assert.equal(onlyPeriod.heatmap.from, '2025-06-15');
    assert.ok(onlyPeriod.notice);

    const onlyHeatmap = await statsService.getStats({
      period: 'day',
      date: '2025-06-15',
      heatmap: 'week',
      heatmapDate: '9999-12-31',
    });
    assert.equal(onlyHeatmap.period.from, '2025-06-15');
    assert.equal(onlyHeatmap.heatmap.to, '9999-12-31');
    assert.ok(onlyHeatmap.notice);
  });
});

// === Tests de la caché de la racha (B5-3) ===
describe('createStreakMemo · caché de la racha (B5-3)', () => {
  const DATES = ['2026-11-14', '2026-11-15'];
  const TODAY = '2026-11-15';

  it('calcula una sola vez mientras no cambien los datos ni el día', () => {
    let calls = 0;
    const memo = createStreakMemo((goalDates, today) => {
      calls += 1;
      return { current: goalDates.length, best: goalDates.length, today };
    });

    const first = memo(DATES, TODAY);
    const second = memo([...DATES], TODAY);

    assert.equal(second, first);
    assert.equal(calls, 1);
  });

  it('recalcula cuando cambian las fechas con meta', () => {
    let calls = 0;
    const memo = createStreakMemo((goalDates) => {
      calls += 1;
      return { current: goalDates.length, best: goalDates.length };
    });

    const first = memo(DATES, TODAY);
    const second = memo([...DATES, '2026-11-13'], TODAY);

    assert.notEqual(second, first);
    assert.deepEqual(second, { current: 3, best: 3 });
    assert.equal(calls, 2);
  });

  it('recalcula cuando cambia el día de referencia aunque los datos sean iguales', () => {
    let calls = 0;
    const memo = createStreakMemo(() => {
      calls += 1;
      return { current: calls, best: calls };
    });

    memo(DATES, TODAY);
    const tomorrow = memo(DATES, '2026-11-16');

    assert.deepEqual(tomorrow, { current: 2, best: 2 });
    assert.equal(calls, 2);
  });
});

describe('statsService.getStats · racha memoizada (B5-3)', () => {
  it('reutiliza la racha entre peticiones idénticas y la recalcula al cambiar los datos', async () => {
    const hoy = todayString();
    const sessions = [buildSession(hoy, GOAL_MINUTES + 20)];
    mock.method(sessionsRepository, 'findAll', async () => sessions.map((session) => ({ ...session })));
    mock.method(themesRepository, 'findAll', async () => THEMES.map((theme) => ({ ...theme })));
    mock.method(settingsRepository, 'findAll', async () => []);

    const first = await statsService.getStats({ date: hoy });
    const second = await statsService.getStats({ date: hoy });

    assert.equal(second.global.streak, first.global.streak);
    assert.deepEqual(first.global.streak, { current: 1, best: 1 });

    sessions.push(buildSession(addDays(hoy, -1), GOAL_MINUTES + 20));

    const third = await statsService.getStats({ date: hoy });

    assert.notEqual(third.global.streak, first.global.streak);
    assert.deepEqual(third.global.streak, { current: 2, best: 2 });
  });
});
