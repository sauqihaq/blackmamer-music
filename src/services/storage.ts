import type { AppSettings, EqPresetName, Playlist, Track } from '../types/music';

const KEY = 'blackmamer-music-state-v1';

export interface PersistedState {
  likedIds: string[];
  recentIds: string[];
  playlists: Playlist[];
  customTracks: Track[]; // SoundCloud & remote custom tracks (excludes ephemeral blob: URLs)
  volume: number;
  crossfade: number;
  eqEnabled: boolean;
  eqPreset: EqPresetName;
  eqGains: [number, number, number, number, number];
  lastTrackId: string | null;
  settings: AppSettings;
}

export const DEFAULT_SETTINGS: AppSettings = {
  liteGlass: false,
  autoCheckUpdates: true,
  autoLyrics: true,
  showDemoTracks: false,
  catalogUrl: (import.meta.env.VITE_CATALOG_URL as string | undefined) || '/catalog.json',
  bgDim: 0.14,
  audius: {
    enabled: true,
    apiKey: '',
  },
  subsonic: {
    url: '',
    username: '',
    password: '',
    enabled: false,
  },
  youtube: {
    enabled: true,
    autoFull: true,
    proxyUrl:
      (import.meta.env.VITE_YOUTUBE_PROXY_URL as string | undefined) ||
      (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol) && !window.location.hostname.includes('tauri')
        ? '/api'
        : ''),
    apiKey: '',
  },
  soundcloud: {
    clientId: (import.meta.env.VITE_SOUNDCLOUD_CLIENT_ID as string | undefined) || '',
    proxyUrl: (import.meta.env.VITE_SOUNDCLOUD_PROXY_URL as string | undefined) || '',
    accessToken: '',
  },
};

export function loadPersistedState(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

let saveTimer: number | null = null;

export function savePersistedState(state: PersistedState): void {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      const safeCustom = state.customTracks.filter((t) => !t.audioUrl?.startsWith('blob:'));
      localStorage.setItem(KEY, JSON.stringify({ ...state, customTracks: safeCustom }));
    } catch {
      // Storage full or disabled
    }
  }, 250);
}
