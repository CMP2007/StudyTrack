import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createApp } from '../src/app.js';

const INDEX_HTML = '<!doctype html><html><body>StudyTrack</body></html>';
const ASSET_JS = 'console.log("StudyTrack");';

let distDir;
let server;
let baseUrl;

async function listen(app) {
  const running = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => running.once('listening', resolve));

  return {
    server: running,
    baseUrl: `http://127.0.0.1:${running.address().port}`,
  };
}

async function close(running) {
  await new Promise((resolve, reject) => {
    running.close((error) => (error ? reject(error) : resolve()));
  });
}

beforeEach(() => {
  mock.method(console, 'info', () => {});
});

afterEach(() => {
  mock.restoreAll();
});

before(async () => {
  distDir = await mkdtemp(join(tmpdir(), 'studytrack-static-'));
  await mkdir(join(distDir, 'assets'));
  await writeFile(join(distDir, 'index.html'), INDEX_HTML);
  await writeFile(join(distDir, 'assets', 'app.js'), ASSET_JS);
  ({ server, baseUrl } = await listen(createApp({ frontendDistDir: distDir })));
});

after(async () => {
  await close(server);
  await rm(distDir, { recursive: true, force: true });
});

describe('app · servido de la interfaz construida', () => {
  it('GET / entrega index.html', async () => {
    const response = await fetch(`${baseUrl}/`);

    assert.equal(response.status, 200);
    assert.match(await response.text(), /StudyTrack/);
  });

  it('GET /index.html entrega index.html', async () => {
    const response = await fetch(`${baseUrl}/index.html`);

    assert.equal(response.status, 200);
    assert.match(await response.text(), /StudyTrack/);
  });

  it('sirve los assets existentes', async () => {
    const response = await fetch(`${baseUrl}/assets/app.js`);

    assert.equal(response.status, 200);
    assert.equal(await response.text(), ASSET_JS);
  });

  it('una ruta de navegación desconocida entrega index.html', async () => {
    const response = await fetch(`${baseUrl}/historial`);

    assert.equal(response.status, 200);
    assert.match(await response.text(), /StudyTrack/);
  });

  it('una ruta de la API desconocida sigue siendo 404 JSON', async () => {
    const response = await fetch(`${baseUrl}/api/desconocida`);

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Ruta no encontrada' });
  });

  it('un asset inexistente responde 404 y no entrega la interfaz', async () => {
    const response = await fetch(`${baseUrl}/assets/inexistente.js`);

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Ruta no encontrada' });
  });

  it('un método que no es GET/HEAD responde 404 JSON', async () => {
    const response = await fetch(`${baseUrl}/historial`, { method: 'POST' });

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Ruta no encontrada' });
  });
});

describe('app · interfaz construida ausente', () => {
  it('responde 503 en rutas de navegación y mantiene la API operativa', async () => {
    const emptyDir = await mkdtemp(join(tmpdir(), 'studytrack-empty-'));
    const running = await listen(createApp({ frontendDistDir: emptyDir }));

    try {
      const root = await fetch(`${running.baseUrl}/`);
      assert.equal(root.status, 503);
      assert.match(await root.text(), /npm run build/);

      const route = await fetch(`${running.baseUrl}/historial`);
      assert.equal(route.status, 503);

      const health = await fetch(`${running.baseUrl}/api/health`);
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { status: 'ok', app: 'StudyTrack' });
    } finally {
      await close(running.server);
      await rm(emptyDir, { recursive: true, force: true });
    }
  });
});
