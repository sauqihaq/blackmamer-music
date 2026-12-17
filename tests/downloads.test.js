import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import handler from '../api/downloads.js';
import appsJsonHandler from '../api/apps-json.js';

function createRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: undefined,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    end() {
      return this;
    },
  };
}

test('downloads API handles OPTIONS and rejects non-GET methods', async () => {
  const optRes = createRes();
  await handler({ method: 'OPTIONS' }, optRes);
  assert.equal(optRes.statusCode, 204);

  const postRes = createRes();
  await handler({ method: 'POST' }, postRes);
  assert.equal(postRes.statusCode, 405);
});

test('downloads API returns only verified binary files as same-origin /downloads URLs', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const s = String(url);
    if (s.includes('/version.json')) {
      assert.equal(init.method, 'GET');
      return new Response(JSON.stringify({ version: '1.2.3', pubDate: '2026-12-17T10:00:00Z' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    assert.equal(init.method, 'HEAD');
    if (s.endsWith('.exe')) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'application/octet-stream', 'content-length': '18350080' },
      });
    }
    if (s.endsWith('.apk')) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': '1200' },
      });
    }
    return new Response(null, { status: 404 });
  };
  try {
    const res = createRes();
    await handler({ method: 'GET' }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
      version: '1.2.3',
      pubDate: '2026-12-17T10:00:00Z',
      files: {
        windows: {
          url: '/downloads/Blackmamer-Music-Windows-x64.exe?v=1.2.3',
          name: 'Blackmamer-Music-Windows-x64.exe',
          size: 18350080,
        },
      },
    });
    assert.match(res.headers['cache-control'], /s-maxage=60/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('downloads API returns empty object with short cache when no installers exist', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 404 });
  try {
    const res = createRes();
    await handler({ method: 'GET' }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { files: {} });
    assert.match(res.headers['cache-control'], /s-maxage=15/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('download page source and public version.json do not expose GitHub links', () => {
  for (const rel of ['src/download/platforms.ts', 'src/download/main.tsx', 'public/version.json', 'download/index.html']) {
    const text = readFileSync(resolve(rel), 'utf8').toLowerCase();
    assert.ok(!text.includes('github'), `Unexpected github reference in ${rel}`);
    assert.ok(!text.includes('sauqihaq'), `Unexpected username reference in ${rel}`);
  }
});

test('apps.json API handles OPTIONS/POST and builds valid AltStore/SideStore source with Range fallback', async () => {
  const optRes = createRes();
  await appsJsonHandler({ method: 'OPTIONS' }, optRes);
  assert.equal(optRes.statusCode, 204);

  const postRes = createRes();
  await appsJsonHandler({ method: 'POST' }, postRes);
  assert.equal(postRes.statusCode, 405);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const s = String(url);
    if (s.includes('/version.json')) {
      return new Response(JSON.stringify({ version: '1.0.1', pubDate: '2026-12-17T12:59:04Z', notes: 'Fix HP' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (init.method === 'HEAD') {
      return new Response(null, { status: 200, headers: { 'content-type': 'application/octet-stream' } });
    }
    return new Response(new Uint8Array([80]), {
      status: 206,
      headers: { 'content-range': 'bytes 0-0/2575967', 'content-length': '1' },
    });
  };
  try {
    const res = createRes();
    await appsJsonHandler({ method: 'GET' }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-disposition'], 'inline');
    assert.equal(res.body.identifier, 'com.blackmamer.music.source');
    assert.equal(res.body.apps.length, 1);
    const app = res.body.apps[0];
    assert.equal(app.bundleIdentifier, 'com.blackmamer.music');
    assert.deepEqual(app.appPermissions, { entitlements: [], privacy: {} });
    assert.deepEqual(app.versions[0], {
      version: '1.0.1',
      buildVersion: '1.0.1',
      date: '2026-12-17T12:59:04Z',
      localizedDescription: 'Fix HP',
      downloadURL: 'https://blackmamer-music.vercel.app/downloads/Blackmamer-Music-iOS-unsigned.ipa?v=1.0.1',
      size: 2575967,
      minOSVersion: '14.0',
    });
    const raw = JSON.stringify(res.body).toLowerCase();
    assert.ok(!raw.includes('github') && !raw.includes('sauqihaq'));
  } finally {
    globalThis.fetch = origFetch;
  }
});
