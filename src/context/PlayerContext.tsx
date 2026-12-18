import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getActiveLyricIndex } from '../utils/format';
import { syncEmbeddedEq } from '../audio/embeddedEq';
import { matchAudio } from '../audio/audioMatch';
import { isMobilePlayback } from '../audio/mobilePlayback';
import { findFullAudio } from '../services/findFullAudio';
import { AudioEngine, type PlaybackTimeSnapshot } from '../audio/AudioEngine';
import { shareSoundCloudTrack } from '../services/community';
import { resolveSoundCloudUrl } from '../audio/soundcloudWidget';
import {
  YouTubeNotConfiguredError,
  findBestYouTubeMatch,
  getCachedYouTubeMatch,
  isYouTubeProxyKnownUnconfigured,
  resolveYouTubeUrl,
  youtubeMatchKey,
} from '../audio/youtubePlayer';
import { DEFAULT_PLAYLISTS, DEFAULT_TRACKS, EQ_PRESETS } from '../data/defaultCatalog';
import { fetchAudiusTrending } from '../providers/audius';
import { fetchAllHomeCharts, searchMainstreamTracks, type HomeChartsBundle } from '../providers/charts';
import { parseAudioTags } from '../providers/id3';
import { fetchSubsonicSongs, isSubsonicConfigured } from '../providers/subsonic';
import { fetchRemoteCatalog } from '../services/catalogLoader';
import { fetchSyncedLyrics } from '../services/lrclib';
import { isTauri, listenDeepLinks, listenDesktopEvents, scanNativeMusicFolder } from '../services/platform';
import { parseIncomingShare, parseIncomingShareUrl, type IncomingSharePayload } from '../services/share';
import { DEFAULT_SETTINGS, loadPersistedState, savePersistedState } from '../services/storage';
import { checkForUpdates, checkForUpdatesIfStale } from '../services/updater';
import type {
  AppSettings,
  AppView,
  EqPresetName,
  Playlist,
  RepeatMode,
  RightTab,
  SoundCloudSearchResult,
  Track,
  YouTubeSearchResult,
} from '../types/music';
import { uid } from '../utils/format';

interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'error';
}

interface PlayerContextValue {
  // Navigation & shell UI
  view: AppView;
  setView: (v: AppView) => void;
  activePlaylistId: string | null;
  openPlaylist: (id: string) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  rightOpen: boolean;
  setRightOpen: (v: boolean) => void;
  rightTab: RightTab;
  setRightTab: (t: RightTab) => void;
  immersive: boolean;
  setImmersive: (v: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  eqOpen: boolean;
  setEqOpen: (v: boolean) => void;
  scModalOpen: boolean;
  setScModalOpen: (v: boolean) => void;
  scSearchHint: string;
  openSoundCloudForTrack: (track: Track) => void;
  createPlOpen: boolean;
  setCreatePlOpen: (v: boolean) => void;
  shareTrack: Track | null;
  setShareTrack: (t: Track | null) => void;

  // Library & catalog
  tracks: Track[];
  remoteTracks: Track[];
  charts: HomeChartsBundle;
  loadingCharts: boolean;
  refreshCharts: (force?: boolean) => Promise<void>;
  audiusTracks: Track[];
  loadingAudius: boolean;
  playlists: Playlist[];
  likedIds: string[];
  recentIds: string[];
  toggleLike: (trackId: string) => void;
  isLiked: (trackId: string) => boolean;
  createPlaylist: (name: string, description?: string) => Playlist;
  deletePlaylist: (id: string) => void;
  addTrackToPlaylist: (playlistId: string, trackId: string) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  importLocalFiles: (files: FileList | File[], pairId?: string) => void;
  scanMusicFolder: (customDir?: string) => Promise<number>;
  addSoundCloudUrl: (url: string, playNow?: boolean, pairId?: string) => Promise<Track>;
  addSoundCloudResult: (item: SoundCloudSearchResult, playNow?: boolean) => Track;
  addYouTubeUrl: (url: string, playNow?: boolean) => Promise<Track>;
  addYouTubeResult: (item: YouTubeSearchResult, playNow?: boolean) => Track;
  attachYouTubeContainer: (el: HTMLElement | null) => void;
  refreshRemoteCatalog: () => Promise<number>;
  refreshAudius: () => Promise<number>;
  refreshSubsonic: () => Promise<number>;

  // Playback state & controls
  currentTrack: Track | null;
  isPlaying: boolean;
  queue: string[];
  shuffle: boolean;
  repeat: RepeatMode;
  playTrack: (trackOrId: Track | string, queueIds?: string[]) => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seek: (seconds: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (trackId: string) => void;
  removeFromQueue: (trackId: string) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  getAnalyser: () => AnalyserNode | null;
  isSoundCloudActive: () => boolean;
  subscribeTime: (fn: (snap: PlaybackTimeSnapshot) => void) => () => void;
  getTime: () => PlaybackTimeSnapshot;

  // Settings & toasts
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'info' | 'error') => void;
}

interface VolumeState {
  volume: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
}

const VolumeContext = createContext<VolumeState | null>(null);

export function useVolume() {
  const value = useContext(VolumeContext);
  if (!value) throw new Error('Volume needs PlayerProvider');
  return value;
}

interface EqualizerState {
  crossfade: number;
  setCrossfade: (sec: number) => void;
  eqAvailable: boolean;
  eqEnabled: boolean;
  eqPreset: EqPresetName;
  eqGains: [number, number, number, number, number];
  setEqEnabled: (v: boolean) => void;
  selectEqPreset: (name: Exclude<EqPresetName, 'Custom'>) => void;
  setEqBand: (index: number, db: number) => void;
}

const EqualizerContext = createContext<EqualizerState | null>(null);

export function useEqualizer() {
  const eq = useContext(EqualizerContext);
  if (!eq) throw new Error('Equalizer needs PlayerProvider');
  return eq;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const persisted = useMemo(() => loadPersistedState(), []);

  const [view, setView] = useState<AppView>('home');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightOpen, setRightOpen] = useState(true);
  const [rightTab, setRightTab] = useState<RightTab>('lyrics');
  const [immersive, setImmersive] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [scModalOpen, setScModalOpen] = useState(false);
  const [scSearchHint, setScSearchHint] = useState('');
  const [createPlOpen, setCreatePlOpen] = useState(false);
  const [shareTrack, setShareTrack] = useState<Track | null>(null);
  const hasIncomingShareRef = useRef(false);

  const [charts, setCharts] = useState<HomeChartsBundle>({
    viralId: [],
    viralIntl: [],
    popId: [],
    asia: [],
    rnb: [],
    fetchedAt: 0,
  });
  const [loadingCharts, setLoadingCharts] = useState(false);

  const [customTracks, setCustomTracks] = useState<Track[]>(persisted.customTracks ?? []);
  const [remoteTracks, setRemoteTracks] = useState<Track[]>([]);
  const [audiusTracks, setAudiusTracks] = useState<Track[]>([]);
  const [subsonicTracks, setSubsonicTracks] = useState<Track[]>([]);
  const [sessionTracks, setSessionTracks] = useState<Track[]>([]);
  const [loadingAudius, setLoadingAudius] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>(
    persisted.playlists && persisted.playlists.length > 0 ? persisted.playlists : DEFAULT_PLAYLISTS
  );
  const [likedIds, setLikedIds] = useState<string[]>(persisted.likedIds ?? []);
  const [recentIds, setRecentIds] = useState<string[]>(persisted.recentIds ?? []);

  const [settings, setSettings] = useState<AppSettings>({
    ...DEFAULT_SETTINGS,
    ...persisted.settings,
    audius: {
      ...DEFAULT_SETTINGS.audius,
      ...persisted.settings?.audius,
    },
    subsonic: {
      ...DEFAULT_SETTINGS.subsonic,
      ...persisted.settings?.subsonic,
    },
    youtube: {
      ...DEFAULT_SETTINGS.youtube,
      ...persisted.settings?.youtube,
      proxyUrl: isTauri()
        ? persisted.settings?.youtube?.proxyUrl || DEFAULT_SETTINGS.youtube.proxyUrl
        : persisted.settings?.youtube?.proxyUrl ?? DEFAULT_SETTINGS.youtube.proxyUrl,
    },
    soundcloud: {
      ...DEFAULT_SETTINGS.soundcloud,
      ...persisted.settings?.soundcloud,
      // One-time cleanup if an earlier visit saved the default unconfigured Vercel SoundCloud proxy
      proxyUrl:
        !persisted.settings?.youtube &&
        persisted.settings?.soundcloud?.proxyUrl === 'https://blackmamer-music.vercel.app/api'
          ? ''
          : persisted.settings?.soundcloud?.proxyUrl ?? DEFAULT_SETTINGS.soundcloud.proxyUrl,
    },
  });

  // If charts arrive after playback starts, keep the current song and queue.
  const playbackChosen = useRef(Boolean(settings.showDemoTracks && persisted.lastTrackId?.startsWith('bm-')));
  const [keepDemoQueue, setKeepDemoQueue] = useState(false);
  const tracks = useMemo(() => {
    const map = new Map<string, Track>();
    const chartList = [
      ...charts.viralId,
      ...charts.viralIntl,
      ...charts.popId,
      ...charts.asia,
      ...charts.rnb,
    ];
    const hasReal =
      chartList.length > 0 ||
      customTracks.length > 0 ||
      remoteTracks.length > 0 ||
      subsonicTracks.length > 0 ||
      audiusTracks.length > 0 ||
      sessionTracks.length > 0;
    for (const t of customTracks) map.set(t.id, t);
    for (const t of subsonicTracks) map.set(t.id, t);
    for (const t of remoteTracks) map.set(t.id, t);
    for (const t of chartList) if (!map.has(t.id)) map.set(t.id, t);
    for (const t of sessionTracks) if (!map.has(t.id)) map.set(t.id, t);
    for (const t of audiusTracks) if (!map.has(t.id)) map.set(t.id, t);
    if (settings.showDemoTracks || keepDemoQueue || !hasReal) {
      for (const t of DEFAULT_TRACKS) {
        if (!map.has(t.id)) map.set(t.id, t);
      }
    }
    return Array.from(map.values());
  }, [charts, customTracks, remoteTracks, subsonicTracks, audiusTracks, sessionTracks, settings.showDemoTracks, keepDemoQueue]);

  const [currentTrackId, setCurrentTrackId] = useState<string | null>(
    persisted.lastTrackId ?? DEFAULT_TRACKS[0].id
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [queue, setQueue] = useState<string[]>(() => DEFAULT_TRACKS.map((t) => t.id));
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [volume, setVolumeState] = useState(persisted.volume ?? 0.78);
  const [muted, setMuted] = useState(false);
  const [eqAvailable, setEqAvailable] = useState(false);
  const [eqEnabled, setEqEnabledState] = useState(persisted.eqEnabled ?? true);
  const [eqPreset, setEqPreset] = useState<EqPresetName>(persisted.eqPreset ?? 'Studio');
  const [eqGains, setEqGains] = useState<[number, number, number, number, number]>(
    persisted.eqGains ?? [1.5, 3.8, -1.8, 2.8, 4.2]
  );
  const [crossfade, setCrossfadeState] = useState(persisted.crossfade ?? 4);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    const id = uid('t');
    setToast({ id, text, tone });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0] ?? null,
    [tracks, currentTrackId]
  );

  // Refs for stable AudioEngine callbacks
  const stateRef = useRef({ tracks, queue, currentTrack, shuffle, repeat, settings, likedIds });
  stateRef.current = { tracks, queue, currentTrack, shuffle, repeat, settings, likedIds };
  const resolveSeqRef = useRef(0);
  const lookup = useRef<AbortController | null>(null);
  const playSharedRef = useRef<(song: Track) => void>(() => {});
  useEffect(() => () => { resolveSeqRef.current++; lookup.current?.abort(); }, []);
  const ytWarnedRef = useRef(false);
  const ytQuotaExhaustedRef = useRef(false);

  const engineRef = useRef<AudioEngine | null>(null);
  const nextRef = useRef<() => void>(() => {});
  const prevRef = useRef<() => void>(() => {});

  if (!engineRef.current) {
    engineRef.current = new AudioEngine({
      onEqAvailable: setEqAvailable,
      onEnded: () => {
        const { repeat: rep } = stateRef.current;
        if (rep === 'one') {
          void engineRef.current?.seek(0);
          void engineRef.current?.play();
        } else {
          nextRef.current();
        }
      },
      onPlayStateChange: (playing) => setIsPlaying(playing),
      onTrackMetaUpdate: (trackId, meta) => {
        const patch = (list: Track[]) => {
          const index = list.findIndex(t => t.id === trackId);
          if (index < 0) return list;
          const track = list[index];
          const changes = Object.entries(meta).filter(([key, value]) =>
            value !== undefined && value !== track[key as keyof Track]);
          if (!changes.length) return list;
          const next = list.slice();
          next[index] = { ...track, ...Object.fromEntries(changes) };
          return next;
        };
        setCustomTracks(patch);
        setAudiusTracks(patch);
        setSubsonicTracks(patch);
        setSessionTracks(patch);
      },
      onError: (msg) => showToast(msg, 'error'),
      onNext: () => nextRef.current(),
      onPrev: () => prevRef.current(),
    });
  }

  // Keep StrictMode's setup/cleanup replay from disposing the live audio graph.
  const disposal = useRef<number>();
  // Apply initial audio engine settings & prime initial track (paused)
  useEffect(() => {
    clearTimeout(disposal.current);
    const engine = engineRef.current!;
    engine.setVolume(volume, muted);
    engine.setEqualizer(eqEnabled, eqGains);
    engine.setCrossfade(crossfade);
    if (currentTrack) {
      void engine.loadTrack(currentTrack, false, 0, false);
    }
    return () => {
      disposal.current = window.setTimeout(() => engine.dispose(), 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist user data
  useEffect(() => {
    savePersistedState({
      likedIds,
      recentIds,
      playlists,
      customTracks,
      volume,
      crossfade,
      eqEnabled,
      eqPreset,
      eqGains,
      lastTrackId: currentTrackId,
      settings,
    });
  }, [likedIds, recentIds, playlists, customTracks, volume, crossfade, eqEnabled, eqPreset, eqGains, currentTrackId, settings]);

  // Load remote catalog, Audius live trending, Subsonic server, & silent updater on startup
  const refreshRemoteCatalog = useCallback(async () => {
    const payload = await fetchRemoteCatalog(settings.catalogUrl);
    if (!payload) return 0;
    const incoming = Array.isArray(payload.tracks) ? payload.tracks.filter((t) => t?.id && t?.title) : [];
    if (incoming.length > 0) {
      setRemoteTracks(incoming);
    }
    return incoming.length;
  }, [settings.catalogUrl]);

  const refreshCharts = useCallback(async (force = false) => {
    setLoadingCharts(true);
    try {
      const bundle = await fetchAllHomeCharts(force);
      setCharts(bundle);
      const hero = bundle.viralId[0] ?? bundle.viralIntl[0];
      if (hero && !hasIncomingShareRef.current && !playbackChosen.current) {
        const shouldPromote = (id: string | null) => !id || id.startsWith('bm-') || id.startsWith('aud-');
        setCurrentTrackId((prev) => (shouldPromote(prev) ? hero.id : prev));
        setQueue((prev) =>
          prev.length === 0 || prev[0].startsWith('bm-') || prev[0].startsWith('aud-')
            ? bundle.viralId.map((t) => t.id)
            : prev
        );
        const cur = stateRef.current.currentTrack;
        if (!cur || cur.source === 'synth' || cur.source === 'audius') {
          void engineRef.current?.loadTrack(hero, false, 0, false);
        }
      }
    } finally {
      setLoadingCharts(false);
    }
  }, []);

  const refreshAudius = useCallback(async () => {
    if (!settings.audius.enabled) {
      setAudiusTracks([]);
      return 0;
    }
    setLoadingAudius(true);
    try {
      const list = await fetchAudiusTrending({ limit: 20, apiKey: settings.audius.apiKey });
      setAudiusTracks(list);
      return list.length;
    } catch {
      return 0;
    } finally {
      setLoadingAudius(false);
    }
  }, [settings.audius.enabled, settings.audius.apiKey]);

  const refreshSubsonic = useCallback(async () => {
    if (!isSubsonicConfigured(settings.subsonic)) {
      setSubsonicTracks([]);
      return 0;
    }
    try {
      const list = await fetchSubsonicSongs(settings.subsonic, 60);
      setSubsonicTracks(list);
      if (list.length > 0) {
        setCurrentTrackId((prev) => (!prev || prev.startsWith('bm-') ? list[0].id : prev));
      }
      return list.length;
    } catch {
      return 0;
    }
  }, [settings.subsonic]);

  useEffect(() => {
    void refreshCharts(false);
    void refreshRemoteCatalog();
    void refreshSubsonic();
    if (settings.autoCheckUpdates) {
      const t = window.setTimeout(() => void checkForUpdates(true), 2500);
      const onVisible = () => {
        if (document.visibilityState === 'visible') checkForUpdatesIfStale();
      };
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        window.clearTimeout(t);
        document.removeEventListener('visibilitychange', onVisible);
      };
    }
  }, [refreshCharts, refreshRemoteCatalog, refreshSubsonic, settings.autoCheckUpdates]);

  // Open shared track deep-links from browser (/s?... -> /?share=1&...) or Tauri (blackmamer://open?...)
  const openSharedPayload = useCallback(
    async (payload: IncomingSharePayload, autoplay: boolean) => {
      hasIncomingShareRef.current = true;
      const request = ++resolveSeqRef.current;
      lookup.current?.abort();
      const stageTrack = (track: Track) => {
        if (request !== resolveSeqRef.current) return;
        if (autoplay && track.source === 'youtube' && isMobilePlayback()) {
          playSharedRef.current(track);
          return;
        }
        setSessionTracks((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 120));
        setCurrentTrackId(track.id);
        setQueue((prev) => [track.id, ...prev.filter((id) => id !== track.id)]);
        void engineRef.current?.loadTrack(track, autoplay, 0, false);
        showToast(autoplay ? `Memutar: ${track.title}` : `Lagu dibagikan: ${track.title} — tekan Play`);
      };

      try {
        if (payload.kind === 'youtube' && payload.y) {
          const track = await resolveYouTubeUrl(
            `https://www.youtube.com/watch?v=${payload.y}`,
            stateRef.current.settings.youtube.proxyUrl
          );
          if (payload.title && track.title.startsWith('YouTube')) track.title = payload.title;
          if (payload.artist && track.artist === 'YouTube') track.artist = payload.artist;
          stageTrack(track);
        } else if (payload.kind === 'soundcloud' && payload.sc) {
          const track = await resolveSoundCloudUrl(`https://soundcloud.com/${payload.sc}`);
          stageTrack(track);
        } else if (payload.kind === 'audius' && payload.au) {
          const res = await fetch(
            `https://api.audius.co/v1/tracks/${encodeURIComponent(payload.au)}?app_name=BlackmamerMusic`,
            { headers: { Accept: 'application/json' } }
          );
          if (!res.ok) return;
          const json = (await res.json()) as {
            data?: {
              id?: string;
              title?: string;
              duration?: number;
              genre?: string;
              mood?: string;
              permalink?: string;
              artwork?: { '480x480'?: string; '1000x1000'?: string };
              user?: { name?: string; handle?: string };
            };
          };
          const d = json.data;
          if (!d?.id) return;
          stageTrack({
            id: `aud-${d.id}`,
            title: d.title?.trim() || 'Untitled Track',
            artist: d.user?.name?.trim() || d.user?.handle || 'Audius',
            album: d.mood || d.genre || 'Audius',
            genre: d.genre || 'Electronic',
            duration: Math.max(15, Math.round(d.duration || 180)),
            cover: d.artwork?.['480x480'] || d.artwork?.['1000x1000'] || '/covers/cover-vinyl.webp',
            source: 'audius',
            audioUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(d.id)}/stream?app_name=BlackmamerMusic`,
            permalink: d.permalink ? `https://audius.co${d.permalink}` : undefined,
          });
        } else if (payload.kind === 'search' && payload.title) {
          if (payload.id) {
            const builtIn = DEFAULT_TRACKS.find((t) => t.id === payload.id);
            if (builtIn) {
              stageTrack(builtIn);
              return;
            }
          }
          const hits = await searchMainstreamTracks(
            `${payload.title} ${payload.artist || ''}`.trim(),
            { limit: 3 }
          );
          if (hits[0]) {
            stageTrack(hits[0]);
          } else {
            showToast(`Lagu dibagikan: ${payload.title} tidak ditemukan.`, 'error');
          }
        }
      } catch {
        showToast('Gagal memuat lagu dari link bagikan.', 'error');
      }
    },
    [showToast]
  );

  const shareHandledRef = useRef(false);
  useEffect(() => {
    if (shareHandledRef.current || typeof window === 'undefined') return;
    const payload = parseIncomingShare(window.location.search);
    if (!payload) return;
    shareHandledRef.current = true;
    try {
      window.history.replaceState({}, '', '/');
    } catch {
      // Ignore restricted history contexts
    }
    void openSharedPayload(payload, false);
  }, [openSharedPayload]);

  // Native Tauri v2 deep-link listener (.exe / .apk / .ipa)
  useEffect(() => {
    let cleanup = () => {};
    void listenDeepLinks((rawUrl) => {
      const payload = parseIncomingShareUrl(rawUrl);
      if (payload) {
        void openSharedPayload(payload, true);
      }
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, [openSharedPayload]);

  // Audion-style automatic LRCLIB synced lyrics lookup whenever a real track loads
  const lyricsFetchedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!settings.autoLyrics || !currentTrack) return;
    if (currentTrack.source === 'synth') return;
    if (currentTrack.lyrics && currentTrack.lyrics.length > 0) return;
    if (lyricsFetchedRef.current.has(currentTrack.id)) return;

    let cancelled = false;
    const tid = currentTrack.id;
    void fetchSyncedLyrics(currentTrack.title, currentTrack.artist, currentTrack.duration).then((lines) => {
      if (cancelled) return;
      lyricsFetchedRef.current.add(tid);
      const patch = (list: Track[]) =>
        list.map((t) =>
          t.id === tid ? { ...t, lyrics: lines, lyricsSource: lines.length ? ('lrclib' as const) : ('none' as const) } : t
        );
      setCustomTracks(patch);
      setAudiusTracks(patch);
      setSubsonicTracks(patch);
      setSessionTracks(patch);
      setRemoteTracks(patch);
      setCharts((prev) => ({
        ...prev,
        viralId: patch(prev.viralId),
        viralIntl: patch(prev.viralIntl),
        popId: patch(prev.popId),
        asia: patch(prev.asia),
        rnb: patch(prev.rnb),
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, settings.autoLyrics]);

  const openSoundCloudForTrack = useCallback((track: Track) => {
    setScSearchHint(`${track.title} ${track.artist}`);
    setScModalOpen(true);
  }, []);

  const commitPlay = useCallback(
    (target: Track, queueIds?: string[], replaceId?: string) => {
      if (!stateRef.current.tracks.some((t) => t.id === target.id)) {
        setSessionTracks((prev) => [target, ...prev.filter((t) => t.id !== target.id)].slice(0, 120));
      }
      setCurrentTrackId(target.id);
      setRecentIds((prev) => [target.id, ...prev.filter((id) => id !== target.id)].slice(0, 12));
      playbackChosen.current = true;
      setKeepDemoQueue(target.source === 'synth');
      const baseQueue = queueIds && queueIds.length > 0 ? queueIds : null;
      if (baseQueue) {
        const mapped = replaceId
          ? baseQueue.map((id) => (id === replaceId ? target.id : id))
          : baseQueue;
        setQueue(mapped.includes(target.id) ? mapped : [target.id, ...mapped]);
      } else {
        setQueue((prev) => {
          const mapped = replaceId ? prev.map((id) => (id === replaceId ? target.id : id)) : prev;
          return mapped.includes(target.id) ? mapped : [target.id, ...mapped];
        });
      }
      void engineRef.current?.loadTrack(target, true, 0, true);
    },
    []
  );

  const startPlay = useCallback(
    (trackOrId: Track | string, queueIds?: string[]) => {
      const seq = resolveSeqRef.current;
      let target =
        typeof trackOrId === 'string'
          ? stateRef.current.tracks.find((t) => t.id === trackOrId)
          : trackOrId;
      if (!target) return;

      const originalId = target.id;

      // 1. Smart full-track upgrade from already saved Local/YouTube/SoundCloud/Subsonic copy
      if (target.source === 'chart' && !isMobilePlayback()) {
        const norm = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
        const want = norm(target.title);
        const fullMatch = stateRef.current.tracks.find(
          (t) =>
            (t.source === 'local' || t.source === 'youtube' || t.source === 'soundcloud' || t.source === 'subsonic') &&
            norm(t.title).includes(want) &&
            want.length >= 3
        );
        if (fullMatch) target = fullMatch;
      }

      // 2. Auto-upgrade 30s chart preview to full official YouTube track (cached in localStorage)
      const ytCfg = stateRef.current.settings.youtube;
      if (target.source === 'chart' && target.isPreview && ytCfg.enabled && ytCfg.autoFull) {
        const toYtTrack = (match: {
          id: string;
          videoId: string;
          title: string;
          artist: string;
          duration: number;
          cover: string;
          permalinkUrl: string;
        }): Track => ({
          id: match.id,
          title: match.title,
          artist: match.artist,
          album: 'YouTube',
          genre: target!.genre || 'YouTube',
          duration: match.duration || target!.duration,
          cover: match.cover || target!.cover,
          source: 'youtube',
          youtubeId: match.videoId,
          permalink: match.permalinkUrl,
          lyrics: target!.lyrics,
          lyricsSource: target!.lyricsSource,
          addedAt: Date.now(),
        });

        const cached = getCachedYouTubeMatch(youtubeMatchKey(target.title, target.artist));
        if (cached) {
          commitPlay(toYtTrack(cached), queueIds, originalId);
          return;
        }

        if (!isYouTubeProxyKnownUnconfigured(ytCfg) && !ytQuotaExhaustedRef.current) {
          const previewTrack = target;
          showToast(`Mencari versi full YouTube: ${previewTrack.title}...`);
          void findBestYouTubeMatch(previewTrack.title, previewTrack.artist, ytCfg)
            .then((match) => {
              if (seq !== resolveSeqRef.current) return;
              if (match) {
                commitPlay(toYtTrack(match), queueIds, originalId);
              } else {
                showToast('Tidak ketemu di YouTube, memutar preview 30 dtk.');
                commitPlay(previewTrack, queueIds);
              }
            })
            .catch((err) => {
              if (seq !== resolveSeqRef.current) return;
              if (err instanceof YouTubeNotConfiguredError) {
                if (!ytWarnedRef.current) {
                  ytWarnedRef.current = true;
                  showToast('Pasang YOUTUBE_API_KEY gratis di Vercel untuk full YouTube (sementara preview 30 dtk).');
                }
              } else {
                const msg = err instanceof Error ? err.message : '';
                if (msg.toLowerCase().includes('kuota') || msg.includes('429')) {
                  ytQuotaExhaustedRef.current = true;
                }
                if (!ytWarnedRef.current) {
                  ytWarnedRef.current = true;
                  showToast(msg || 'YouTube gagal diakses, memutar preview 30 dtk.');
                }
              }
              commitPlay(previewTrack, queueIds);
            });
          return;
        } else if (isYouTubeProxyKnownUnconfigured(ytCfg) && !ytWarnedRef.current) {
          ytWarnedRef.current = true;
          showToast('Pasang YOUTUBE_API_KEY gratis di Vercel untuk full YouTube (sementara preview 30 dtk).');
        }
      }

      commitPlay(target, queueIds, target.id !== originalId ? originalId : undefined);
    },
    [commitPlay, showToast]
  );

  const playTrack = useCallback(
    (trackOrId: Track | string, queueIds?: string[]) => {
      const { tracks: library, settings: cfg } = stateRef.current;
      const song = typeof trackOrId === 'string' ? library.find(t => t.id === trackOrId) : trackOrId;
      if (!song) return;
      const seq = ++resolveSeqRef.current;
      lookup.current?.abort();
      lookup.current = null;
      if (!isMobilePlayback() || !(song.source === 'youtube' || (song.source === 'chart' && song.isPreview))) {
        startPlay(song, queueIds);
        return;
      }
      playbackChosen.current = true;
      const selectAudio = (audio: Track) => {
        commitPlay(audio, queueIds, song.id);
        const provider = audio.source === 'soundcloud' ? 'SoundCloud' : audio.source === 'audius' ? 'Audius' :
          audio.source === 'local' ? 'file lokal' : 'koleksi musik';
        showToast('Audio dari ' + provider + ' · Bisa diputar saat layar mati');
      };
      const saved = matchAudio(song, library);
      if (saved) {
        selectAudio(saved);
        return;
      }
      // Start playback immediately inside the user's tap gesture so iOS/Android
      // PWA autoplay policies do not block playback after a network delay.
      startPlay(song, queueIds);
      const controller = new AbortController();
      lookup.current = controller;
      void findFullAudio(song, cfg, controller).then(audio => {
        if (seq !== resolveSeqRef.current) return;
        lookup.current = null;
        if (!audio) return;
        const tagged = song.youtubeId
          ? { ...audio, audioFor: [...new Set([...(audio.audioFor ?? []), song.youtubeId])] }
          : audio;
        setSessionTracks(prev => [tagged, ...prev.filter(t => t.id !== tagged.id)].slice(0, 120));
      });
    },
    [commitPlay, showToast, startPlay]
  );
  playSharedRef.current = playTrack;

  const togglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      resolveSeqRef.current++;
      lookup.current?.abort();
      lookup.current = null;
      engine.pause();
      return;
    }
    const { currentTrack: cur, settings: cfg, tracks: library } = stateRef.current;
    playbackChosen.current = true;
    setKeepDemoQueue(cur?.source === 'synth');
    if (cur?.source === 'youtube' && isMobilePlayback() && engine.getTime().currentTime < 0.1) {
      const saved = matchAudio(cur, library);
      if (saved) {
        commitPlay(saved, undefined, cur.id);
        return;
      }
      void engine.play();
      return;
    }
    if (
      cur &&
      cur.source === 'chart' &&
      cur.isPreview &&
      cfg.youtube.enabled &&
      cfg.youtube.autoFull &&
      !isYouTubeProxyKnownUnconfigured(cfg.youtube) &&
      !ytQuotaExhaustedRef.current &&
      engine.getTime().currentTime < 1
    ) {
      playTrack(cur);
      return;
    }
    void engine.play();
  }, [commitPlay, isPlaying, playTrack]);

  const nextTrack = useCallback(() => {
    const { queue: q, tracks: all, currentTrack: cur, shuffle: shuf, repeat: rep } = stateRef.current;
    const pool = q.length > 0 ? q : all.map((t) => t.id);
    if (pool.length === 0) return;
    const idx = cur ? pool.indexOf(cur.id) : -1;
    let nextId: string | undefined;
    if (shuf && pool.length > 1) {
      const others = pool.filter((id) => id !== cur?.id);
      nextId = others[Math.floor(Math.random() * others.length)];
    } else if (idx >= 0 && idx + 1 < pool.length) {
      nextId = pool[idx + 1];
    } else if (rep === 'all' || rep === 'off') {
      if (idx + 1 >= pool.length && rep === 'off') {
        engineRef.current?.pause();
        return;
      }
      nextId = pool[0];
    }
    if (nextId) playTrack(nextId, pool);
  }, [playTrack]);

  const prevTrack = useCallback(() => {
    const engine = engineRef.current;
    if (engine && engine.getTime().currentTime > 4) {
      void engine.seek(0);
      return;
    }
    const { queue: q, tracks: all, currentTrack: cur } = stateRef.current;
    const pool = q.length > 0 ? q : all.map((t) => t.id);
    if (pool.length === 0) return;
    const idx = cur ? pool.indexOf(cur.id) : 0;
    const prevId = pool[(idx - 1 + pool.length) % pool.length];
    playTrack(prevId, pool);
  }, [playTrack]);

  nextRef.current = nextTrack;
  prevRef.current = prevTrack;

  // Bind Tauri desktop tray & global media key events
  useEffect(() => {
    let cleanup = () => {};
    void listenDesktopEvents((cmd) => {
      if (cmd === 'toggle') {
        if (engineRef.current) {
          setIsPlaying((playing) => {
            if (playing) engineRef.current?.pause();
            else void engineRef.current?.play();
            return playing;
          });
        }
      } else if (cmd === 'next') nextRef.current();
      else if (cmd === 'prev') prevRef.current();
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, []);

  // Global keyboard shortcuts (Space, Ctrl+K, Escape)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setCommandOpen(false);
        setEqOpen(false);
        setScModalOpen(false);
        setCreatePlOpen(false);
        setShareTrack(null);
        return;
      }
      if (!isTyping && e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

  const seek = useCallback((sec: number) => {
    void engineRef.current?.seek(sec);
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    setMuted(clamped === 0);
    engineRef.current?.setVolume(clamped, clamped === 0);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setVolume(volume, next);
      return next;
    });
  }, [volume]);

  const toggleShuffle = useCallback(() => setShuffle((v) => !v), []);
  const cycleRepeat = useCallback(
    () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
    []
  );

  const persistIfSessionTrack = useCallback((trackId: string) => {
    const found = stateRef.current.tracks.find((t) => t.id === trackId);
    if (!found || found.source !== 'youtube') return;
    setCustomTracks((prev) => (prev.some((t) => t.id === found.id) ? prev : [found, ...prev]));
  }, []);

  const toggleLike = useCallback(
    (trackId: string) => {
      const alreadyLiked = stateRef.current.likedIds.includes(trackId);
      setLikedIds((prev) =>
        prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [trackId, ...prev]
      );
      if (!alreadyLiked) persistIfSessionTrack(trackId);
    },
    [persistIfSessionTrack]
  );

  const isLiked = useCallback((trackId: string) => likedIds.includes(trackId), [likedIds]);

  const openPlaylist = useCallback((id: string) => {
    setActivePlaylistId(id);
    setView('playlist');
  }, []);

  const createPlaylist = useCallback(
    (name: string, description?: string): Playlist => {
      const pl: Playlist = {
        id: uid('pl'),
        name: name.trim() || 'Untitled Playlist',
        description: description?.trim(),
        cover: currentTrack?.cover || '/covers/cover-vinyl.webp',
        trackIds: [],
      };
      setPlaylists((prev) => [...prev, pl]);
      showToast(`Created playlist "${pl.name}"`);
      return pl;
    },
    [currentTrack?.cover, showToast]
  );

  const deletePlaylist = useCallback(
    (id: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      if (activePlaylistId === id) {
        setActivePlaylistId(null);
        setView('library');
      }
      showToast('Playlist deleted');
    },
    [activePlaylistId, showToast]
  );

  const addTrackToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      persistIfSessionTrack(trackId);
      setPlaylists((prev) =>
        prev.map((p) =>
          p.id === playlistId && !p.trackIds.includes(trackId)
            ? { ...p, trackIds: [...p.trackIds, trackId] }
            : p
        )
      );
      showToast('Added to playlist');
    },
    [persistIfSessionTrack, showToast]
  );

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === playlistId ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) } : p
      )
    );
  }, []);

  const importLocalFiles = useCallback(
    (files: FileList | File[], pairId?: string) => {
      const list = Array.from(files).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(f.name)
      );
      if (list.length === 0) {
        showToast('No supported audio files selected', 'error');
        return;
      }
      const parseName = (fname: string) => {
        const base = fname.replace(/\.[^/.]+$/, '').replace(/^\d{1,3}[\s._-]+/, '').trim();
        const dash = base.indexOf(' - ');
        if (dash > 0) {
          return { artist: base.slice(0, dash).trim(), title: base.slice(dash + 3).trim() };
        }
        return { artist: 'Local File', title: base || fname };
      };

      const added: Track[] = list.map((file) => {
        const { artist, title } = parseName(file.name);
        return {
          id: uid('loc'),
          title,
          artist,
          album: 'Local Library',
          genre: 'Local',
          duration: 180,
          cover: '/covers/cover-vinyl.webp',
          source: 'local',
          audioFor: pairId ? [pairId] : undefined,
          audioUrl: URL.createObjectURL(file),
          addedAt: Date.now(),
        };
      });
      setCustomTracks((prev) => [...added, ...prev]);
      setQueue((prev) => [...added.map((t) => t.id), ...prev]);
      showToast(`Imported ${added.length} ${added.length === 1 ? 'track' : 'tracks'} — reading tags...`);
      playTrack(added[0]);

      // Extract real ID3v2 tags & embedded cover art in lightweight batches of 6
      void (async () => {
        for (let i = 0; i < list.length; i += 6) {
          const chunk = list.slice(i, i + 6);
          const parsed = await Promise.all(chunk.map((f) => parseAudioTags(f)));
          const updates = new Map<string, Partial<Track>>();
          parsed.forEach((tags, j) => {
            const targetId = added[i + j].id;
            if (tags.title || tags.artist || tags.album || tags.genre || tags.coverUrl) {
              updates.set(targetId, {
                ...(tags.title ? { title: tags.title } : {}),
                ...(tags.artist ? { artist: tags.artist } : {}),
                ...(tags.album ? { album: tags.album } : {}),
                ...(tags.genre ? { genre: tags.genre } : {}),
                ...(tags.coverUrl ? { cover: tags.coverUrl } : {}),
              });
            }
          });
          if (updates.size > 0) {
            setCustomTracks((prev) =>
              prev.map((t) => (updates.has(t.id) ? { ...t, ...updates.get(t.id)! } : t))
            );
          }
        }
      })();
    },
    [playTrack, showToast]
  );

  const scanMusicFolder = useCallback(
    async (customDir?: string): Promise<number> => {
      const files = await scanNativeMusicFolder(customDir);
      if (files.length === 0) return 0;
      const added: Track[] = files.map((f) => {
        const base = f.name.replace(/\.[^/.]+$/, '').trim();
        const dash = base.indexOf(' - ');
        return {
          id: `nat-${btoa(unescape(encodeURIComponent(f.path))).replace(/=+$/, '').slice(-20)}`,
          title: dash > 0 ? base.slice(dash + 3).trim() : base,
          artist: dash > 0 ? base.slice(0, dash).trim() : 'Local Library',
          album: 'Music Folder',
          genre: 'Local',
          duration: 180,
          cover: '/covers/cover-vinyl.webp',
          source: 'local',
          audioUrl: f.url,
          addedAt: Date.now(),
        };
      });
      setCustomTracks((prev) => {
        const existing = new Set(prev.map((t) => t.id));
        const fresh = added.filter((t) => !existing.has(t.id));
        return [...fresh, ...prev];
      });
      showToast(`Indexed ${added.length} tracks from Music folder`);
      return added.length;
    },
    [showToast]
  );

  const addSoundCloudUrl = useCallback(
    async (url: string, playNow = true, pairId?: string): Promise<Track> => {
      // Save in parallel so the catalog never blocks playback.
      const shared = shareSoundCloudTrack(url);
      const existing = stateRef.current.tracks.find(
        (t) => t.source === 'soundcloud' && t.soundcloudUrl?.toLowerCase() === url.trim().toLowerCase()
      );
      const track = existing ?? await resolveSoundCloudUrl(url);
      if (pairId) {
        const paired = { ...track, audioFor: [...new Set([...(track.audioFor ?? []), pairId])] };
        setCustomTracks(prev => [paired, ...prev.filter(t => t.id !== paired.id)
          .map(t => t.audioFor?.includes(pairId) ? { ...t, audioFor: t.audioFor.filter(id => id !== pairId) } : t)]);
      }
      if (!existing) {
        if (!pairId) setCustomTracks((prev) => [track, ...prev]);
        setQueue((prev) => [track.id, ...prev.filter((id) => id !== track.id)]);
      }
      if (playNow) playTrack(track);
      void shared.then(status => {
        if (status === 'saved') showToast('Lagu tersedia di pencarian SoundCloud bersama.');
        else if (status === 'failed') showToast('Tersimpan di perangkat ini. Katalog belum tersinkron, coba tempel ulang.', 'error');
        else showToast('Hanya tersimpan di perangkat ini. Katalog perlu link lagu publik.');
      });
      return track;
    },
    [playTrack, showToast]
  );

  const addSoundCloudResult = useCallback(
    (item: SoundCloudSearchResult, playNow = true): Track => {
      const existing = stateRef.current.tracks.find(
        (t) => t.id === item.id || t.soundcloudUrl?.split('?')[0] === item.permalinkUrl
      );
      if (existing) {
        if (playNow) playTrack(existing);
        return existing;
      }
      const track: Track = {
        id: item.id,
        title: item.title,
        artist: item.artist,
        album: 'SoundCloud',
        genre: item.genre || 'SoundCloud',
        duration: item.duration,
        cover: item.cover,
        source: 'soundcloud',
        soundcloudUrl: item.permalinkUrl,
        addedAt: Date.now(),
      };
      setCustomTracks((prev) => [track, ...prev]);
      setQueue((prev) => [track.id, ...prev.filter((id) => id !== track.id)]);
      if (playNow) playTrack(track);
      return track;
    },
    [playTrack]
  );

  const addYouTubeUrl = useCallback(
    async (url: string, playNow = true): Promise<Track> => {
      const track = await resolveYouTubeUrl(url, settings.youtube.proxyUrl);
      const existing = stateRef.current.tracks.find(
        (t) => t.source === 'youtube' && t.youtubeId === track.youtubeId
      );
      if (existing) {
        if (playNow) playTrack(existing);
        return existing;
      }
      setCustomTracks((prev) => [track, ...prev]);
      setQueue((prev) => [track.id, ...prev.filter((id) => id !== track.id)]);
      showToast(`Added "${track.title}" from YouTube`);
      if (playNow) playTrack(track);
      return track;
    },
    [playTrack, settings.youtube.proxyUrl, showToast]
  );

  const addYouTubeResult = useCallback(
    (item: YouTubeSearchResult, playNow = true): Track => {
      const existing = stateRef.current.tracks.find(
        (t) => t.id === item.id || (t.source === 'youtube' && t.youtubeId === item.videoId)
      );
      if (existing) {
        if (playNow) playTrack(existing);
        return existing;
      }
      const track: Track = {
        id: item.id,
        title: item.title,
        artist: item.artist,
        album: 'YouTube',
        genre: 'YouTube',
        duration: item.duration,
        cover: item.cover,
        source: 'youtube',
        youtubeId: item.videoId,
        permalink: item.permalinkUrl,
        addedAt: Date.now(),
      };
      setCustomTracks((prev) => [track, ...prev]);
      setQueue((prev) => [track.id, ...prev.filter((id) => id !== track.id)]);
      if (playNow) playTrack(track);
      return track;
    },
    [playTrack]
  );

  const attachYouTubeContainer = useCallback((el: HTMLElement | null) => {
    engineRef.current?.setYouTubeContainer(el);
  }, []);

  const addToQueue = useCallback(
    (trackId: string) => {
      setQueue((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
      showToast('Added to queue');
    },
    [showToast]
  );

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => prev.filter((id) => id !== trackId));
  }, []);

  const moveQueueItem = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  useEffect(() => {
    engineRef.current?.setEqualizer(eqEnabled, eqGains);
  }, [eqEnabled, eqGains]);

  useEffect(() => {
    syncEmbeddedEq(currentTrack?.source, eqEnabled ? eqGains : null);
  }, [currentTrack?.source, currentTrack?.id, eqEnabled, eqGains]);

  // The optional Chrome tab EQ only processes audio outside our native filter graph.
  useEffect(() => {
    document.documentElement.dataset.bmGains = !eqAvailable && eqEnabled ? eqGains.join(',') : '';
  }, [eqAvailable, eqEnabled, eqGains]);

  const selectEqPreset = useCallback((name: Exclude<EqPresetName, 'Custom'>) => {
    const preset = EQ_PRESETS.find((p) => p.name === name);
    if (!preset) return;
    const copy: [number, number, number, number, number] = [...preset.gains];
    setEqPreset(name);
    setEqGains(copy);
    setEqEnabledState(true);
  }, []);

  const setEqBand = useCallback((index: number, db: number) => {
    const clamped = Math.max(-12, Math.min(12, Math.round(db * 10) / 10));
    setEqGains((prev) => {
      if (prev[index] === clamped) return prev;
      const next: [number, number, number, number, number] = [...prev];
      next[index] = clamped;
      return next;
    });
    setEqPreset('Custom');
    setEqEnabledState(true);
  }, []);

  const setCrossfade = useCallback((sec: number) => {
    const c = Math.max(0, Math.min(12, Math.round(sec)));
    setCrossfadeState(c);
    engineRef.current?.setCrossfade(c);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      audius: patch.audius ? { ...prev.audius, ...patch.audius } : prev.audius,
      subsonic: patch.subsonic ? { ...prev.subsonic, ...patch.subsonic } : prev.subsonic,
      youtube: patch.youtube ? { ...prev.youtube, ...patch.youtube } : prev.youtube,
      soundcloud: patch.soundcloud ? { ...prev.soundcloud, ...patch.soundcloud } : prev.soundcloud,
    }));
  }, []);

  const getAnalyser = useCallback(() => engineRef.current?.getAnalyser() ?? null, []);
  const isSoundCloudActive = useCallback(() => engineRef.current?.isSoundCloudActive() ?? false, []);
  const subscribeTime = useCallback(
    (fn: (snap: PlaybackTimeSnapshot) => void) => engineRef.current?.subscribeTime(fn) ?? (() => {}),
    []
  );
  const getTime = useCallback(
    () => engineRef.current?.getTime() ?? { currentTime: 0, duration: 0 },
    []
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      view,
      setView,
      activePlaylistId,
      openPlaylist,
      sidebarCollapsed,
      setSidebarCollapsed,
      rightOpen,
      setRightOpen,
      rightTab,
      setRightTab,
      immersive,
      setImmersive,
      commandOpen,
      setCommandOpen,
      eqOpen,
      setEqOpen,
      scModalOpen,
      setScModalOpen,
      scSearchHint,
      openSoundCloudForTrack,
      createPlOpen,
      setCreatePlOpen,
      shareTrack,
      setShareTrack,
      tracks,
      remoteTracks,
      charts,
      loadingCharts,
      refreshCharts,
      audiusTracks,
      loadingAudius,
      playlists,
      likedIds,
      recentIds,
      toggleLike,
      isLiked,
      createPlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      importLocalFiles,
      scanMusicFolder,
      addSoundCloudUrl,
      addSoundCloudResult,
      addYouTubeUrl,
      addYouTubeResult,
      attachYouTubeContainer,
      refreshRemoteCatalog,
      refreshAudius,
      refreshSubsonic,
      currentTrack,
      isPlaying,
      queue,
      shuffle,
      repeat,
      playTrack,
      togglePlay,
      nextTrack,
      prevTrack,
      seek,
      toggleShuffle,
      cycleRepeat,
      addToQueue,
      removeFromQueue,
      moveQueueItem,
      getAnalyser,
      isSoundCloudActive,
      subscribeTime,
      getTime,
      settings,
      updateSettings,
      toast,
      showToast,
    }),
    [
      view,
      activePlaylistId,
      openPlaylist,
      sidebarCollapsed,
      rightOpen,
      rightTab,
      immersive,
      commandOpen,
      eqOpen,
      scModalOpen,
      scSearchHint,
      openSoundCloudForTrack,
      createPlOpen,
      shareTrack,
      tracks,
      remoteTracks,
      charts,
      loadingCharts,
      refreshCharts,
      audiusTracks,
      loadingAudius,
      playlists,
      likedIds,
      recentIds,
      toggleLike,
      isLiked,
      createPlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      importLocalFiles,
      scanMusicFolder,
      addSoundCloudUrl,
      addSoundCloudResult,
      addYouTubeUrl,
      addYouTubeResult,
      attachYouTubeContainer,
      refreshRemoteCatalog,
      refreshAudius,
      refreshSubsonic,
      currentTrack,
      isPlaying,
      queue,
      shuffle,
      repeat,
      playTrack,
      togglePlay,
      nextTrack,
      prevTrack,
      seek,
      toggleShuffle,
      cycleRepeat,
      addToQueue,
      removeFromQueue,
      moveQueueItem,
      getAnalyser,
      isSoundCloudActive,
      subscribeTime,
      getTime,
      settings,
      updateSettings,
      toast,
      showToast,
    ]
  );

  const volumeState = useMemo(() => ({ volume, muted, setVolume, toggleMute }),
    [volume, muted, setVolume, toggleMute]);

  // Only the EQ panel subscribes to rapid filter changes.
  const eq = useMemo(() => ({
    crossfade, setCrossfade, eqAvailable, eqEnabled, eqPreset, eqGains, setEqEnabled: setEqEnabledState, selectEqPreset, setEqBand,
  }), [crossfade, setCrossfade, eqAvailable, eqEnabled, eqPreset, eqGains, selectEqPreset, setEqBand]);

  return (
    <PlayerContext.Provider value={value}>
      <VolumeContext.Provider value={volumeState}>
        <EqualizerContext.Provider value={eq}>{children}</EqualizerContext.Provider>
      </VolumeContext.Provider>
    </PlayerContext.Provider>
  );
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}

/**
 * Isolated high-frequency (~10 Hz) playback time hook so only seek bars and
 * synced lyrics update during playback, keeping CPU usage near zero.
 */
export function useLyricIndex(lyrics: Track['lyrics']) {
  const { subscribeTime, getTime } = usePlayer();
  const [index, setIndex] = useState(() => getActiveLyricIndex(lyrics, getTime().currentTime));
  useEffect(() => {
    if (!lyrics?.length) return;
    return subscribeTime(({ currentTime }) => setIndex(getActiveLyricIndex(lyrics, currentTime)));
  }, [lyrics, subscribeTime]);
  return index;
}

export function usePlaybackTime(): PlaybackTimeSnapshot {
  const { subscribeTime, getTime } = usePlayer();
  const [snap, setSnap] = useState<PlaybackTimeSnapshot>(getTime);
  useEffect(() => subscribeTime(setSnap), [subscribeTime]);
  return snap;
}
