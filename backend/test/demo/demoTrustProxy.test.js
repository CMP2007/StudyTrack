import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createApp } from '../../src/app.js';

describe('createApp · trust proxy', () => {
  it('queda desactivado por defecto y sin modo demo', () => {
    assert.equal(createApp().get('trust proxy'), false);
    assert.equal(createApp({ demo: false }).get('trust proxy'), false);
  });

  it('se fija a 1 solo con el modo demo activo', () => {
    assert.equal(createApp({ demo: true }).get('trust proxy'), 1);
  });
});
