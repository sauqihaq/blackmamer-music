import { get, put, BlobPreconditionFailedError } from '@vercel/blob';

const path = 'soundcloud/catalog-v1.json';
const hosts = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']);
const budgets = new Map();

// Per-instance burst guard. Store only transient counters, never IPs in the catalog.
function allowWrite(req) {
  const key = req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
  const minute = Math.floor(Date.now() / 60000);
  if (budgets.size >= 4096) budgets.clear();
  const entry = budgets.get(key);
  if (entry?.minute === minute) return ++entry.count <= 12;
  budgets.set(key, { minute, count: 1 });
  return true;
}

export async function canonicalTrack(raw, request = fetch) {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  let url;
  try { url = new URL(raw); } catch { return null; }
  for (let i = 0; i < 4; i++) {
    if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password ||
        [...url.searchParams.keys()].some(k => /secret|token/i.test(k))) return null;
    const p = url.pathname.replace(/\/$/, '');
    if (hosts.has(url.hostname)) {
      if (!/^\/[\w-]{1,100}\/[\w-]{1,255}$/.test(p) || /\/sets$/i.test(p)) return null;
      return 'https://soundcloud.com' + p.toLowerCase();
    }
    // Follow only SoundCloud short links, never arbitrary redirect targets.
    if (url.hostname !== 'on.soundcloud.com' || !/^\/[\w-]{3,100}$/.test(p)) return null;
    const res = await request('https://on.soundcloud.com' + p, {
      redirect: 'manual', signal: AbortSignal.timeout(4000),
    });
    const location = res.headers.get('location');
    await res.body?.cancel();
    if (!location || res.status < 300 || res.status >= 400) return null;
    url = new URL(location, url);
  }
  return null;
}

export async function verifyTrack(url, request = fetch) {
  const response = await request('https://soundcloud.com/oembed?format=json&url=' + encodeURIComponent(url),
    { redirect: 'error', signal: AbortSignal.timeout(6000) });
  if (response.status === 404 || response.status === 403 || response.status === 400) return null;
  if (!response.ok) throw new Error('SoundCloud unavailable');
  const data = await response.json();
  const match = /api\.soundcloud\.com%2Ftracks%2F(\d+)(?:&|")/i.exec(data.html || '');
  if (!match || !data.title || !data.author_name) return null;
  const by = ' by ' + data.author_name;
  const title = data.title.endsWith(by) ? data.title.slice(0, -by.length) : data.title;
  const artwork = data.thumbnail_url || '';
  return {
    id: 'sc-' + match[1], title: title.trim().slice(0, 300), artist: data.author_name.slice(0, 150),
    permalinkUrl: url, duration: 0,
    cover: /^https:\/\/i\d+\.sndcdn\.com\/[\w.-]+$/.test(artwork) ? artwork : '/covers/cover-vinyl.webp',
  };
}

async function readCatalog() {
  const file = await get(path, { access: 'private', useCache: false });
  if (!file) return { items: [], etag: null };
  const items = await new Response(file.stream).json();
  if (!Array.isArray(items) || !file.blob.etag) throw new Error('Invalid catalog');
  return { items, etag: file.blob.etag };
}

export async function saveTrack(track, read = readCatalog, write = put) {
  // Concurrent imports must merge, including two simultaneous first writes.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { items, etag } = await read();
    const duplicate = items.find(t => t.id === track.id || t.permalinkUrl === track.permalinkUrl);
    if (duplicate) return duplicate;
    const body = JSON.stringify([track, ...items]);
    if (Buffer.byteLength(body) > 4000000) throw new Error('Catalog full');
    try {
      await write(path, body, {
        access: 'private', contentType: 'application/json', addRandomSuffix: false,
        ...(etag ? { ifMatch: etag, allowOverwrite: true } : { allowOverwrite: false }),
      });
      return track;
    } catch (error) {
      if (etag && !(error instanceof BlobPreconditionFailedError)) throw error;
      if (!etag && attempt > 0) throw error;
    }
  }
  throw new Error('Concurrent imports');
}

const normalize = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export function searchCatalog(items, q) {
  const words = normalize(q).split(/\s+/);
  return items.filter(t => {
    const haystack = normalize(t.title + ' ' + t.artist + ' ' + t.permalinkUrl.slice(23).replace(/[-/]/g, ' '));
    return words.every(word => haystack.includes(word));
  }).slice(0, 30);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    if (req.method === 'GET') {
      const q = String(req.query.q || '').trim().slice(0, 100);
      if (q.length < 2) return res.status(200).json([]);
      return res.status(200).json(searchCatalog((await readCatalog()).items, q));
    }
    if (req.method !== 'POST') return res.status(405).end();
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(415).end();
    if (!allowWrite(req)) return res.status(429).end();
    const url = await canonicalTrack(req.body?.url);
    const item = url && await verifyTrack(url);
    if (!item) return res.status(422).json({ error: 'Public SoundCloud track required' });
    return res.status(200).json(await saveTrack(item));
  } catch (error) {
    console.warn('SoundCloud catalog unavailable', error.name);
    return res.status(503).json({ error: 'Catalog unavailable' });
  }
}
