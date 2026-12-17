import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BlobPreconditionFailedError } from '@vercel/blob';
import { canonicalTrack, saveTrack, searchCatalog, verifyTrack } from '../api/community.js';

const url = 'https://soundcloud.com/forss/flickermood';
const entry = { id: 'sc-293', title: 'Flickermood', artist: 'Forss', permalinkUrl: url };

test('canonical links discard attribution and private URLs stay out of the catalog', async () => {
  assert.equal(await canonicalTrack('https://m.soundcloud.com/Forss/Flickermood/?utm_source=share#t=5'), url);
  for (const bad of [url + '/s-secret', url + '?secret_token=private', url + '/extra', 'https://soundcloud.com/forss/sets/demo',
    'https://soundcloud.com.evil.example/f/t', 'https://user:pass@soundcloud.com/a/b', 'ftp://soundcloud.com/a/b']) {
    assert.equal(await canonicalTrack(bad), null);
  }
});

test('short links can only redirect to supported public SoundCloud URLs', async () => {
  for (const destination of [url, url + '/s-hidden', 'https://example.com/a/b']) {
    let requests = 0;
    const item = await canonicalTrack('https://on.soundcloud.com/ABCD?si=private', async target => {
      requests++;
      assert.equal(target, 'https://on.soundcloud.com/ABCD');
      return Response.redirect(destination);
    });
    assert.equal(requests, 1);
    assert.equal(item, destination === url ? url : null);
  }
});

test('only verified track metadata is published', async () => {
  const metadata = { title: 'Flickermood by Forss', author_name: 'Forss', thumbnail_url: 'https://example.com/a',
    html: '<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F293&auto_play=false"></iframe>' };
  const request = async () => Response.json(metadata);
  assert.deepEqual(await verifyTrack(url, request), { ...entry, cover: '/covers/cover-vinyl.webp', duration: 0 });
  metadata.html = metadata.html.replace('tracks', 'playlists');
  assert.equal(await verifyTrack(url, request), null);
});

test('simultaneous writes retry without losing songs, repeated IDs do not write', async () => {
  let items = [];
  let etag = null;
  let updates = 0;
  const read = async () => ({ items, etag });
  const write = async (_, body, opts) => {
    assert.equal(opts.access, 'private');
    if ((opts.ifMatch ?? null) !== etag) throw new BlobPreconditionFailedError();
    items = JSON.parse(body);
    etag = String(++updates);
  };
  const inputs = [entry, { ...entry, id: 'sc-100', permalinkUrl: url + '-2' }, { ...entry, id: 'sc-200', permalinkUrl: url + '-3' }];
  await Promise.all(inputs.map(t => saveTrack(t, read, write)));
  await saveTrack({ ...entry, permalinkUrl: url + '-new' }, read, write);
  assert.equal(updates, 3);
  assert.deepEqual(items.map(t => t.id).sort(), ['sc-100', 'sc-200', 'sc-293']);
});

test('search covers titles and artists with mixed case and accents', () => {
  assert.deepEqual(searchCatalog([entry], 'FÓRSS flicker'), [entry]);
  assert.deepEqual(searchCatalog([entry], 'nonexistent'), []);
});
