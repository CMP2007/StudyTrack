import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import { isSameThemeName } from 'domain-themes';

import { sessionsRepository } from '../../src/sessions/sessions.repository.js';
import { settingsRepository } from '../../src/settings/settings.repository.js';
import { seedService } from '../../src/seed/seed.service.js';
import { themesRepository } from '../../src/themes/themes.repository.js';

afterEach(() => {
  mock.restoreAll();
});

function mockRead({ sessions = [], themes = [], settings = [], writeSettings } = {}) {
  mock.method(sessionsRepository, 'findAll', async () => structuredClone(sessions));
  mock.method(themesRepository, 'findAll', async () => structuredClone(themes));
  mock.method(settingsRepository, 'findAll', async () => structuredClone(settings));
  const settingsUpsert = mock.method(settingsRepository, 'upsert', async (version) => {
    if (writeSettings) return writeSettings(version);
    return structuredClone(version);
  });

  return { settingsUpsert };
}

describe('seedService.apply · condición de aplicación', () => {
  it('responde 409 y no escribe si ya hay al menos una clase', async () => {
    const { settingsUpsert } = mockRead({
      sessions: [{ id: 'session-1', themeId: 'theme-1' }],
      themes: [{ id: 'theme-1', name: 'Matemáticas' }],
    });
    const themesInsert = mock.method(themesRepository, 'insertMany', async () => []);
    const sessionsInsert = mock.method(sessionsRepository, 'insertMany', async () => []);

    await assert.rejects(() => seedService.apply(), {
      name: 'ConflictError',
      status: 409,
      message: 'Ya hay clases registradas; no se cargan datos de ejemplo.',
    });

    assert.equal(settingsUpsert.mock.callCount(), 0);
    assert.equal(themesInsert.mock.callCount(), 0);
    assert.equal(sessionsInsert.mock.callCount(), 0);
  });
});

describe('seedService.apply · aplicación de la semilla', () => {
  it('escribe primero la configuración, después las temáticas y por último las clases', async () => {
    const calls = [];
    const { settingsUpsert } = mockRead({
      writeSettings: async (version) => {
        calls.push({ store: 'settings', version });
        return version;
      },
    });
    mock.method(themesRepository, 'insertMany', async (themes) => {
      calls.push({ store: 'themes', themes });
      return themes;
    });
    const sessionsInsert = mock.method(sessionsRepository, 'insertMany', async (sessions) => {
      calls.push({ store: 'sessions', sessions });
      return sessions;
    });

    const result = await seedService.apply();

    assert.deepEqual(calls.map((call) => call.store), ['settings', 'themes', 'sessions']);
    assert.equal(settingsUpsert.mock.callCount(), 1);

    const version = calls[0].version;
    assert.equal(version.goalMinutes, 180);
    assert.equal(version.quota, 2);
    assert.deepEqual(version.fixedDays, [6]);
    assert.equal(version.effectiveDate, result.sessions.map((session) => session.date).sort()[0]);

    assert.equal(sessionsInsert.mock.callCount(), 1);
    assert.ok(result.themes.length > 0);
    assert.ok(result.sessions.length > 0);
    assert.ok(
      result.sessions.every((session) =>
        result.themes.some((theme) => theme.id === session.themeId),
      ),
    );
  });

  it('conserva la configuración existente y no la sobrescribe', async () => {
    const existing = { effectiveDate: '2020-01-01', goalMinutes: 120, quota: 1, fixedDays: [] };
    const storedSettings = [existing];
    const { settingsUpsert } = mockRead({ settings: storedSettings });
    mock.method(themesRepository, 'insertMany', async (themes) => themes);
    mock.method(sessionsRepository, 'insertMany', async (sessions) => sessions);

    await seedService.apply();

    assert.equal(settingsUpsert.mock.callCount(), 0);
    assert.deepEqual(storedSettings, [existing]);
  });

  it('reutiliza las temáticas existentes por nombre normalizado y crea solo las que faltan', async () => {
    const existing = { id: 'theme-existente', name: 'matematicas' };
    mockRead({ themes: [existing] });
    const themesInsert = mock.method(themesRepository, 'insertMany', async (themes) => themes);
    mock.method(sessionsRepository, 'insertMany', async (sessions) => sessions);

    const result = await seedService.apply();

    assert.ok(
      result.themes.every((theme) => !isSameThemeName(theme.name, existing.name)),
    );
    assert.ok(
      result.sessions
        .filter((session) => session.themeId === existing.id)
        .length > 0,
    );
    assert.ok(
      themesInsert.mock.calls[0].arguments[0].every(
        (theme) => !isSameThemeName(theme.name, existing.name),
      ),
    );
  });

  it('si falla la configuración, no escribe temáticas ni clases y el reintento completa', async () => {
    let storedSettings = [];
    let storedThemes = [];
    let storedSessions = [];
    let failSettings = true;

    mock.method(sessionsRepository, 'findAll', async () => structuredClone(storedSessions));
    mock.method(themesRepository, 'findAll', async () => structuredClone(storedThemes));
    mock.method(settingsRepository, 'findAll', async () => structuredClone(storedSettings));
    const settingsUpsert = mock.method(settingsRepository, 'upsert', async (version) => {
      if (failSettings) {
        failSettings = false;
        throw new Error('disco lleno');
      }
      storedSettings = [structuredClone(version)];
      return version;
    });
    const themesInsert = mock.method(themesRepository, 'insertMany', async (themes) => {
      storedThemes = [...storedThemes, ...structuredClone(themes)];
      return themes;
    });
    const sessionsInsert = mock.method(sessionsRepository, 'insertMany', async (sessions) => {
      storedSessions = [...storedSessions, ...structuredClone(sessions)];
      return sessions;
    });

    await assert.rejects(() => seedService.apply(), /disco lleno/);
    assert.equal(settingsUpsert.mock.callCount(), 1);
    assert.equal(themesInsert.mock.callCount(), 0);
    assert.equal(sessionsInsert.mock.callCount(), 0);
    assert.equal(storedThemes.length, 0);
    assert.equal(storedSessions.length, 0);

    const result = await seedService.apply();

    assert.equal(settingsUpsert.mock.callCount(), 2);
    assert.equal(storedSettings.length, 1);
    assert.equal(themesInsert.mock.callCount(), 1);
    assert.equal(sessionsInsert.mock.callCount(), 1);
    assert.ok(result.themes.length > 0);
    assert.ok(result.sessions.length > 0);
  });

  it('si falla la escritura de clases, conserva configuración y temáticas y el reintento no las duplica', async () => {
    let storedSettings = [];
    let storedThemes = [];
    let storedSessions = [];
    let failSessions = true;

    mock.method(sessionsRepository, 'findAll', async () => structuredClone(storedSessions));
    mock.method(themesRepository, 'findAll', async () => structuredClone(storedThemes));
    mock.method(settingsRepository, 'findAll', async () => structuredClone(storedSettings));
    const settingsUpsert = mock.method(settingsRepository, 'upsert', async (version) => {
      storedSettings = [structuredClone(version)];
      return version;
    });
    mock.method(themesRepository, 'insertMany', async (themes) => {
      storedThemes = [...storedThemes, ...structuredClone(themes)];
      return themes;
    });
    mock.method(sessionsRepository, 'insertMany', async (sessions) => {
      if (failSessions) {
        failSessions = false;
        throw new Error('disco lleno');
      }
      storedSessions = [...storedSessions, ...structuredClone(sessions)];
      return sessions;
    });

    await assert.rejects(() => seedService.apply(), /disco lleno/);
    assert.equal(settingsUpsert.mock.callCount(), 1);
    assert.equal(storedSettings.length, 1);
    assert.ok(storedThemes.length > 0);
    assert.equal(storedSessions.length, 0);

    const themeCount = storedThemes.length;
    const result = await seedService.apply();

    assert.equal(settingsUpsert.mock.callCount(), 1);
    assert.equal(storedSettings.length, 1);
    assert.equal(storedThemes.length, themeCount);
    assert.ok(storedSessions.length > 0);
    assert.equal(result.themes.length, 0);
  });

  it('si falla la escritura de temáticas, no escribe ninguna clase', async () => {
    const { settingsUpsert } = mockRead();
    mock.method(themesRepository, 'insertMany', async () => {
      throw new Error('disco lleno');
    });
    const sessionsInsert = mock.method(sessionsRepository, 'insertMany', async () => []);

    await assert.rejects(() => seedService.apply(), /disco lleno/);

    assert.equal(settingsUpsert.mock.callCount(), 1);
    assert.equal(sessionsInsert.mock.callCount(), 0);
  });
});

describe('seedService.applyIfEmpty', () => {
  it('devuelve false y no aplica nada si ya hay clases', async () => {
    mock.method(sessionsRepository, 'findAll', async () => [{ id: 'session-1', themeId: 'theme-1' }]);
    const apply = mock.method(seedService, 'apply', async () => ({ themes: [], sessions: [] }));

    const result = await seedService.applyIfEmpty();

    assert.equal(result, false);
    assert.equal(apply.mock.callCount(), 0);
  });

  it('reutiliza apply y devuelve true si no hay clases', async () => {
    mock.method(sessionsRepository, 'findAll', async () => []);
    const apply = mock.method(seedService, 'apply', async () => ({
      themes: [{ id: 'theme-1', name: 'JavaScript' }],
      sessions: [],
    }));

    const result = await seedService.applyIfEmpty();

    assert.equal(result, true);
    assert.equal(apply.mock.callCount(), 1);
  });
});
