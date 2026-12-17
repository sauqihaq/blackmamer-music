import type { SubsonicConfig, Track } from '../types/music';

/**
 * Compact standard MD5 implementation used solely for OpenSubsonic/Subsonic
 * salted auth tokens (`t = md5(password + salt)`), avoiding external crypto deps.
 */
function md5(input: string): string {
  const utf8 = unescape(encodeURIComponent(input));
  const bytes: number[] = [];
  for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 8; i++) bytes.push((bitLen >>> (i * 8)) & 0xff);

  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];

  let a0 = 0x67452301 >>> 0;
  let b0 = 0xefcdab89 >>> 0;
  let c0 = 0x98badcfe >>> 0;
  let d0 = 0x10325476 >>> 0;

  const M = new Uint32Array(16);
  for (let off = 0; off < bytes.length; off += 64) {
    for (let j = 0; j < 16; j++) {
      const k = off + j * 4;
      M[j] = (bytes[k] | (bytes[k + 1] << 8) | (bytes[k + 2] << 16) | (bytes[k + 3] << 24)) >>> 0;
    }
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F = 0, g = 0;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const hex = (n: number) =>
    [0, 8, 16, 24].map((sh) => ((n >>> sh) & 0xff).toString(16).padStart(2, '0')).join('');
  return hex(a0) + hex(b0) + hex(c0) + hex(d0);
}

function buildAuthParams(cfg: SubsonicConfig): URLSearchParams {
  const salt = Math.random().toString(36).slice(2, 10);
  const token = md5(`${cfg.password}${salt}`);
  return new URLSearchParams({
    u: cfg.username.trim(),
    t: token,
    s: salt,
    v: '1.16.1',
    c: 'BlackmamerMusic',
    f: 'json',
  });
}

function baseUrl(cfg: SubsonicConfig): string {
  return cfg.url.trim().replace(/\/+$/, '');
}

interface SubsonicSong {
  id: string;
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  duration?: number;
  coverArt?: string;
}

function mapSong(song: SubsonicSong, cfg: SubsonicConfig): Track {
  const root = baseUrl(cfg);
  const streamParams = buildAuthParams(cfg);
  streamParams.set('id', song.id);
  let cover = '/covers/cover-vinyl.webp';
  if (song.coverArt) {
    const coverParams = buildAuthParams(cfg);
    coverParams.set('id', song.coverArt);
    coverParams.set('size', '512');
    cover = `${root}/rest/getCoverArt?${coverParams.toString()}`;
  }
  return {
    id: `sub-${song.id}`,
    title: song.title || 'Untitled',
    artist: song.artist || 'Unknown Artist',
    album: song.album || 'Server Library',
    genre: song.genre || 'Music',
    duration: Math.max(1, song.duration || 180),
    cover,
    source: 'subsonic',
    audioUrl: `${root}/rest/stream?${streamParams.toString()}`,
  };
}

export function isSubsonicConfigured(cfg: SubsonicConfig): boolean {
  return Boolean(cfg.enabled && cfg.url.trim() && cfg.username.trim() && cfg.password);
}

async function subsonicGet<T>(cfg: SubsonicConfig, endpoint: string, extra?: Record<string, string>): Promise<T> {
  const params = buildAuthParams(cfg);
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => params.set(k, v));
  }
  const res = await fetch(`${baseUrl(cfg)}/rest/${endpoint}?${params.toString()}`);
  if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
  const data = (await res.json()) as { 'subsonic-response'?: T & { status?: string; error?: { message?: string } } };
  const body = data['subsonic-response'];
  if (!body || body.status !== 'ok') {
    throw new Error(body?.error?.message || 'Subsonic server rejected credentials.');
  }
  return body;
}

export async function pingSubsonic(cfg: SubsonicConfig): Promise<string> {
  const res = await subsonicGet<{ serverVersion?: string; type?: string }>(cfg, 'ping');
  return `${res.type || 'OpenSubsonic'} ${res.serverVersion || ''}`.trim();
}

export async function fetchSubsonicSongs(cfg: SubsonicConfig, size = 50): Promise<Track[]> {
  if (!isSubsonicConfigured(cfg)) return [];
  const res = await subsonicGet<{ randomSongs?: { song?: SubsonicSong[] } }>(cfg, 'getRandomSongs', {
    size: String(size),
  });
  return (res.randomSongs?.song ?? []).map((s) => mapSong(s, cfg));
}

export async function searchSubsonicSongs(cfg: SubsonicConfig, query: string): Promise<Track[]> {
  if (!isSubsonicConfigured(cfg) || !query.trim()) return [];
  const res = await subsonicGet<{ searchResult3?: { song?: SubsonicSong[] } }>(cfg, 'search3', {
    query: query.trim(),
    artistCount: '0',
    albumCount: '0',
    songCount: '20',
  });
  return (res.searchResult3?.song ?? []).map((s) => mapSong(s, cfg));
}
