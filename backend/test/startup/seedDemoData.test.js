import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import { seedService } from '../../src/seed/seed.service.js';
import { seedDemoData } from '../../src/startup/seedDemoData.js';

afterEach(() => {
  mock.restoreAll();
});

function createLogger() {
  return { log: mock.fn(), error: mock.fn() };
}

describe('seedDemoData · siembra automática del demo', () => {
  it('sin demo no consulta ni siembra y no registra nada', async () => {
    const applyIfEmpty = mock.method(seedService, 'applyIfEmpty', async () => true);
    const logger = createLogger();

    const result = await seedDemoData({ demo: false, logger });

    assert.equal(result, false);
    assert.equal(applyIfEmpty.mock.callCount(), 0);
    assert.equal(logger.log.mock.callCount(), 0);
    assert.equal(logger.error.mock.callCount(), 0);
  });

  it('con demo y sin clases siembra y registra el resultado', async () => {
    const applyIfEmpty = mock.method(seedService, 'applyIfEmpty', async () => true);
    const logger = createLogger();

    const result = await seedDemoData({ demo: true, logger });

    assert.equal(result, true);
    assert.equal(applyIfEmpty.mock.callCount(), 1);
    assert.equal(logger.error.mock.callCount(), 0);
    assert.equal(logger.log.mock.callCount(), 1);
    assert.match(logger.log.mock.calls[0].arguments[0], /Datos de ejemplo cargados/);
  });

  it('con demo y clases existentes no escribe y lo registra', async () => {
    const applyIfEmpty = mock.method(seedService, 'applyIfEmpty', async () => false);
    const logger = createLogger();

    const result = await seedDemoData({ demo: true, logger });

    assert.equal(result, false);
    assert.equal(applyIfEmpty.mock.callCount(), 1);
    assert.equal(logger.error.mock.callCount(), 0);
    assert.equal(logger.log.mock.callCount(), 1);
    assert.match(logger.log.mock.calls[0].arguments[0], /Ya hay clases registradas/);
  });

  it('si la semilla falla registra el error, no lanza y devuelve false', async () => {
    mock.method(seedService, 'applyIfEmpty', async () => {
      throw new Error('disco lleno');
    });
    const logger = createLogger();

    const result = await seedDemoData({ demo: true, logger });

    assert.equal(result, false);
    assert.equal(logger.log.mock.callCount(), 0);
    assert.equal(logger.error.mock.callCount(), 1);
    const [message] = logger.error.mock.calls[0].arguments;
    assert.match(message, /No se pudieron cargar los datos de ejemplo/);
    assert.match(message, /disco lleno/);
  });
});
