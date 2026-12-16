import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createApp } from '../../src/app.js';
import { validateStoredData } from '../../src/startup/validateStoredData.js';
import { startServer } from '../../src/startup/startServer.js';
import { sessionsRepository } from '../../src/sessions/sessions.repository.js';
import { settingsRepository } from '../../src/settings/settings.repository.js';
import { createFileStore } from '../../src/storage/fileStore.js';
import { themesRepository } from '../../src/themes/themes.repository.js';

const INDEX_HTML = '<!doctype html><html><body>StudyTrack</body></html>';

let distDir;
let dataDir;
let running;

function validateTempData() {
  return validateStoredData({
    sessionsStore: createFileStore(join(dataDir, 'sessions.json')),
    themesStore: createFileStore(join(dataDir, 'themes.json')),
    settingsStore: createFileStore(join(dataDir, 'settings.json')),
  });
}

function createLogger() {
  return { log: mock.fn(), error: mock.fn() };
}

function startWithConfig(config, logger = createLogger()) {
  return startServer({
    config,
    frontendDistDir: distDir,
    validateData: validateTempData,
    logger,
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

beforeEach(() => {
  mock.method(console, 'info', () => {});
});

afterEach(() => {
  mock.restoreAll();
});

before(async () => {
  distDir = await mkdtemp(join(tmpdir(), 'studytrack-start-dist-'));
  dataDir = await mkdtemp(join(tmpdir(), 'studytrack-start-data-'));
  await writeFile(join(distDir, 'index.html'), INDEX_HTML);

  running = await startServer({
    config: { port: 0, host: '127.0.0.1' },
    frontendDistDir: distDir,
    validateData: validateTempData,
    logger: { log: () => {} },
  });
});

after(async () => {
  if (running?.server) {
    await new Promise((resolve, reject) => {
      running.server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  if (distDir) await rm(distDir, { recursive: true, force: true });
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
});

describe('startServer · arranque de producción', () => {
  it('abre un puerto libre y responde /api/health', async () => {
    const response = await fetch(`http://127.0.0.1:${running.port}/api/health`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok', app: 'StudyTrack' });
  });

  it('sirve la interfaz del build inyectado', async () => {
    const response = await fetch(`http://127.0.0.1:${running.port}/`);

    assert.equal(response.status, 200);
    assert.match(await response.text(), /StudyTrack/);
  });

  it('no crea la app si la validación falla', async () => {
    let appCreated = false;

    await assert.rejects(
      () => startServer({
        config: { port: 0, host: '127.0.0.1' },
        validateData: async () => {
          throw new Error('datos incoherentes');
        },
        createAppFn: () => {
          appCreated = true;
          return createApp();
        },
        logger: { log: () => {} },
      }),
      /datos incoherentes/,
    );

    assert.equal(appCreated, false);
  });
});

describe('startServer · siembra automática del demo', () => {
  it('con demo activo y sin clases siembra antes de aceptar peticiones', async () => {
    const events = [];
    mock.method(sessionsRepository, 'findAll', async () => {
      events.push('sessions.findAll');
      return [];
    });
    mock.method(themesRepository, 'findAll', async () => {
      events.push('themes.findAll');
      return [];
    });
    mock.method(settingsRepository, 'findAll', async () => {
      events.push('settings.findAll');
      return [];
    });
    mock.method(settingsRepository, 'upsert', async (version) => {
      events.push('settings.upsert');
      return version;
    });
    mock.method(themesRepository, 'insertMany', async (themes) => {
      events.push('themes.insertMany');
      return themes;
    });
    mock.method(sessionsRepository, 'insertMany', async (sessions) => {
      events.push('sessions.insertMany');
      return sessions;
    });
    const logger = createLogger();

    const started = await startWithConfig({ port: 0, host: '127.0.0.1', demo: true }, logger);

    try {
      const response = await fetch(`http://127.0.0.1:${started.port}/api/health`);

      assert.equal(response.status, 200);
      assert.deepEqual(events, [
        'sessions.findAll',
        'sessions.findAll',
        'themes.findAll',
        'settings.findAll',
        'settings.upsert',
        'themes.insertMany',
        'sessions.insertMany',
      ]);
      assert.equal(logger.error.mock.callCount(), 0);
      assert.match(logger.log.mock.calls[0].arguments[0], /Datos de ejemplo cargados/);
    } finally {
      await closeServer(started.server);
    }
  });

  it('con demo activo y clases existentes no modifica ni duplica datos', async () => {
    mock.method(sessionsRepository, 'findAll', async () => [
      { id: 'session-1', themeId: 'theme-1' },
    ]);
    const themesInsert = mock.method(themesRepository, 'insertMany', async () => {
      throw new Error('no debe escribir temáticas');
    });
    const sessionsInsert = mock.method(sessionsRepository, 'insertMany', async () => {
      throw new Error('no debe escribir clases');
    });
    const settingsUpsert = mock.method(settingsRepository, 'upsert', async () => {
      throw new Error('no debe escribir configuración');
    });
    const logger = createLogger();

    const started = await startWithConfig({ port: 0, host: '127.0.0.1', demo: true }, logger);

    try {
      const response = await fetch(`http://127.0.0.1:${started.port}/api/health`);

      assert.equal(response.status, 200);
      assert.equal(themesInsert.mock.callCount(), 0);
      assert.equal(sessionsInsert.mock.callCount(), 0);
      assert.equal(settingsUpsert.mock.callCount(), 0);
      assert.equal(logger.error.mock.callCount(), 0);
      assert.match(logger.log.mock.calls[0].arguments[0], /Ya hay clases registradas/);
    } finally {
      await closeServer(started.server);
    }
  });

  it('sin demo no consulta las clases ni escribe nada al arrancar', async () => {
    const sessionsFindAll = mock.method(sessionsRepository, 'findAll', async () => {
      throw new Error('no debe sembrar sin demo');
    });
    mock.method(settingsRepository, 'upsert', async () => {
      throw new Error('no debe escribir sin demo');
    });
    const logger = createLogger();

    const started = await startWithConfig({ port: 0, host: '127.0.0.1', demo: false }, logger);

    try {
      const response = await fetch(`http://127.0.0.1:${started.port}/api/health`);

      assert.equal(response.status, 200);
      assert.equal(sessionsFindAll.mock.callCount(), 0);
      assert.equal(logger.error.mock.callCount(), 0);
    } finally {
      await closeServer(started.server);
    }
  });

  it('con demo activo confía en el proxy y limita las escrituras de la app', async () => {
    const started = await startServer({
      config: { port: 0, host: '127.0.0.1', demo: true },
      frontendDistDir: distDir,
      validateData: async () => {},
      seedDemo: async () => false,
      logger: { log: () => {} },
    });
    const writeFrom = (ip) => fetch(`http://127.0.0.1:${started.port}/api/no-existe`, {
      method: 'POST',
      headers: { 'X-Forwarded-For': ip },
    });

    try {
      for (let index = 0; index < 60; index += 1) {
        assert.equal((await writeFrom('198.51.100.1')).status, 404);
      }

      assert.equal((await writeFrom('198.51.100.1')).status, 429);
      assert.equal((await writeFrom('198.51.100.2')).status, 404);
    } finally {
      await closeServer(started.server);
    }
  });

  it('si la semilla demo falla registra el error y sigue sirviendo la aplicación', async () => {
    mock.method(sessionsRepository, 'findAll', async () => []);
    mock.method(themesRepository, 'findAll', async () => []);
    mock.method(settingsRepository, 'findAll', async () => []);
    mock.method(settingsRepository, 'upsert', async () => {
      throw new Error('disco lleno');
    });
    const themesInsert = mock.method(themesRepository, 'insertMany', async () => {
      throw new Error('no debe escribir temáticas');
    });
    const sessionsInsert = mock.method(sessionsRepository, 'insertMany', async () => {
      throw new Error('no debe escribir clases');
    });
    const logger = createLogger();

    const started = await startWithConfig({ port: 0, host: '127.0.0.1', demo: true }, logger);

    try {
      const health = await fetch(`http://127.0.0.1:${started.port}/api/health`);
      const root = await fetch(`http://127.0.0.1:${started.port}/`);

      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { status: 'ok', app: 'StudyTrack' });
      assert.equal(root.status, 200);
      assert.equal(themesInsert.mock.callCount(), 0);
      assert.equal(sessionsInsert.mock.callCount(), 0);
      assert.equal(logger.error.mock.callCount(), 1);
      const [message] = logger.error.mock.calls[0].arguments;
      assert.match(message, /No se pudieron cargar los datos de ejemplo/);
      assert.match(message, /disco lleno/);
    } finally {
      await closeServer(started.server);
    }
  });
});
