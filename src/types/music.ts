export type TrackSource =
  | 'chart'
  | 'audius'
  | 'youtube'
  | 'soundcloud'
  | 'subsonic'
  | 'local'
  | 'stream'
  | 'synth';

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface SynthRecipe {
  bpm: number;
  chords: number[][];
  arp: number[];
  drums: 'none' | 'minimal' | 'lofi' | 'pulse' | 'deep';
  cutoff: number;
  padGain: number;
  keysGain: number;
  bassGain: number;
  arpGain: number;
  reverbMix: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  duration: number; // seconds
  cover: string;
  source: TrackSource;
  /** Direct MP3/OGG/WAV/M4A URL, Audius stream URL, Subsonic stream URL, or blob: URL */
  audioUrl?: string;
  /** Public SoundCloud track/set URL (for 'soundcloud') */
  soundcloudUrl?: string;
  /** Official 11-character YouTube video ID (for 'youtube') */
  youtubeId?: string;
  /** Video IDs explicitly paired with this recording on this device. */
  audioFor?: string[];
  /** Optional external permalink for attribution (e.g. Audius track page) */
  permalink?: string;
  /** Optional synth recipe (for offline fallback demo tracks) */
  synth?: SynthRecipe;
  lyrics?: LyricLine[];
  lyricsSource?: 'builtin' | 'lrclib' | 'none';
  featured?: boolean;
  isPreview?: boolean;
  chartLabel?: string;
  plays?: string;
  addedAt?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  cover: string;
  trackIds: string[];
  builtIn?: boolean;
}

export type AppView = 'home' | 'explore' | 'search' | 'library' | 'liked' | 'playlist' | 'support' | 'settings';
export type RepeatMode = 'off' | 'all' | 'one';
export type RightTab = 'lyrics' | 'queue';
export type EqPresetName = 'Flat' | 'Bass' | 'Studio' | 'Vocal' | 'Custom';

export interface EqPreset {
  name: Exclude<EqPresetName, 'Custom'>;
  gains: [number, number, number, number, number];
}

export interface SoundCloudConfig {
  clientId: string;
  proxyUrl: string;
  accessToken: string;
}

export interface SubsonicConfig {
  url: string;
  username: string;
  password: string;
  enabled: boolean;
}

export interface AudiusConfig {
  enabled: boolean;
  apiKey: string;
}

export interface YouTubeConfig {
  enabled: boolean;
  autoFull: boolean;
  proxyUrl: string;
  apiKey: string;
}

export interface YouTubeSearchResult {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  cover: string;
  permalinkUrl: string;
}

export interface SoundCloudSearchResult {
  id: string;
  title: string;
  artist: string;
  duration: number;
  cover: string;
  permalinkUrl: string;
  genre?: string;
  playbackCount?: number;
}

export interface RemoteVersionManifest {
  version: string;
  pubDate?: string;
  notes?: string;
  catalogUrl?: string;
  downloads?: {
    windows?: string;
    android?: string;
    ios?: string;
  };
}

export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'up-to-date'; version: string }
  | {
      state: 'available';
      version: string;
      notes?: string;
      kind: 'tauri' | 'pwa' | 'download';
      downloadUrl?: string;
    }
  | { state: 'downloading'; version: string; progress: number }
  | { state: 'ready'; version: string; kind: 'tauri' | 'pwa' }
  | { state: 'error'; message: string };

export interface AppSettings {
  liteGlass: boolean;
  autoCheckUpdates: boolean;
  autoLyrics: boolean;
  showDemoTracks: boolean;
  catalogUrl: string;
  bgDim: number;
  audius: AudiusConfig;
  subsonic: SubsonicConfig;
  youtube: YouTubeConfig;
  soundcloud: SoundCloudConfig;
}

export interface RemoteCatalogPayload {
  version?: string;
  tracks?: Track[];
  playlists?: Playlist[];
}
