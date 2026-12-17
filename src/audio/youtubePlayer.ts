import type { Track, YouTubeConfig, YouTubeSearchResult } from '../types/music';
import { extractYouTubeVideoId } from '../utils/format';

/**
 * Official YouTube IFrame Player API typings
 * (https://developers.google.com/youtube/iframe_api_reference)
 */
interface YTPlayerInstance {
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  cueVideoById(opts: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  setVolume(volume: number): void; // 0..100
  mute(): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getVideoData?(): { title?: string; author?: string; video_id?: string };
  destroy(): void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export class YouTubeNotConfiguredError extends Error {
  constructor() {
    super('YOUTUBE_API_NOT_CONFIGURED');
    this.name = 'YouTubeNotConfiguredError';
  }
}

let apiPromise: Promise<void> | null = null;

export function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<void>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiPromise = null;
        reject(new Error('Gagal memuat YouTube Player resmi. Periksa koneksi internet.'));
      };
      document.head.appendChild(script);
    }
    window.setTimeout(() => {
      if (!window.YT?.Player) {
        apiPromise = null;
        reject(new Error('YouTube Player timeout. Coba lagi.'));
      }
    }, 15_000);
  });

  return apiPromise;
}

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'");
}

function parseIsoDuration(iso: string | undefined): number {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso || '');
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

/**
 * Resolve any public YouTube URL via our proxy's official oEmbed endpoint
 * (or direct YouTube oEmbed fallback). No API key required.
 */
export async function resolveYouTubeUrl(rawUrl: string, proxyUrl = ''): Promise<Track> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    throw new Error('Link YouTube tidak valid. Contoh: https://youtu.be/...');
  }
  const permalink = `https://www.youtube.com/watch?v=${videoId}`;
  const cover = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const proxy = proxyUrl.trim().replace(/\/$/, '');

  try {
    const endpoint = proxy
      ? `${proxy}/youtube?url=${encodeURIComponent(permalink)}`
      : `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(permalink)}`;
    const res = await fetch(endpoint);
    if (res.ok) {
      const data = (await res.json()) as {
        title?: string;
        artist?: string;
        author_name?: string;
        cover?: string;
      };
      return {
        id: `yt-${videoId}`,
        title: (data.title || 'YouTube Track').trim(),
        artist: (data.artist || data.author_name || 'YouTube').trim(),
        album: 'YouTube',
        genre: 'YouTube',
        duration: 0,
        cover: data.cover || cover,
        source: 'youtube',
        youtubeId: videoId,
        permalink,
        addedAt: Date.now(),
      };
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error('Video ini tidak mengizinkan pemutaran embed oleh pemiliknya.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('embed')) {
      throw err;
    }
  }

  return {
    id: `yt-${videoId}`,
    title: `YouTube Video (${videoId})`,
    artist: 'YouTube',
    album: 'YouTube',
    genre: 'YouTube',
    duration: 0,
    cover,
    source: 'youtube',
    youtubeId: videoId,
    permalink,
    addedAt: Date.now(),
  };
}

const unconfiguredProxies = new Set<string>();
const clientSearchCache = new Map<string, YouTubeSearchResult[]>();

/**
 * Search embeddable YouTube videos via the official YouTube Data API v3
 * (server-side Vercel proxy recommended so YOUTUBE_API_KEY stays private).
 */
export async function searchYouTubeOfficial(
  query: string,
  config: YouTubeConfig
): Promise<YouTubeSearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  const proxy = config.proxyUrl.trim().replace(/\/$/, '');
  const apiKey = config.apiKey.trim();

  if (!proxy && !apiKey) {
    throw new YouTubeNotConfiguredError();
  }

  const cacheKey = `${apiKey ? 'k' : proxy}::${q.toLowerCase()}`;
  const cached = clientSearchCache.get(cacheKey);
  if (cached) return cached;

  if (!apiKey && proxy) {
    if (unconfiguredProxies.has(proxy)) {
      throw new YouTubeNotConfiguredError();
    }
    const res = await fetch(`${proxy}/youtube?q=${encodeURIComponent(q)}&limit=8`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as { code?: string; error?: string } | null;
      if (
        res.status === 503 ||
        payload?.code === 'NOT_CONFIGURED' ||
        (payload?.error || '').includes('YOUTUBE_API_KEY')
      ) {
        unconfiguredProxies.add(proxy);
        throw new YouTubeNotConfiguredError();
      }
      throw new Error(payload?.error || `YouTube search gagal (HTTP ${res.status}).`);
    }
    const items = (await res.json()) as YouTubeSearchResult[];
    const list = Array.isArray(items) ? items : [];
    clientSearchCache.set(cacheKey, list);
    return list;
  }

  // Optional direct client-side key (when user enters their own key in Settings)
  const sp = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: '8',
    regionCode: 'ID',
    q,
    key: apiKey,
  });
  const searchRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${sp.toString()}`);
  if (!searchRes.ok) {
    if (searchRes.status === 403) {
      throw new Error('YouTube API Key ditolak atau kuota harian (10.000 unit) habis.');
    }
    throw new Error(`YouTube API error (HTTP ${searchRes.status}).`);
  }
  const data = (await searchRes.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
      };
    }>;
  };
  const raw = Array.isArray(data.items) ? data.items : [];
  const ids = raw
    .map((x) => x.id?.videoId)
    .filter((id): id is string => Boolean(id && /^[a-zA-Z0-9_-]{11}$/.test(id)));

  const durMap = new Map<string, number>();
  if (ids.length > 0) {
    const dp = new URLSearchParams({ part: 'contentDetails', id: ids.join(','), key: apiKey });
    const dr = await fetch(`https://www.googleapis.com/youtube/v3/videos?${dp.toString()}`).catch(() => null);
    if (dr?.ok) {
      const dd = (await dr.json().catch(() => null)) as {
        items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
      } | null;
      for (const d of dd?.items ?? []) {
        if (d.id) durMap.set(d.id, parseIsoDuration(d.contentDetails?.duration));
      }
    }
  }

  const list: YouTubeSearchResult[] = raw
    .map((item) => {
      const videoId = item.id?.videoId;
      if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
      return {
        id: `yt-${videoId}`,
        videoId,
        title: decodeHtml(item.snippet?.title || 'YouTube Track').trim(),
        artist: decodeHtml(item.snippet?.channelTitle || 'YouTube').trim(),
        duration: durMap.get(videoId) || 0,
        cover:
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        permalinkUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    })
    .filter((x): x is YouTubeSearchResult => Boolean(x));

  clientSearchCache.set(cacheKey, list);
  return list;
}

export interface YouTubeBridgeCallbacks {
  onProgress: (currentSec: number) => void;
  onStateChange: (playing: boolean) => void;
  onFinish: () => void;
  onMetadata: (meta: { title?: string; artist?: string; duration?: number }) => void;
  onError: (message: string) => void;
}

/**
 * Manages the visible official YouTube IFrame Player mounted inside YouTubeStage
 * (>= 200x200 px, native controls, never hidden while playing).
 */
export class YouTubeBridge {
  private container: HTMLElement | null = null;
  private player: YTPlayerInstance | null = null;
  private ready = false;
  private initSeq = 0;
  private pollTimer: number | null = null;
  private volume = 0.78;
  private lastVideoId: string | null = null;
  private lastTime = 0;
  private pendingLoad: { videoId: string; autoplay: boolean; startAt: number } | null = null;
  private callbacks: YouTubeBridgeCallbacks;

  constructor(callbacks: YouTubeBridgeCallbacks) {
    this.callbacks = callbacks;
  }

  setContainer(el: HTMLElement | null): void {
    if (el === this.container) return;
    if (this.player) {
      this.destroyPlayer();
    }
    this.container = el;
    if (el && this.pendingLoad) {
      const job = this.pendingLoad;
      this.pendingLoad = null;
      void this.playVideo(job.videoId, job.autoplay, job.startAt);
    }
  }

  private startPolling(): void {
    this.stopPolling();
    this.pollTimer = window.setInterval(() => {
      if (!this.player || !this.ready) return;
      try {
        const t = this.player.getCurrentTime();
        const d = this.player.getDuration();
        if (Number.isFinite(t)) {
          this.lastTime = t;
          this.callbacks.onProgress(t);
        }
        if (Number.isFinite(d) && d > 0) {
          this.callbacks.onMetadata({ duration: Math.round(d) });
        }
      } catch {
        // Ignore transient iframe state
      }
    }, 250);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private destroyPlayer(): void {
    this.stopPolling();
    this.initSeq += 1;
    this.ready = false;
    try {
      this.player?.destroy();
    } catch {
      // Ignore
    }
    this.player = null;
    if (this.container) {
      this.container.innerHTML = '';
    }
  }

  private syncMetadata(): void {
    if (!this.player || !this.ready) return;
    try {
      const data = this.player.getVideoData?.();
      const dur = this.player.getDuration();
      const meta: { title?: string; artist?: string; duration?: number } = {};
      if (data?.title) meta.title = data.title;
      if (data?.author) meta.artist = data.author;
      if (Number.isFinite(dur) && dur > 0) meta.duration = Math.round(dur);
      if (Object.keys(meta).length > 0) {
        this.callbacks.onMetadata(meta);
      }
    } catch {
      // Ignore
    }
  }

  async playVideo(videoId: string, autoplay = true, startAt = 0): Promise<void> {
    this.lastVideoId = videoId;
    this.lastTime = Math.max(0, startAt);

    if (!this.container) {
      this.pendingLoad = { videoId, autoplay, startAt: this.lastTime };
      return;
    }

    if (this.player) {
      if (this.ready) {
        try {
          if (autoplay) {
            this.player.loadVideoById({ videoId, startSeconds: this.lastTime });
          } else {
            this.player.cueVideoById({ videoId, startSeconds: this.lastTime });
          }
          this.applyVolume();
          return;
        } catch {
          this.destroyPlayer();
        }
      } else {
        this.destroyPlayer();
      }
    }

    const seq = ++this.initSeq;
    try {
      await loadYouTubeIframeApi();
    } catch (err) {
      this.callbacks.onStateChange(false);
      this.callbacks.onError(err instanceof Error ? err.message : 'YouTube Player gagal dimuat.');
      return;
    }

    if (seq !== this.initSeq || !this.container || !window.YT?.Player) return;

    this.container.innerHTML = '';
    const mount = document.createElement('div');
    mount.style.width = '100%';
    mount.style.height = '100%';
    this.container.appendChild(mount);

    const playerVars: Record<string, string | number> = {
      autoplay: autoplay ? 1 : 0,
      controls: 1,
      modestbranding: 1,
      rel: 0,
      playsinline: 1,
      fs: 1,
      enablejsapi: 1,
      start: Math.floor(this.lastTime),
    };
    if (/^https?:$/i.test(window.location.protocol)) {
      playerVars.origin = window.location.origin;
    }

    this.player = new window.YT.Player(mount, {
      width: '100%',
      height: '100%',
      videoId,
      host: 'https://www.youtube.com',
      playerVars,
      events: {
        onReady: () => {
          if (seq !== this.initSeq) return;
          this.ready = true;
          this.applyVolume();
          this.syncMetadata();
          if (this.pendingLoad) {
            const next = this.pendingLoad;
            this.pendingLoad = null;
            if (next.autoplay) {
              this.player?.loadVideoById({ videoId: next.videoId, startSeconds: next.startAt });
            } else {
              this.player?.cueVideoById({ videoId: next.videoId, startSeconds: next.startAt });
            }
          } else if (autoplay) {
            this.player?.playVideo();
          }
        },
        onStateChange: (ev) => {
          if (seq !== this.initSeq) return;
          const st = window.YT?.PlayerState;
          if (!st) return;
          if (ev.data === st.PLAYING) {
            this.syncMetadata();
            this.startPolling();
            this.callbacks.onStateChange(true);
          } else if (ev.data === st.PAUSED) {
            this.stopPolling();
            this.callbacks.onStateChange(false);
          } else if (ev.data === st.ENDED) {
            this.stopPolling();
            this.callbacks.onStateChange(false);
            this.callbacks.onFinish();
          } else if (ev.data === st.CUED) {
            this.syncMetadata();
          }
        },
        onError: (ev) => {
          if (seq !== this.initSeq) return;
          this.stopPolling();
          this.callbacks.onStateChange(false);
          const msg =
            ev.data === 101 || ev.data === 150
              ? 'Video ini tidak mengizinkan pemutaran embed oleh pemiliknya. Klik ikon buka di YouTube.'
              : ev.data === 100
              ? 'Video YouTube tidak ditemukan atau bersifat privat.'
              : 'Video YouTube gagal diputar.';
          this.callbacks.onError(msg);
        },
      },
    });
  }

  play(): void {
    if (this.player && this.ready) {
      try {
        this.player.playVideo();
        return;
      } catch {
        // Fall through to queued load
      }
    }
    if (this.lastVideoId) {
      this.pendingLoad = { videoId: this.lastVideoId, autoplay: true, startAt: this.lastTime };
      if (this.container) {
        const job = this.pendingLoad;
        this.pendingLoad = null;
        void this.playVideo(job.videoId, job.autoplay, job.startAt);
      }
    }
  }

  pause(): void {
    this.stopPolling();
    if (this.pendingLoad) {
      this.pendingLoad.autoplay = false;
    }
    try {
      this.player?.pauseVideo();
    } catch {
      // Ignore
    }
  }

  stop(): void {
    this.pendingLoad = null;
    this.lastVideoId = null;
    this.lastTime = 0;
    this.stopPolling();
    try {
      this.player?.stopVideo();
    } catch {
      // Ignore
    }
  }

  seek(seconds: number): void {
    this.lastTime = Math.max(0, seconds);
    if (this.player && this.ready) {
      try {
        this.player.seekTo(this.lastTime, true);
      } catch {
        // Ignore
      }
    } else if (this.pendingLoad) {
      this.pendingLoad.startAt = this.lastTime;
    }
  }

  setVolume(vol01: number): void {
    this.volume = Math.max(0, Math.min(1, vol01));
    this.applyVolume();
  }

  private applyVolume(): void {
    if (!this.player || !this.ready) return;
    try {
      const pct = Math.round(this.volume * 100);
      if (pct === 0) {
        this.player.mute();
      } else {
        this.player.unMute();
        this.player.setVolume(pct);
      }
    } catch {
      // Ignore
    }
  }

  dispose(): void {
    this.pendingLoad = null;
    this.destroyPlayer();
    this.container = null;
  }
}
