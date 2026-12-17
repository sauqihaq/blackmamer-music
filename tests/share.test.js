import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_PACKAGE,
  APP_SCHEME,
  DOWNLOAD_URL,
  PUBLIC_ORIGIN,
  buildOgHtml,
  canonicalSoundCloudPath,
  escapeHtml,
  isAllowedCoverUrl,
  proxyCoverImage,
  resolveShareTarget,
} from '../api/share.js';

test('allowlist accepts official music CDNs and rejects arbitrary/unsafe hosts', () => {
  for (const ok of [
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    'https://i1.sndcdn.com/artworks-abc-t500x500.jpg',
    'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b/c/600x600bb.jpg',
    'https://cdn-images.dzcdn.net/images/cover/abc/500x500.jpg',
    'https://blackmamer-music.vercel.app/icons/icon-512.png',
  ]) {
    assert.equal(isAllowedCoverUrl(ok), true, ok);
  }
  for (const bad of [
    'http://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    'https://127.0.0.1/secret.png',
    'https://169.254.169.254/latest/meta-data',
    'https://i.ytimg.com.evil.example/a.jpg',
    'https://user:pass@i.ytimg.com/a.jpg',
    'https://i.ytimg.com:8443/a.jpg',
    'javascript:alert(1)',
  ]) {
    assert.equal(isAllowedCoverUrl(bad), false, bad);
  }
});

test('canonicalSoundCloudPath accepts public track paths and rejects sets/private paths', () => {
  assert.equal(canonicalSoundCloudPath('/Forss/Flickermood/'), 'forss/flickermood');
  assert.equal(canonicalSoundCloudPath('artist/sets'), null);
  assert.equal(canonicalSoundCloudPath('artist/track/s-secret'), null);
  assert.equal(canonicalSoundCloudPath('../etc/passwd'), null);
});

test('resolveShareTarget fetches YouTube oEmbed and builds safe canonical/redirect URLs', async () => {
  const meta = await resolveShareTarget({ y: 'dQw4w9WgXcQ' }, async (url) => {
    assert.match(url, /^https:\/\/www\.youtube\.com\/oembed\?/);
    return Response.json({ title: 'Test Song <script>', author_name: 'Artist & Co' });
  });
  assert.equal(meta.canonicalUrl, `${PUBLIC_ORIGIN}/s?y=dQw4w9WgXcQ`);
  assert.equal(meta.redirectPath, '/?share=1&y=dQw4w9WgXcQ');
  assert.equal(meta.appUrl, `${APP_SCHEME}://open?share=1&y=dQw4w9WgXcQ`);
  assert.equal(
    meta.intentUrl,
    `intent://open?share=1&y=dQw4w9WgXcQ#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(DOWNLOAD_URL)};end`
  );
  assert.equal(meta.downloadUrl, DOWNLOAD_URL);
  assert.equal(meta.hasTrack, true);
  assert.equal(meta.cover, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  const html = buildOgHtml(meta);
  assert.equal(html.includes('<script>'), true);
  assert.equal(html.includes('Test Song <script>'), false);
  assert.equal(html.includes(escapeHtml('Test Song <script>')), true);
  assert.equal(html.includes('twitter:card" content="summary_large_image"'), true);
  assert.equal(html.includes('href="blackmamer://open?share=1&amp;y=dQw4w9WgXcQ"'), true);
  assert.equal(html.includes(`href="${DOWNLOAD_URL}"`), true);
  assert.equal(html.includes('href="/?share=1&amp;y=dQw4w9WgXcQ"'), true);
});

test('resolveShareTarget strips disallowed cover hosts on generic share links', async () => {
  const meta = await resolveShareTarget({
    t: 'Satu Bulan',
    a: 'Bernadya',
    c: 'https://evil.example/track.png',
  });
  assert.equal(meta.cover, `${PUBLIC_ORIGIN}/icons/icon-512.png`);
  assert.equal(meta.redirectPath.includes('evil.example'), false);
});

test('proxyCoverImage rejects disallowed hosts and SVG responses', async () => {
  const makeRes = () => {
    const headers = {};
    return {
      statusCode: 0,
      headers,
      body: null,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      status(c) { this.statusCode = c; return this; },
      json(v) { this.body = v; return this; },
      send(v) { this.body = v; return this; },
      end() { return this; },
    };
  };

  const r1 = makeRes();
  await proxyCoverImage('https://evil.example/a.png', r1);
  assert.equal(r1.statusCode, 400);

  const r2 = makeRes();
  await proxyCoverImage('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', r2, async () =>
    new Response('<svg/>', { status: 200, headers: { 'content-type': 'image/svg+xml' } })
  );
  assert.equal(r2.statusCode, 415);

  const r3 = makeRes();
  const bytes = new Uint8Array([1, 2, 3, 4]);
  await proxyCoverImage('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', r3, async () =>
    new Response(bytes, { status: 200, headers: { 'content-type': 'image/jpeg' } })
  );
  assert.equal(r3.statusCode, 200);
  assert.equal(r3.headers['access-control-allow-origin'], '*');
  assert.equal(r3.body.byteLength, 4);
});
