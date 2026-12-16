import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getServerConfig } from '../src/serverConfig.js';

describe('getServerConfig', () => {
  it('escucha en 127.0.0.1:3001 por defecto', () => {
    assert.deepEqual(getServerConfig({}), { port: 3001, host: '127.0.0.1', demo: false });
  });

  it('respeta PORT y HOST explícitos', () => {
    assert.deepEqual(getServerConfig({ PORT: '4000', HOST: '0.0.0.0' }), {
      port: 4000,
      host: '0.0.0.0',
      demo: false,
    });
  });

  it('usa los valores por defecto cuando PORT o HOST están vacíos', () => {
    assert.deepEqual(getServerConfig({ PORT: '', HOST: '   ' }), {
      port: 3001,
      host: '127.0.0.1',
      demo: false,
    });
  });

  it('usa el puerto por defecto si PORT no es numérico', () => {
    assert.deepEqual(getServerConfig({ PORT: 'no-es-un-puerto' }), {
      port: 3001,
      host: '127.0.0.1',
      demo: false,
    });
  });

  it('activa demo solo con STUDYTRACK_DEMO=true o 1', () => {
    assert.equal(getServerConfig({ STUDYTRACK_DEMO: 'true' }).demo, true);
    assert.equal(getServerConfig({ STUDYTRACK_DEMO: '1' }).demo, true);
    assert.equal(getServerConfig({ STUDYTRACK_DEMO: ' true ' }).demo, true);

    for (const value of ['', 'false', '0', 'TRUE', 'yes', 'on', '2']) {
      assert.equal(getServerConfig({ STUDYTRACK_DEMO: value }).demo, false, value);
    }
  });
});
