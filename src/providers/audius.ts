import type { Track } from '../types/music';

const AUDIUS_BASE = 'https://api.audius.co/v1';
const APP_NAME = 'BlackmamerMusic';

interface AudiusRawTrack {
  id: string;
  title?: string;
  duration?: number;
  genre?: string;
  mood?: string;
  play_count?: number;
  permalink?: string;
  is_streamable?: boolean;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  } | null;
  user?: {
    name?: string;
    handle?: string;
    profile_picture?: {
      '480x480'?: string;
    } | null;
  };
}

function formatPlays(n?: number): string | undefined {
  if (!n || n <= 0) return undefined;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function buildHeaders(apiKey?: string): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json' };
  if (apiKey?.trim()) {
    h.Authorization = `Bearer ${apiKey.trim()}`;
  }
  return h;
}

function mapTrack(raw: AudiusRawTrack, idx: number, markFeatured = false): Track {
  const cover =
    raw.artwork?.['480x480'] ||
    raw.artwork?.['1000x1000'] ||
    raw.artwork?.['150x150'] ||
    raw.user?.profile_picture?.['480x480'] ||
    '/covers/cover-vinyl.webp';

  return {
    id: `aud-${raw.id}`,
    title: raw.title?.trim() || 'Untitled Track',
    artist: raw.user?.name?.trim() || raw.user?.handle || 'Audius Artist',
    album: raw.mood || raw.genre || 'Audius',
    genre: raw.genre || 'Electronic',
    duration: Math.max(15, Math.round(raw.duration || 180)),
    cover,
    source: 'audius',
    audioUrl: `${AUDIUS_BASE}/tracks/${encodeURIComponent(raw.id)}/stream?app_name=${APP_NAME}`,
    permalink: raw.permalink ? `https://audius.co${raw.permalink}` : undefined,
    plays: formatPlays(raw.play_count),
    featured: markFeatured && idx === 0,
  };
}

export const AUDIUS_GENRES = [
  'All',
  'Electronic',
  'Hip-Hop/Rap',
  'Lo-Fi',
  'House',
  'Trap',
  'Dubstep',
  'Pop',
  'R&B/Soul',
  'Ambient',
  'Techno',
  'Rock',
] as const;

/**
 * Fetches live trending full-length tracks from Audius's official open API v1.
 * Free, documented, CORS-enabled, no API key required for standard rate limits.
 */
export async function fetchAudiusTrending(options?: {
  genre?: string;
  time?: 'week' | 'month' | 'allTime';
  limit?: number;
  apiKey?: string;
}): Promise<Track[]> {
  const params = new URLSearchParams({
    app_name: APP_NAME,
    limit: String(options?.limit ?? 20),
    time: options?.time ?? 'week',
  });
  if (options?.genre && options.genre !== 'All') {
    params.set('genre', options.genre);
  }
  const res = await fetch(`${AUDIUS_BASE}/tracks/trending?${params.toString()}`, {
    headers: buildHeaders(options?.apiKey),
  });
  if (!res.ok) throw new Error(`Audius API returned ${res.status}`);
  const payload = (await res.json()) as { data?: AudiusRawTrack[] };
  return (payload.data ?? [])
    .filter((t) => t.id && t.is_streamable !== false && (t.duration ?? 0) >= 20)
    .map((t, i) => mapTrack(t, i, !options?.genre || options.genre === 'All'));
}

/**
 * Full-text live search across Audius's official public music catalog.
 */
export async function searchAudiusTracks(
  query: string,
  options?: { limit?: number; apiKey?: string; signal?: AbortSignal }
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const params = new URLSearchParams({
    query: q,
    app_name: APP_NAME,
    limit: String(options?.limit ?? 18),
  });
  const res = await fetch(`${AUDIUS_BASE}/tracks/search?${params.toString()}`, {
    headers: buildHeaders(options?.apiKey),
    signal: options?.signal,
  });
  if (!res.ok) throw new Error(`Audius search failed (${res.status})`);
  const payload = (await res.json()) as { data?: AudiusRawTrack[] };
  return (payload.data ?? [])
    .filter((t) => t.id && t.is_streamable !== false)
    .map((t, i) => mapTrack(t, i, false));
}
