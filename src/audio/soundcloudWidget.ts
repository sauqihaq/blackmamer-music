import type { SoundCloudConfig, SoundCloudSearchResult, Track } from '../types/music';
import { parseTitleFromSoundCloudUrl, uid } from '../utils/format';

/**
 * Official SoundCloud HTML5 Widget API typings (https://developers.soundcloud.com/docs/api/html5-widget)
 */
interface SCWidgetSound {
  id: number;
  title: string;
  duration: number; // ms
  artwork_url?: string | null;
  permalink_url?: string;
  genre?: string;
  user?: {
    username?: string;
    avatar_url?: string;
  };
}

interface SCWidgetInstance {
  load: (url: string, options?: Record<string, unknown>) => void;
  play: () => void;
  pause: () => void;
  seekTo: (ms: number) => void;
  setVolume: (vol0to100: number) => void;
  getCurrentSound: (cb: (sound: SCWidgetSound | null) => void) => void;
  bind: (event: string, cb: (payload?: { currentPosition?: number; relativePosition?: number }) => void) => void;
  unbind: (event: string) => void;
}

declare global {
  interface Window {
    SC?: {
      Widget: ((iframe: HTMLIFrameElement) => SCWidgetInstance) & {
        Events: {
          READY: string;
          PLAY: string;
          PAUSE: string;
          FINISH: string;
          PLAY_PROGRESS: string;
          ERROR: string;
        };
      };
    };
  }
}

let apiPromise: Promise<void> | null = null;

export function loadSoundCloudWidgetApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.SC?.Widget) return Promise.resolve();
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src*="w.soundcloud.com/player/api.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load SoundCloud Widget API')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://w.soundcloud.com/player/api.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      apiPromise = null;
      reject(new Error('Could not load official SoundCloud Widget script. Check internet connection.'));
    };
    document.head.appendChild(script);
  });

  return apiPromise;
}

export interface SoundCloudOEmbed {
  title: string;
  author_name: string;
  thumbnail_url?: string;
  html?: string;
}

/**
 * Resolve any public SoundCloud track or playlist URL using SoundCloud's
 * official public oEmbed endpoint (no API key required).
 * Falls back gracefully to URL-parsed title; the Widget API enriches exact
 * duration & artwork once playback starts.
 */
export async function resolveSoundCloudUrl(rawUrl: string): Promise<Track> {
  const url = rawUrl.trim();
  let title = '';
  let artist = '';
  let cover = '/covers/cover-vinyl.webp';

  try {
    const oembedUrl = `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(url)}`;
    const res = await fetch(oembedUrl);
    if (res.ok) {
      const data = (await res.json()) as SoundCloudOEmbed;
      if (data.title) {
        // SoundCloud oEmbed often formats "Track Title by Artist"
        const byIdx = data.title.lastIndexOf(' by ');
        if (byIdx > 0 && data.author_name) {
          title = data.title.slice(0, byIdx).trim();
          artist = data.author_name.trim();
        } else {
          title = data.title.trim();
          artist = data.author_name?.trim() || 'SoundCloud';
        }
      }
      if (data.thumbnail_url) {
        cover = data.thumbnail_url.replace('-large', '-t500x500');
      }
    }
  } catch {
    // Some browsers block cross-origin oEmbed; Widget API still enriches metadata on load
  }

  if (!title) {
    const parsed = parseTitleFromSoundCloudUrl(url);
    title = parsed.title;
    artist = artist || parsed.artist;
  }

  return {
    id: uid('sc'),
    title,
    artist,
    album: 'SoundCloud',
    genre: 'SoundCloud',
    duration: 210,
    cover,
    source: 'soundcloud',
    soundcloudUrl: url,
    addedAt: Date.now(),
  };
}

export class SoundCloudNotConfiguredError extends Error {
  constructor() {
    super('SOUNDCLOUD_PROXY_NOT_CONFIGURED');
    this.name = 'SoundCloudNotConfiguredError';
  }
}

const unconfiguredProxies = new Set<string>();

/**
 * Search SoundCloud via the user's configured official SoundCloud Developer API
 * proxy or OAuth Bearer token / Client ID. Never uses scraped/unofficial keys.
 */
export async function searchSoundCloudOfficial(
  query: string,
  config: SoundCloudConfig,
  signal?: AbortSignal
): Promise<SoundCloudSearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  const proxy = config.proxyUrl.trim().replace(/\/$/, '');
  const token = config.accessToken.trim();
  const clientId = config.clientId.trim();

  if (!proxy && !token && !clientId) {
    return [];
  }
  if (proxy && unconfiguredProxies.has(proxy)) {
    throw new SoundCloudNotConfiguredError();
  }

  const endpoint = proxy
    ? `${proxy}/tracks?q=${encodeURIComponent(q)}&limit=12`
    : `https://api.soundcloud.com/tracks?q=${encodeURIComponent(q)}&limit=12${
        !token && clientId ? `&client_id=${encodeURIComponent(clientId)}` : ''
      }`;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) {
    headers.Authorization = `OAuth ${token}`;
  }

  const res = await fetch(endpoint, { headers, signal });
  if (!res.ok) {
    if (proxy) {
      const payload = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
      const msg = payload?.error || '';
      if (res.status === 503 || payload?.code === 'NOT_CONFIGURED' || msg.includes('Missing SOUNDCLOUD_CLIENT_ID')) {
        unconfiguredProxies.add(proxy);
        throw new SoundCloudNotConfiguredError();
      }
    }
    throw new Error(`SoundCloud API returned ${res.status}. Check your credentials in Settings.`);
  }
  const items = (await res.json()) as Array<{
    id: number | string;
    title?: string;
    duration?: number;
    artwork_url?: string | null;
    permalink_url?: string;
    genre?: string;
    playback_count?: number;
    user?: { username?: string; avatar_url?: string };
  }>;

  return (Array.isArray(items) ? items : [])
    .filter((item) => item.permalink_url)
    .map((item) => ({
      id: `sc-${item.id}`,
      title: item.title || 'Untitled Track',
      artist: item.user?.username || 'SoundCloud Artist',
      duration: Math.max(10, Math.round((item.duration || 180000) / 1000)),
      cover:
        (item.artwork_url || item.user?.avatar_url || '/covers/cover-vinyl.webp').replace(
          '-large',
          '-t500x500'
        ),
      permalinkUrl: item.permalink_url!,
      genre: item.genre || 'SoundCloud',
      playbackCount: item.playback_count,
    }));
}

export interface SCBridgeCallbacks {
  onProgress: (seconds: number) => void;
  onStateChange: (playing: boolean) => void;
  onFinish: () => void;
  onMetadata: (meta: { title?: string; artist?: string; duration?: number; cover?: string }) => void;
  onError: (msg: string) => void;
}

/**
 * Manages the hidden official SoundCloud HTML5 Widget iframe so SoundCloud tracks
 * can be controlled seamlessly from Blackmamer Music's unified glass player dock.
 */
export class SoundCloudBridge {
  private iframe: HTMLIFrameElement | null = null;
  private widget: SCWidgetInstance | null = null;
  private currentUrl = '';
  private requestId = 0;
  private wantsPlay = false;
  private ready = false;
  private volume = 0.78;
  private callbacks: SCBridgeCallbacks;

  constructor(callbacks: SCBridgeCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureWidget(initialUrl: string): { widget: SCWidgetInstance; justCreated: boolean } {
    if (this.widget && this.iframe) return { widget: this.widget, justCreated: false };

    const iframe = document.createElement('iframe');
    iframe.title = 'SoundCloud Official Player';
    iframe.allow = 'autoplay; encrypted-media';
    iframe.width = '100%';
    iframe.height = '166';
    iframe.scrolling = 'no';
    iframe.frameBorder = 'no';
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.bottom = '0';
    iframe.style.width = '300px';
    iframe.style.height = '166px';
    iframe.style.opacity = '0.001';
    iframe.style.pointerEvents = 'none';
    const params = new URLSearchParams({
      url: initialUrl,
      auto_play: 'false',
      hide_related: 'true',
      show_comments: 'false',
      show_user: 'false',
      show_reposts: 'false',
      show_teaser: 'false',
      visual: 'false',
    });
    iframe.src = `https://w.soundcloud.com/player/?${params.toString()}`;
    document.body.appendChild(iframe);
    this.iframe = iframe;
    this.currentUrl = initialUrl;

    const SC = window.SC!;
    const widget = SC.Widget(iframe);
    this.widget = widget;

    const syncSoundMeta = () => {
      widget.getCurrentSound((sound) => {
        if (!sound) return;
        this.callbacks.onMetadata({
          title: sound.title,
          artist: sound.user?.username,
          duration: sound.duration ? Math.round(sound.duration / 1000) : undefined,
          cover: (sound.artwork_url || sound.user?.avatar_url)?.replace('-large', '-t500x500'),
        });
      });
    };

    widget.bind(SC.Widget.Events.READY, () => {
      this.ready = true;
      widget.setVolume(Math.round(this.volume * 100));
      syncSoundMeta();
      if (this.wantsPlay && this.currentUrl === initialUrl) widget.play();
    });
    widget.bind(SC.Widget.Events.PLAY, () => {
      if (!this.wantsPlay) { widget.pause(); return; }
      this.callbacks.onStateChange(true);
      syncSoundMeta();
    });
    widget.bind(SC.Widget.Events.PAUSE, () => {
      this.callbacks.onStateChange(false);
    });
    widget.bind(SC.Widget.Events.FINISH, () => {
      this.callbacks.onFinish();
    });
    widget.bind(SC.Widget.Events.PLAY_PROGRESS, (e) => {
      if (typeof e?.currentPosition === 'number') {
        this.callbacks.onProgress(e.currentPosition / 1000);
      }
    });
    widget.bind(SC.Widget.Events.ERROR, () => {
      if (!this.wantsPlay) return;
      this.callbacks.onStateChange(false);
      this.callbacks.onError('SoundCloud track could not be played. It may be private or region-restricted.');
    });

    return { widget, justCreated: true };
  }

  async playUrl(url: string, autoplay = true): Promise<void> {
    const id = ++this.requestId;
    this.wantsPlay = autoplay;
    try {
      await loadSoundCloudWidgetApi();
      if (id !== this.requestId) return;
      const { widget, justCreated } = this.ensureWidget(url);
      if (justCreated) return;
      if (this.currentUrl === url && this.ready) {
        widget.setVolume(Math.round(this.volume * 100));
        if (autoplay) widget.play();
        return;
      }
      this.currentUrl = url;
      widget.load(url, {
        auto_play: false,
        hide_related: true,
        show_comments: false,
        show_user: false,
        show_reposts: false,
        show_teaser: false,
        visual: false,
        callback: () => {
          if (id !== this.requestId) return;
          this.ready = true;
          widget.setVolume(Math.round(this.volume * 100));
          widget.getCurrentSound((sound) => {
            if (!sound) return;
            this.callbacks.onMetadata({
              title: sound.title,
              artist: sound.user?.username,
              duration: sound.duration ? Math.round(sound.duration / 1000) : undefined,
              cover: (sound.artwork_url || sound.user?.avatar_url)?.replace('-large', '-t500x500'),
            });
          });
          if (this.wantsPlay) widget.play();
        },
      });
    } catch (err) {
      if (id !== this.requestId) return;
      this.callbacks.onStateChange(false);
      this.callbacks.onError(err instanceof Error ? err.message : 'SoundCloud unavailable');
    }
  }

  play(): void {
    this.wantsPlay = true;
    this.widget?.play();
  }

  pause(): void {
    this.wantsPlay = false;
    this.widget?.pause();
  }

  seek(seconds: number): void {
    this.widget?.seekTo(Math.max(0, Math.round(seconds * 1000)));
  }

  setVolume(vol0to1: number): void {
    this.volume = Math.max(0, Math.min(1, vol0to1));
    if (this.widget && this.ready) {
      this.widget.setVolume(Math.round(this.volume * 100));
    }
  }

  stop(): void {
    this.wantsPlay = false;
    this.requestId++;
    if (this.widget) {
      try {
        this.widget.pause();
      } catch {
        // ignore
      }
    }
  }

  dispose(): void {
    this.stop();
    this.iframe?.remove();
    this.iframe = null;
    this.widget = null;
    this.currentUrl = '';
    this.ready = false;
  }
}
