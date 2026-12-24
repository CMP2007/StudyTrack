/** Fixtures completas del contrato de la API para los tests de frontend. */

export function buildSettings(overrides = {}) {
  return {
    goalMinutes: 180,
    quota: 0,
    fixedDays: [],
    ...overrides,
  };
}

export function buildTheme(overrides = {}) {
  return {
    id: 'theme-1',
    name: 'Matemáticas',
    sessionCount: 0,
    ...overrides,
  };
}

export function buildSession(overrides = {}) {
  return {
    id: 'abc-123',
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

export function buildStats(overrides = {}) {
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
        id: 'abc-123',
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
      restDays: 0,
      lostDays: 2,
      computableDays: 10,
      compliancePercent: 60,
      streak: { current: 2, best: 5 },
    },
    restPeriod: {
      takenDays: 0,
      activeDays: 0,
      goalDays: 0,
      totalMinutes: 0,
      topSubjects: [],
    },
    today: { date: '2026-10-15', minutes: 120, goalMinutes: 180, goalMet: false, restDay: false },
    heatmap: {
      range: 'week',
      label: 'Semana actual',
      from: '2026-10-12',
      to: '2026-10-18',
      days: [
        { date: '2026-10-12', minutes: 0, goalMinutes: 180, goalMet: false, restDay: false },
        { date: '2026-10-15', minutes: 120, goalMinutes: 180, goalMet: false, restDay: false },
      ],
    },
    rest: { quota: 0, fixedDays: [], looseTotal: 0, looseAvailable: 0 },
    notice: null,
    ...overrides,
  };
}
