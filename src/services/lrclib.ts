import { APP_VERSION } from '../data/defaultCatalog';
import type { LyricLine } from '../types/music';

const CACHE_KEY = 'blackmamer-lrclib-cache-v1';
const MAX_CACHE_ENTRIES = 60;
const CLIENT_HEADER = `Blackmamer Music v${APP_VERSION} (https://github.com/sauqihaq/blackmamer-music)`;

interface LrcLibResponse {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
}

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const regex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/;
  for (const raw of lrc.split(/\r?\n/)) {
    const match = raw.match(regex);
    if (!match) continue;
    const mins = parseInt(match[1], 10) || 0;
    const secs = parseInt(match[2], 10) || 0;
    const frac = match[3] ? parseInt(match[3].padEnd(3, '0'), 10) / 1000 : 0;
    const text = match[4].trim();
    if (!text) continue;
    lines.push({ time: mins * 60 + secs + frac, text });
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

function loadCache(): Record<string, LyricLine[]> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LyricLine[]>) : {};
  } catch {
    return {};
  }
}

function saveCache(key: string, lines: LyricLine[]): void {
  try {
    const cache = loadCache();
    cache[key] = lines;
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE_ENTRIES) {
      delete cache[keys[0]];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota
  }
}

function cleanQuery(s: string): string {
  return s
    .replace(/\([^)]*(official|audio|video|lyric|remix|feat\.?[^)]*)\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetches time-synced .lrc lyrics from the official public LRCLIB API
 * (https://lrclib.net) — same lyrics engine used by Audion — with local caching.
 */
export async function fetchSyncedLyrics(
  title: string,
  artist: string,
  duration?: number
): Promise<LyricLine[]> {
  let cleanArtist = cleanQuery(artist)
    .replace(/^@/, '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s*vevo$/i, '')
    .trim();
  let cleanTitle = cleanQuery(title);
  const dash = cleanTitle.indexOf(' - ');
  if (dash > 0) {
    const left = cleanTitle.slice(0, dash).trim();
    const right = cleanTitle.slice(dash + 3).trim();
    if (left && right && (left.toLowerCase().includes(cleanArtist.toLowerCase()) || cleanArtist.toLowerCase().includes(left.toLowerCase()))) {
      cleanArtist = left;
      cleanTitle = right;
    }
  }
  if (!cleanTitle || !cleanArtist || cleanArtist.toLowerCase() === 'local file') return [];

  const cacheKey = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
  const cache = loadCache();
  if (cacheKey in cache) return cache[cacheKey];

  const headers = { 'Lrclib-Client': CLIENT_HEADER };

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (duration && duration >= 10 && duration <= 3600) {
      params.set('duration', String(Math.round(duration)));
    }
    let res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, { headers });
    if (res.ok) {
      const data = (await res.json()) as LrcLibResponse;
      if (data.syncedLyrics) {
        const parsed = parseLrc(data.syncedLyrics);
        saveCache(cacheKey, parsed);
        return parsed;
      }
      if (data.instrumental) {
        const inst = [{ time: 0, text: 'Instrumental track' }];
        saveCache(cacheKey, inst);
        return inst;
      }
    }

    // Fallback to fuzzy search when exact duration/title differs slightly
    res = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanArtist} ${cleanTitle}`)}`,
      { headers }
    );
    if (res.ok) {
      const list = (await res.json()) as LrcLibResponse[];
      const hit = (Array.isArray(list) ? list : []).find((item) => item.syncedLyrics);
      if (hit?.syncedLyrics) {
        const parsed = parseLrc(hit.syncedLyrics);
        saveCache(cacheKey, parsed);
        return parsed;
      }
    }
  } catch {
    // Offline or rate-limited
  }

  saveCache(cacheKey, []);
  return [];
}
