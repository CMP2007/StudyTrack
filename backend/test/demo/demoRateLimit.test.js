import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import express from 'express';

import { createApp } from '../../src/app.js';
import { createDemoRateLimit } from '../../src/demo/demoRateLimit.js';

beforeEach(() => {
  mock.method(console, 'info', () => {});
});

afterEach(() => {
  mock.restoreAll();
});

async function listen(app) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

async function close(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function createLimitedApp({ limiterOptions = {}, trustProxy = false } = {}) {
  const app = express();
  app.set('trust proxy', trustProxy);

  let writes = 0;
  const limiter = createDemoRateLimit(limiterOptions);

  app.use('/api', limiter);
  app.get('/api/items', (_request, response) => response.json({ ok: true }));
  app.post('/api/items', (_request, response) => {
    writes += 1;
    response.json({ ok: true, writes });
  });

  return { app, limiter, getWrites: () => writes };
}

function postWrite(baseUrl, headers = {}) {
  return fetch(`${baseUrl}/api/items`, { method: 'POST', headers });
}

describe('demoRateLimit · límite de escrituras por IP', () => {
  it('permite 60 escrituras y rechaza la 61 con 429, Retry-After y mensaje en español', async () => {
    const now = 1_000_000;
    const { app, getWrites } = createLimitedApp({ limiterOptions: { now: () => now } });
    const { server, baseUrl } = await listen(app);

    try {
      for (let index = 0; index < 60; index += 1) {
        const response = await postWrite(baseUrl);
        assert.equal(response.status, 200);
      }
      assert.equal(getWrites(), 60);

      const blocked = await postWrite(baseUrl);

      assert.equal(blocked.status, 429);
      assert.equal(blocked.headers.get('retry-after'), '300');
      const body = await blocked.json();
      assert.match(body.error, /límite de escrituras/i);
      assert.match(body.error, /demo/i);
      assert.equal(getWrites(), 60);
    } finally {
      await close(server);
    }
  });

  it('vuelve a permitir escrituras cuando caduca la ventana de 5 minutos', async () => {
    let time = 1_000_000;
    const { app } = createLimitedApp({ limiterOptions: { maxWrites: 2, now: () => time } });
    const { server, baseUrl } = await listen(app);

    try {
      assert.equal((await postWrite(baseUrl)).status, 200);
      assert.equal((await postWrite(baseUrl)).status, 200);
      assert.equal((await postWrite(baseUrl)).status, 429);

      time += 5 * 60 * 1000 - 1;
      assert.equal((await postWrite(baseUrl)).status, 429);

      time += 1;
      assert.equal((await postWrite(baseUrl)).status, 200);
    } finally {
      await close(server);
    }
  });

  it('no cuenta lecturas y las sigue sirviendo tras alcanzar el límite', async () => {
    const now = 1_000_000;
    const { app } = createLimitedApp({ limiterOptions: { maxWrites: 2, now: () => now } });
    const { server, baseUrl } = await listen(app);

    try {
      for (let index = 0; index < 5; index += 1) {
        assert.equal((await fetch(`${baseUrl}/api/items`)).status, 200);
      }

      assert.equal((await postWrite(baseUrl)).status, 200);
      assert.equal((await postWrite(baseUrl)).status, 200);
      assert.equal((await postWrite(baseUrl)).status, 429);
      assert.equal((await fetch(`${baseUrl}/api/items`)).status, 200);
    } finally {
      await close(server);
    }
  });

  it('purga las IPs caducadas para acotar la memoria', async () => {
    let time = 1_000_000;
    const { app, limiter } = createLimitedApp({
      trustProxy: 1,
      limiterOptions: { maxWrites: 1, maxEntries: 2, now: () => time },
    });
    const { server, baseUrl } = await listen(app);

    try {
      const writeFrom = (ip) => postWrite(baseUrl, { 'X-Forwarded-For': ip });

      assert.equal((await writeFrom('203.0.113.1')).status, 200);
      assert.equal((await writeFrom('203.0.113.2')).status, 200);
      assert.equal(limiter.size(), 2);

      time += 5 * 60 * 1000;
      assert.equal((await writeFrom('203.0.113.3')).status, 200);
      assert.equal(limiter.size(), 1);
    } finally {
      await close(server);
    }
  });

  it('sin trust proxy dos X-Forwarded-For falsos comparten contador', async () => {
    const now = 1_000_000;
    const { app } = createLimitedApp({
      trustProxy: false,
      limiterOptions: { maxWrites: 2, now: () => now },
    });
    const { server, baseUrl } = await listen(app);

    try {
      assert.equal((await postWrite(baseUrl, { 'X-Forwarded-For': '198.51.100.1' })).status, 200);
      assert.equal((await postWrite(baseUrl, { 'X-Forwarded-For': '198.51.100.2' })).status, 200);
      assert.equal((await postWrite(baseUrl, { 'X-Forwarded-For': '198.51.100.3' })).status, 429);
    } finally {
      await close(server);
    }
  });

  it('con trust proxy en 1 distingue la IP real por X-Forwarded-For', async () => {
    const now = 1_000_000;
    const { app } = createLimitedApp({
      trustProxy: 1,
      limiterOptions: { maxWrites: 2, now: () => now },
    });
    const { server, baseUrl } = await listen(app);

    try {
      const first = { 'X-Forwarded-For': '198.51.100.1' };
      const second = { 'X-Forwarded-For': '198.51.100.2' };

      assert.equal((await postWrite(baseUrl, first)).status, 200);
      assert.equal((await postWrite(baseUrl, second)).status, 200);
      assert.equal((await postWrite(baseUrl, first)).status, 200);
      assert.equal((await postWrite(baseUrl, first)).status, 429);
      assert.equal((await postWrite(baseUrl, second)).status, 200);
    } finally {
      await close(server);
    }
  });
});

describe('app · montaje del limitador solo en demo', () => {
  it('en demo limita las escrituras de la API y en desarrollo no se monta', async () => {
    const demo = await listen(createApp({ demo: true }));
    const development = await listen(createApp({ demo: false }));

    try {
      for (let index = 0; index < 60; index += 1) {
        const response = await fetch(`${demo.baseUrl}/api/no-existe`, { method: 'POST' });
        assert.equal(response.status, 404);
      }

      const blocked = await fetch(`${demo.baseUrl}/api/no-existe`, { method: 'POST' });
      assert.equal(blocked.status, 429);
      assert.match((await blocked.json()).error, /límite de escrituras/i);

      for (let index = 0; index < 61; index += 1) {
        const response = await fetch(`${development.baseUrl}/api/no-existe`, { method: 'POST' });
        assert.equal(response.status, 404);
      }
    } finally {
      await close(demo.server);
      await close(development.server);
    }
  });
});
