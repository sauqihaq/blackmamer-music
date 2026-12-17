import type { Track } from '../types/music';

/**
 * Official public chart & mainstream search provider combining:
 * - Apple iTunes RSS Top Songs (per-country charts, CORS-enabled)
 * - Apple iTunes Search API (official metadata, 600px artwork, 30s AAC preview)
 * - Deezer Public API via documented JSONP (`output=jsonp&callback=...`,
 *   official global & Indonesia charts + 30s MP3 preview with CORS `*`)
 *
 * Note: Major-label chart entries provide official 30-second previews. Full-length
 * playback works via the user's Local Music Folder, Subsonic/Navidrome server,
 * SoundCloud (official oEmbed/Widget), or Audius full-length tracks.
 */

export type ChartCategory = 'viral-id' | 'viral-intl' | 'pop-id' | 'asia' | 'rnb';

export interface HomeChartsBundle {
  viralId: Track[];
  viralIntl: Track[];
  popId: Track[];
  asia: Track[];
  rnb: Track[];
  fetchedAt: number;
}

const CACHE_KEY = 'blackmamer-charts-cache-v1';
const CACHE_TTL_MS = 1000 * 60 * 25; // 25 minutes

let jsonpSeq = 0;

/**
 * Officially documented Deezer JSONP helper (`output=jsonp&callback=...`).
 * Avoids requiring a proxy server on static Web/PWA hosts.
 */
function fetchJsonp<T>(url: string, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const cbName = `__bmDzCb_${Date.now().toString(36)}_${++jsonpSeq}`;
    const win = window as unknown as Record<string, unknown>;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      delete win[cbName];
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('JSONP timeout'));
    }, timeoutMs);

    win[cbName] = (data: T) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('JSONP script failed'));
    };

    const sep = url.includes('?') ? '&' : '?';
    script.src = `${url}${sep}output=jsonp&callback=${cbName}`;
    script.async = true;
    document.head.appendChild(script);
  });
}

interface ItunesRssEntry {
  id?: { attributes?: { 'im:id'?: string } };
  'im:name'?: { label?: string };
  'im:artist'?: { label?: string };
  'im:collection'?: { 'im:name'?: { label?: string } };
  'im:image'?: Array<{ label?: string }>;
  category?: { attributes?: { label?: string } };
  link?:
    | { attributes?: { href?: string; type?: string } }
    | Array<{ attributes?: { href?: string; type?: string } }>;
}

function upscaleItunesArt(url?: string): string {
  if (!url) return '/covers/cover-vinyl.webp';
  return url.replace(/\d+x\d+bb\.(jpg|png|webp)/i, '600x600bb.$1');
}

function mapItunesRss(entry: ItunesRssEntry, chartLabel: string): Track | null {
  const id = entry.id?.attributes?.['im:id'];
  const title = entry['im:name']?.label?.trim();
  const artist = entry['im:artist']?.label?.trim();
  if (!id || !title || !artist) return null;

  const links = Array.isArray(entry.link) ? entry.link : entry.link ? [entry.link] : [];
  const audioLink = links.find((l) => l.attributes?.type?.startsWith('audio/'))?.attributes?.href;
  const pageLink = links.find((l) => l.attributes?.type === 'text/html')?.attributes?.href;
  const imgs = entry['im:image'] ?? [];
  const cover = upscaleItunesArt(imgs[imgs.length - 1]?.label);

  return {
    id: `it-${id}`,
    title,
    artist,
    album: entry['im:collection']?.['im:name']?.label?.trim() || chartLabel,
    genre: entry.category?.attributes?.label || 'Pop',
    duration: 30,
    cover,
    source: 'chart',
    isPreview: true,
    chartLabel,
    audioUrl: audioLink,
    permalink: pageLink,
  };
}

interface DeezerTrack {
  id: number | string;
  title?: string;
  title_short?: string;
  duration?: number;
  preview?: string;
  link?: string;
  artist?: { name?: string; picture_big?: string };
  album?: { title?: string; cover_xl?: string; cover_big?: string };
}

function mapDeezerTrack(raw: DeezerTrack, chartLabel: string, genre = 'Pop'): Track | null {
  const title = (raw.title || raw.title_short || '').trim();
  const artist = raw.artist?.name?.trim();
  if (!raw.id || !title || !artist) return null;
  return {
    id: `dz-${raw.id}`,
    title,
    artist,
    album: raw.album?.title || chartLabel,
    genre,
    duration: raw.preview ? 30 : Math.max(15, raw.duration || 180),
    cover: raw.album?.cover_xl || raw.album?.cover_big || raw.artist?.picture_big || '/covers/cover-vinyl.webp',
    source: 'chart',
    isPreview: Boolean(raw.preview),
    chartLabel,
    audioUrl: raw.preview || undefined,
    permalink: raw.link,
  };
}

function normalizeKey(title: string, artist: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/feat\.|ft\.|&|,/g, ' ')
      .replace(/[^a-z0-9]/g, '');
  return `${clean(title)}::${clean(artist).slice(0, 12)}`;
}

function dedupeTracks(lists: Track[][], max = 20): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const list of lists) {
    for (const t of list) {
      if (!t.audioUrl) continue;
      const key = normalizeKey(t.title, t.artist);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(t);
      if (out.length >= max) return out;
    }
  }
  return out;
}

async function fetchItunesRss(country: string, limit: number, chartLabel: string, genreId?: number): Promise<Track[]> {
  try {
    const genreSeg = genreId ? `/genre=${genreId}` : '';
    const res = await fetch(`https://itunes.apple.com/${country}/rss/topsongs/limit=${limit}${genreSeg}/json`);
    if (!res.ok) return [];
    const data = (await res.json()) as { feed?: { entry?: ItunesRssEntry | ItunesRssEntry[] } };
    const raw = data.feed?.entry;
    const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return entries
      .map((e) => mapItunesRss(e, chartLabel))
      .filter((t): t is Track => Boolean(t && t.audioUrl));
  } catch {
    return [];
  }
}

async function fetchDeezerGlobal(limit = 25): Promise<Track[]> {
  try {
    const data = await fetchJsonp<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/chart/0/tracks?limit=${limit}`
    );
    return (data.data ?? [])
      .map((t) => mapDeezerTrack(t, 'Viral Internasional', 'Pop'))
      .filter((t): t is Track => Boolean(t && t.audioUrl));
  } catch {
    return [];
  }
}

async function fetchDeezerPlaylist(playlistId: string, limit: number, chartLabel: string): Promise<Track[]> {
  try {
    const data = await fetchJsonp<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/playlist/${playlistId}/tracks?limit=${limit}`
    );
    return (data.data ?? [])
      .map((t) => mapDeezerTrack(t, chartLabel, 'Pop'))
      .filter((t): t is Track => Boolean(t && t.audioUrl));
  } catch {
    return [];
  }
}

interface ItunesSearchItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
}

function mapItunesSearch(item: ItunesSearchItem, chartLabel = 'iTunes'): Track | null {
  if (!item.trackId || !item.trackName || !item.artistName || !item.previewUrl) return null;
  return {
    id: `it-${item.trackId}`,
    title: item.trackName.trim(),
    artist: item.artistName.trim(),
    album: item.collectionName?.trim() || chartLabel,
    genre: item.primaryGenreName || 'Pop',
    duration: 30,
    cover: upscaleItunesArt(item.artworkUrl100),
    source: 'chart',
    isPreview: true,
    chartLabel,
    audioUrl: item.previewUrl,
    permalink: item.trackViewUrl,
  };
}

/**
 * Queries Apple iTunes Search API for recognizable Indonesian Pop / Galau artists
 * so the "Pop & Hits Indonesia" row always contains beloved Indonesian songs.
 */
const INDO_FEATURED_QUERIES = [
  'Bernadya Satu Bulan',
  'Tulus Hati-Hati di Jalan',
  'Juicy Luicy Sialan',
  'Hindia Evaluasi',
  'Sal Priadi Gala Bunga Matahari',
  'Nadin Amizah Bertaut',
  'Mahalini Sial',
  'Denny Caknan Kartonyono',
  'For Revenge Serana',
  'Raim Laode Komang',
  'Tiara Andini Usai',
  'Sheila On 7 Dan',
];

async function fetchIndoPopSpotlight(): Promise<Track[]> {
  const results = await Promise.all(
    INDO_FEATURED_QUERIES.map(async (q) => {
      try {
        const res = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=id&media=music&entity=song&limit=1`
        );
        if (!res.ok) return null;
        const data = (await res.json()) as { results?: ItunesSearchItem[] };
        return data.results?.[0] ? mapItunesSearch(data.results[0], 'Pop Indonesia') : null;
      } catch {
        return null;
      }
    })
  );
  return results.filter((t): t is Track => Boolean(t));
}

function loadCachedCharts(): HomeChartsBundle | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomeChartsBundle;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null;
    if (!parsed.viralId?.length && !parsed.viralIntl?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedCharts(bundle: HomeChartsBundle): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(bundle));
  } catch {
    // ignore quota
  }
}

/**
 * Loads all official Home chart shelves in parallel (cached 25 min for instant reopen).
 */
export async function fetchAllHomeCharts(forceRefresh = false): Promise<HomeChartsBundle> {
  if (!forceRefresh) {
    const cached = loadCachedCharts();
    if (cached) return cached;
  }

  const [itId, dzId, dzGlobal, itUsPop, itIdPop, indoSpot, itSg, itJp, itRnb] = await Promise.all([
    fetchItunesRss('id', 25, 'Viral Indonesia'),
    fetchDeezerPlaylist('1116188761', 20, 'Viral Indonesia'), // Official "Deezer Charts - Top Indonesia"
    fetchDeezerGlobal(25), // Official Deezer Global Chart
    fetchItunesRss('us', 20, 'Viral Internasional', 14), // Pop US fallback/supplement
    fetchItunesRss('id', 15, 'Pop Indonesia', 14),
    fetchIndoPopSpotlight(),
    fetchItunesRss('sg', 14, 'K-Pop & Asia'),
    fetchItunesRss('jp', 10, 'K-Pop & Asia'),
    fetchItunesRss('id', 16, 'R&B & Soul', 15),
  ]);

  // Filter out instrumental-only filler from top-3 Viral Indonesia hero slots when vocal hits exist
  const filterClean = (list: Track[]) =>
    list.filter((t) => !/\(instrumental\)/i.test(t.title) && !/karoke|karaoke/i.test(t.title));

  const viralId = dedupeTracks([filterClean(itId), filterClean(dzId)], 20);
  if (viralId[0]) viralId[0] = { ...viralId[0], featured: true };

  const viralIntl = dedupeTracks([filterClean(dzGlobal), filterClean(itUsPop)], 20);
  const popId = dedupeTracks([indoSpot, filterClean(itIdPop)], 16);
  const asia = dedupeTracks([filterClean(itSg), filterClean(itJp)], 16);
  const rnb = dedupeTracks([filterClean(itRnb)], 15);

  const bundle: HomeChartsBundle = {
    viralId,
    viralIntl,
    popId,
    asia,
    rnb,
    fetchedAt: Date.now(),
  };

  if (viralId.length > 0 || viralIntl.length > 0) {
    saveCachedCharts(bundle);
  }
  return bundle;
}

/**
 * Live mainstream search via Apple iTunes Search API (Indonesia store, CORS `*`)
 * with Deezer JSONP fallback for any query.
 */
export async function searchMainstreamTracks(
  query: string,
  options?: { limit?: number; signal?: AbortSignal }
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const limit = options?.limit ?? 15;
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=id&media=music&entity=song&limit=${limit}`,
      { signal: options?.signal }
    );
    if (res.ok) {
      const data = (await res.json()) as { results?: ItunesSearchItem[] };
      const mapped = (data.results ?? [])
        .map((item) => mapItunesSearch(item, 'Hits'))
        .filter((t): t is Track => Boolean(t));
      if (mapped.length > 0) return mapped;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return [];
  }

  try {
    const dz = await fetchJsonp<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${limit}`
    );
    return (dz.data ?? [])
      .map((t) => mapDeezerTrack(t, 'Hits'))
      .filter((t): t is Track => Boolean(t && t.audioUrl));
  } catch {
    return [];
  }
}
