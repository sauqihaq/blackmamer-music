import { AndroidPlayback, isMobilePlayback, mobileSong } from './mobilePlayback';
import { EQ_FREQUENCIES } from '../data/defaultCatalog';
import type { Track } from '../types/music';
import { SoundCloudBridge } from './soundcloudWidget';
import { renderTrackLoop } from './trackSynth';
import { YouTubeBridge } from './youtubePlayer';

export interface PlaybackTimeSnapshot {
  currentTime: number;
  duration: number;
}

type TimeListener = (snap: PlaybackTimeSnapshot) => void;

export interface EngineCallbacks {
  onEqAvailable: (available: boolean) => void;
  onEnded: () => void;
  onPlayStateChange: (playing: boolean) => void;
  onTrackMetaUpdate: (trackId: string, meta: Partial<Track>) => void;
  onError: (message: string) => void;
  onNext: () => void;
  onPrev: () => void;
}

/**
 * Unified lightweight cross-platform Audio Engine:
 * - Built-in offline studio tracks (OfflineAudioContext loop -> Web Audio)
 * - Local files & direct HTTP MP3/OGG/WAV/M4A streams (HTML5 Audio -> Web Audio)
 * - Official SoundCloud HTML5 Widget bridge
 * - Real 5-band BiquadFilterNode EQ + dual-deck equal-power Crossfade + AnalyserNode
 * - Throttled ~10 Hz time subscription so UI components don't waste CPU re-rendering
 * - Native Media Session API for lock screen & hardware media keys
 */
function isHtmlSource(source: Track['source'] | undefined): boolean {
  return (
    source === 'chart' ||
    source === 'local' ||
    source === 'stream' ||
    source === 'audius' ||
    source === 'subsonic'
  );
}

// iOS/iPadOS WebKit suspends AudioContext on screen lock, silencing any <audio>
// routed through createMediaElementSource. Play <audio> directly there instead.
function preferDirectHtmlAudio(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

function enablePlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { audioSession?: { type?: string } };
  try {
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Audio Session API is not supported in this browser
  }
}

function inferImageMime(url: string): string | undefined {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  return undefined;
}

function attachHiddenAudioElement(audio: HTMLAudioElement): void {
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  audio.setAttribute('aria-hidden', 'true');
  audio.style.position = 'fixed';
  audio.style.width = '0';
  audio.style.height = '0';
  audio.style.pointerEvents = 'none';
  audio.style.opacity = '0';
  if (typeof document !== 'undefined' && document.body && !audio.isConnected) {
    document.body.appendChild(audio);
  }
}

export class AudioEngine {
  private readonly android: AndroidPlayback;
  private songUrl?: string;
  private readonly directHtmlOnly = preferDirectHtmlAudio();
  private onVisibilityChange: (() => void) | null = null;
  private switchingHtml = false;
  private ctx: AudioContext | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Dual synth deck for smooth crossfading
  private activeSource: AudioBufferSourceNode | null = null;
  private activeDeckGain: GainNode | null = null;
  private synthLoopDuration = 0;
  private synthStartedAt = 0; // ctx.currentTime
  private synthOffset = 0; // track logical seconds

  // HTML5 audio element for local files, Audius, Subsonic & direct streams
  private htmlAudio: HTMLAudioElement | null = null;
  private htmlMediaNode: MediaElementAudioSourceNode | null = null;
  private htmlDeckGain: GainNode | null = null;
  // Secondary plain audio fallback when a third-party server omits CORS headers
  private directAudio: HTMLAudioElement | null = null;
  private usingDirectFallback = false;
  private htmlPlaybackRequested = false;

  // Official SoundCloud & YouTube iframe bridges
  private scBridge: SoundCloudBridge;
  private ytBridge: YouTubeBridge;

  private currentTrack: Track | null = null;
  private isPlaying = false;
  private volume = 0.78;
  private muted = false;
  private eqEnabled = true;
  private eqGains: [number, number, number, number, number] = [1.5, 3.8, -1.8, 2.8, 4.2];
  private crossfade = 4; // seconds

  private currentTime = 0;
  private duration = 0;
  private tickTimer: number | null = null;
  private timeListeners = new Set<TimeListener>();
  private callbacks: EngineCallbacks;
  private loadSeq = 0;

  constructor(callbacks: EngineCallbacks) {
    this.android = new AndroidPlayback((action, position) => this.mediaAction(action, position));
    this.callbacks = {
      ...callbacks,
      onPlayStateChange: playing => {
        callbacks.onPlayStateChange(playing);
        this.updateMediaSessionState();
      },
    };
    this.scBridge = new SoundCloudBridge({
      onProgress: (sec) => {
        if (this.currentTrack?.source === 'soundcloud') {
          this.currentTime = sec;
          this.emitTime();
        }
      },
      onStateChange: (playing) => {
        if (this.currentTrack?.source === 'soundcloud') {
          this.isPlaying = playing;
          this.callbacks.onPlayStateChange(playing);
        }
      },
      onFinish: () => {
        if (this.currentTrack?.source === 'soundcloud') {
          this.finishTrack();
        }
      },
      onMetadata: (meta) => {
        if (this.currentTrack?.source === 'soundcloud') {
          if (meta.duration && meta.duration > 0) {
            this.duration = meta.duration;
            this.emitTime();
          }
          this.callbacks.onTrackMetaUpdate(this.currentTrack.id, meta);
          this.updateMediaSessionMetadata({ ...this.currentTrack, ...meta });
          this.updateMediaSessionState();
        }
      },
      onError: (msg) => this.callbacks.onError(msg),
    });

    this.ytBridge = new YouTubeBridge({
      onProgress: (sec) => {
        if (this.currentTrack?.source === 'youtube') {
          this.currentTime = sec;
          this.emitTime();
        }
      },
      onStateChange: (playing) => {
        if (this.currentTrack?.source === 'youtube') {
          this.isPlaying = playing;
          this.callbacks.onPlayStateChange(playing);
        }
      },
      onFinish: () => {
        if (this.currentTrack?.source === 'youtube') {
          this.finishTrack();
        }
      },
      onMetadata: (meta) => {
        if (this.currentTrack?.source === 'youtube') {
          if (meta.duration && meta.duration > 0) {
            this.duration = meta.duration;
            this.emitTime();
          }
          this.callbacks.onTrackMetaUpdate(this.currentTrack.id, meta);
          this.updateMediaSessionMetadata({ ...this.currentTrack, ...meta });
          this.updateMediaSessionState();
        }
      },
      onError: (msg) => this.callbacks.onError(msg),
    });

    enablePlaybackAudioSession();
    this.setupMediaSessionHandlers();
    if (typeof document !== 'undefined') {
      this.onVisibilityChange = () => {
        if (!this.isPlaying) return;
        this.updateMediaSessionState();
        if (document.visibilityState === 'visible' && this.ctx && ['suspended','interrupted'].includes(this.ctx.state)) {
          void this.ctx.resume().catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  private finishTrack() {
    this.htmlPlaybackRequested = false;
    this.isPlaying = false;
    this.stopTicking();
    this.callbacks.onPlayStateChange(false);
    this.callbacks.onEnded();
  }

  private ensureContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.05;
      f.gain.value = this.eqEnabled ? this.eqGains[idx] : 0;
      return f;
    });

    for (let i = 0; i < this.eqFilters.length - 1; i++) {
      this.eqFilters[i].connect(this.eqFilters[i + 1]);
    }

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -8;
    this.compressor.ratio.value = 3;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256; // Lightweight 128 frequency bins
    this.analyser.smoothingTimeConstant = 0.78;

    this.eqFilters[this.eqFilters.length - 1].connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    return ctx;
  }

  private bindLockScreenAudioEvents(audio: HTMLAudioElement, isDirect: boolean): void {
    const isActiveElement = () =>
      isHtmlSource(this.currentTrack?.source) && (isDirect ? this.usingDirectFallback : !this.usingDirectFallback);

    audio.addEventListener('pause', () => {
      if (this.switchingHtml || !audio.paused || !isActiveElement() || !this.htmlPlaybackRequested || !this.isPlaying || audio.ended) return;
      this.htmlPlaybackRequested = false;
      this.isPlaying = false;
      this.stopTicking();
      this.callbacks.onPlayStateChange(false);
    });

    audio.addEventListener('seeked', () => {
      if (!isActiveElement()) return;
      this.currentTime = audio.currentTime;
      this.emitTime();
      this.updateMediaSessionState();
    });
    audio.addEventListener('play', () => {
      if (audio.paused || !isActiveElement() || this.isPlaying) return;
      enablePlaybackAudioSession();
      this.htmlPlaybackRequested = true;
      this.isPlaying = true;
      this.callbacks.onPlayStateChange(true);
      this.startTicking();
      this.updateMediaSessionState();
    });
  }

  private ensureHtmlAudio(): HTMLAudioElement {
    if (this.htmlAudio) return this.htmlAudio;
    const audio = new Audio();
    if (!this.directHtmlOnly) {
      audio.crossOrigin = 'anonymous';
    }
    audio.preload = 'metadata';
    attachHiddenAudioElement(audio);
    this.bindLockScreenAudioEvents(audio, false);
    audio.addEventListener('loadedmetadata', () => {
      if (isHtmlSource(this.currentTrack?.source) && !this.usingDirectFallback) {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          this.duration = audio.duration;
          this.callbacks.onTrackMetaUpdate(this.currentTrack!.id, { duration: Math.round(audio.duration) });
          this.emitTime();
        }
      }
    });
    audio.addEventListener('ended', () => {
      if (isHtmlSource(this.currentTrack?.source) && !this.usingDirectFallback) {
        this.finishTrack();
      }
    });
    audio.addEventListener('error', () => {
      if (!this.htmlPlaybackRequested) return;
      if (isHtmlSource(this.currentTrack?.source) && !this.usingDirectFallback) {
        const track = this.currentTrack!;
        if (track.audioUrl && track.source !== 'local') {
          void this.playViaDirectFallback(track, this.currentTime);
          return;
        }
        this.isPlaying = false;
        this.callbacks.onPlayStateChange(false);
        this.callbacks.onError(`Unable to play "${track.title}".`);
      }
    });
    this.htmlAudio = audio;
    return audio;
  }

  private async playViaDirectFallback(track: Track, startAt: number): Promise<void> {
    if (!track.audioUrl) return;
    const seq = this.loadSeq;
    this.usingDirectFallback = true;
    this.callbacks.onEqAvailable(false);
    this.htmlAudio?.pause();
    if (!this.directAudio) {
      const da = new Audio();
      da.preload = 'auto';
      attachHiddenAudioElement(da);
      this.bindLockScreenAudioEvents(da, true);
      da.addEventListener('loadedmetadata', () => {
        if (this.usingDirectFallback && this.currentTrack && Number.isFinite(da.duration) && da.duration > 0) {
          this.duration = da.duration;
          this.emitTime();
        }
      });
      da.addEventListener('ended', () => {
        if (this.usingDirectFallback) this.finishTrack();
      });
      da.addEventListener('error', () => {
        if (this.usingDirectFallback && this.htmlPlaybackRequested) {
          this.isPlaying = false;
          this.callbacks.onPlayStateChange(false);
          this.callbacks.onError(`Stream unavailable for "${this.currentTrack?.title ?? 'track'}".`);
        }
      });
      this.directAudio = da;
    }
    this.directAudio.volume = this.muted ? 0 : this.volume;
    this.directAudio.src = track.audioUrl;
    if (startAt > 0) this.directAudio.currentTime = startAt;
    try {
      await this.directAudio.play();
      if (seq !== this.loadSeq || !this.htmlPlaybackRequested || this.directAudio.paused) return;
      this.isPlaying = true;
      this.callbacks.onPlayStateChange(true);
      this.startTicking();
      this.updateMediaSessionState();
    } catch {
      if (seq !== this.loadSeq) return;
      this.isPlaying = false;
      this.callbacks.onPlayStateChange(false);
    }
  }

  private connectHtmlToWebAudio(audio: HTMLAudioElement): void {
    const ctx = this.ensureContext();
    if (!this.htmlMediaNode) {
      try {
        this.htmlMediaNode = ctx.createMediaElementSource(audio);
        this.htmlDeckGain = ctx.createGain();
        this.htmlDeckGain.gain.value = 1;
        this.htmlMediaNode.connect(this.htmlDeckGain);
        this.htmlDeckGain.connect(this.eqFilters[0]);
      } catch {
        // Fallback: direct audio element output
      }
    }
  }

  private fadeOutActiveSynth(fadeSec: number): void {
    const oldSrc = this.activeSource;
    const oldGain = this.activeDeckGain;
    this.activeSource = null;
    this.activeDeckGain = null;
    if (!oldSrc || !oldGain || !this.ctx) return;

    const now = this.ctx.currentTime;
    const dur = Math.max(0.03, fadeSec);
    try {
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + dur);
      oldSrc.stop(now + dur + 0.04);
      window.setTimeout(() => {
        try {
          oldSrc.disconnect();
          oldGain.disconnect();
        } catch {
          // ignore
        }
      }, (dur + 0.1) * 1000);
    } catch {
      // ignore
    }
  }

  private fadeOutHtmlAudio(fadeSec: number): void {
    this.directAudio?.pause();
    if (!this.htmlAudio) return;
    if (this.htmlDeckGain && this.ctx && fadeSec > 0.05 && !this.htmlAudio.paused) {
      const now = this.ctx.currentTime;
      this.htmlDeckGain.gain.cancelScheduledValues(now);
      this.htmlDeckGain.gain.setValueAtTime(this.htmlDeckGain.gain.value, now);
      this.htmlDeckGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      const audioRef = this.htmlAudio;
      window.setTimeout(() => {
        if (!isHtmlSource(this.currentTrack?.source)) {
          audioRef.pause();
        }
      }, fadeSec * 1000);
    } else {
      this.htmlAudio.pause();
    }
  }

  private startTicking(): void {
    if (this.tickTimer !== null) return;
    this.tickTimer = window.setInterval(() => {
      if (!this.isPlaying || !this.currentTrack) return;
      if (this.currentTrack.source === 'synth' && this.ctx) {
        this.currentTime = this.synthOffset + (this.ctx.currentTime - this.synthStartedAt);
        if (this.currentTime >= this.duration && this.duration > 0) {
          this.currentTime = this.duration;
          this.emitTime();
          this.finishTrack();
          return;
        }
        this.emitTime();
      } else if (isHtmlSource(this.currentTrack.source)) {
        const el = this.usingDirectFallback ? this.directAudio : this.htmlAudio;
        if (el) {
          this.currentTime = el.currentTime || 0;
          this.emitTime();
        }
      }
    }, 100);
  }

  private stopTicking(): void {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private emitTime(): void {
    const snap = { currentTime: this.currentTime, duration: this.duration };
    this.timeListeners.forEach((fn) => fn(snap));
  }

  subscribeTime(listener: TimeListener): () => void {
    this.timeListeners.add(listener);
    listener({ currentTime: this.currentTime, duration: this.duration });
    return () => this.timeListeners.delete(listener);
  }

  getTime(): PlaybackTimeSnapshot {
    return { currentTime: this.currentTime, duration: this.duration };
  }

  setYouTubeContainer(el: HTMLElement | null): void {
    this.ytBridge.setContainer(el);
  }

  getAnalyser(): AnalyserNode | null {
    return this.currentTrack?.source === 'soundcloud' ||
      this.currentTrack?.source === 'youtube' ||
      this.usingDirectFallback
      ? null
      : this.analyser;
  }

  isSoundCloudActive(): boolean {
    return this.currentTrack?.source === 'soundcloud' || this.currentTrack?.source === 'youtube';
  }

  async loadTrack(track: Track, autoplay = true, startAt = 0, useCrossfade = true): Promise<void> {
    const seq = ++this.loadSeq;
    const prevSource = this.currentTrack?.source;
    const fade = useCrossfade && this.isPlaying ? Math.min(this.crossfade, 6) : 0.04;

    if (track.source === 'youtube' && isMobilePlayback() && document.hidden) autoplay = false;
    if (track.source === 'youtube') this.android.stop();
    if (this.songUrl && track.audioUrl !== this.songUrl) {
      URL.revokeObjectURL(this.songUrl);
      this.songUrl = undefined;
    }
    if (autoplay) enablePlaybackAudioSession();
    this.usingDirectFallback = false;
    this.htmlPlaybackRequested = autoplay && isHtmlSource(track.source);
    this.currentTrack = track;
    this.callbacks.onEqAvailable(track.source === 'synth' || (isHtmlSource(track.source) && !this.directHtmlOnly));
    this.currentTime = Math.max(0, startAt);
    this.duration = track.duration || 180;
    this.emitTime();
    this.updateMediaSessionMetadata(track);

    if (prevSource === 'soundcloud' && track.source !== 'soundcloud') {
      this.scBridge.stop();
    }
    if (prevSource === 'youtube' && track.source !== 'youtube') {
      this.ytBridge.stop();
    }

    if (track.source === 'youtube') {
      this.fadeOutActiveSynth(0.2);
      this.fadeOutHtmlAudio(0.2);
      this.stopTicking();
      this.ytBridge.setVolume(this.muted ? 0 : this.volume);
      if (track.youtubeId) {
        this.isPlaying = autoplay;
        this.callbacks.onPlayStateChange(autoplay);
        await this.ytBridge.playVideo(track.youtubeId, autoplay, startAt);
      }
      this.updateMediaSessionState();
      return;
    }

    if (track.source === 'soundcloud') {
      this.fadeOutActiveSynth(0.2);
      this.fadeOutHtmlAudio(0.2);
      this.stopTicking();
      this.scBridge.setVolume(this.muted ? 0 : this.volume);
      if (track.soundcloudUrl) {
        this.isPlaying = autoplay;
        this.callbacks.onPlayStateChange(autoplay);
        await this.scBridge.playUrl(track.soundcloudUrl, autoplay);
      }
      this.updateMediaSessionState();
      return;
    }

    this.directAudio?.pause();

    // Native Android keeps Web Audio alive with its media service. Avoid
    // loading a large generated WAV through the embedded Android WebView.
    if (track.source === 'synth' && track.synth && isMobilePlayback() && !this.android.connected) {
      this.htmlAudio?.pause();
      this.isPlaying = false;
      this.stopTicking();
      this.callbacks.onPlayStateChange(false);
      if (!autoplay) return;
      this.htmlPlaybackRequested = true;
      try {
        const decoder = !this.directHtmlOnly ? this.ensureContext() : undefined;
        const loop = await renderTrackLoop(track.id, track.synth, decoder);
        if (seq !== this.loadSeq || !this.htmlPlaybackRequested) return;
        this.songUrl = URL.createObjectURL(mobileSong(loop, this.duration));
        // The UI keeps the original track. Internally the standard media deck
        // owns seek, pause, queue advancement, and system media controls.
        track = { ...track, source: 'stream', audioUrl: this.songUrl };
        this.currentTrack = track;
      } catch {
        if (seq === this.loadSeq) this.callbacks.onError('Lagu bawaan tidak bisa dimuat.');
        return;
      }
    }

    if (isHtmlSource(track.source)) {
      this.fadeOutActiveSynth(fade);
      if (!track.audioUrl) return;
      const audio = this.ensureHtmlAudio();
      if (!this.directHtmlOnly) {
        this.connectHtmlToWebAudio(audio);
      }
      this.callbacks.onEqAvailable(!this.directHtmlOnly && Boolean(this.htmlMediaNode));
      // Priming an idle preview must not start a download or autoplay a fallback.
      this.switchingHtml = true;
      audio.preload = autoplay ? 'metadata' : 'none';
      audio.src = track.audioUrl;
      if (startAt > 0) audio.currentTime = startAt;
      this.switchingHtml = false;
      if (this.htmlDeckGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.htmlDeckGain.gain.cancelScheduledValues(now);
        this.htmlDeckGain.gain.setValueAtTime(fade > 0.1 ? 0.0001 : 1, now);
        if (fade > 0.1) {
          this.htmlDeckGain.gain.linearRampToValueAtTime(1, now + fade);
        }
      } else {
        audio.volume = this.muted ? 0 : this.volume;
      }
      if (autoplay) {
        try {
          await audio.play();
          if (seq !== this.loadSeq || !this.htmlPlaybackRequested || audio.paused || this.usingDirectFallback) return;
          this.isPlaying = true;
          this.callbacks.onPlayStateChange(true);
          this.startTicking();
        } catch {
          if (seq !== this.loadSeq || this.usingDirectFallback) return;
          this.isPlaying = false;
          this.callbacks.onPlayStateChange(false);
        }
      } else {
        audio.pause();
        this.isPlaying = false;
        this.callbacks.onPlayStateChange(false);
      }
      this.updateMediaSessionState();
      return;
    }

    // Built-in offline Web Audio synth track
    this.fadeOutHtmlAudio(fade);
    if (!track.synth) return;
    if (!autoplay) {
      this.fadeOutActiveSynth(0.05);
      this.synthOffset = startAt;
      this.isPlaying = false;
      this.callbacks.onPlayStateChange(false);
      this.stopTicking();
      return;
    }

    const ctx = this.ensureContext();
    const buffer = await renderTrackLoop(track.id, track.synth, this.android.connected ? ctx : undefined);
    if (seq !== this.loadSeq) return;

    this.fadeOutActiveSynth(fade);
    this.startSynthBuffer(ctx, buffer, startAt, fade);
    this.isPlaying = true;
    this.callbacks.onPlayStateChange(true);
    this.startTicking();
    this.updateMediaSessionState();
  }

  private startSynthBuffer(ctx: AudioContext, buffer: AudioBuffer, offsetSec: number, fadeInSec: number): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    this.synthLoopDuration = buffer.duration;
    const loopPos = buffer.duration > 0 ? offsetSec % buffer.duration : 0;

    const deckGain = ctx.createGain();
    const now = ctx.currentTime;
    const dur = Math.max(0.025, fadeInSec);
    deckGain.gain.setValueAtTime(0.0001, now);
    deckGain.gain.linearRampToValueAtTime(1, now + dur);

    src.connect(deckGain);
    deckGain.connect(this.eqFilters[0]);
    src.start(now, loopPos);

    this.activeSource = src;
    this.activeDeckGain = deckGain;
    this.synthOffset = offsetSec;
    this.synthStartedAt = now;
  }

  async play(): Promise<void> {
    if (!this.currentTrack) return;
    if (this.isPlaying) return;
    if (this.currentTrack.source === 'youtube' && isMobilePlayback() && document.hidden) return;
    enablePlaybackAudioSession();
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {});

    if (this.currentTrack.source === 'youtube') {
      this.ytBridge.play();
      this.isPlaying = true;
      this.callbacks.onPlayStateChange(true);
      return;
    }

    if (this.currentTrack.source === 'soundcloud') {
      this.scBridge.play();
      this.isPlaying = true;
      this.callbacks.onPlayStateChange(true);
      return;
    }

    if (isHtmlSource(this.currentTrack.source)) {
      const el = this.usingDirectFallback ? this.directAudio : this.htmlAudio;
      if (!this.usingDirectFallback && !this.directHtmlOnly) this.ensureContext();
      if (el && el.src && !el.error) {
        const seq = this.loadSeq;
        this.htmlPlaybackRequested = true;
        try {
          await el.play();
        } catch {
          return;
        }
        if (seq !== this.loadSeq || !this.htmlPlaybackRequested) return;
        this.isPlaying = true;
        this.callbacks.onPlayStateChange(true);
        this.startTicking();
      } else {
        await this.loadTrack(this.currentTrack, true, this.currentTime, false);
      }
      this.updateMediaSessionState();
      return;
    }

    await this.loadTrack(this.currentTrack, true, this.currentTime, false);
  }

  pause(): void {
    this.htmlPlaybackRequested = false;
    if (!this.isPlaying) {
      this.htmlAudio?.pause();
      this.directAudio?.pause();
      return;
    }
    if (this.currentTrack?.source === 'youtube') {
      this.ytBridge.pause();
    } else if (this.currentTrack?.source === 'soundcloud') {
      this.scBridge.pause();
    } else if (isHtmlSource(this.currentTrack?.source)) {
      this.htmlAudio?.pause();
      this.directAudio?.pause();
    } else if (this.currentTrack?.source === 'synth') {
      if (this.ctx) {
        this.currentTime = this.synthOffset + (this.ctx.currentTime - this.synthStartedAt);
        this.synthOffset = this.currentTime;
      }
      this.fadeOutActiveSynth(0.04);
    }
    this.isPlaying = false;
    this.stopTicking();
    this.callbacks.onPlayStateChange(false);
    this.emitTime();
    this.updateMediaSessionState();
  }

  async seek(seconds: number): Promise<void> {
    if (!this.currentTrack) return;
    const target = Math.max(0, Math.min(this.duration || seconds, seconds));
    this.currentTime = target;
    this.synthOffset = target;
    this.emitTime();

    if (this.currentTrack.source === 'youtube') {
      this.ytBridge.seek(target);
    } else if (this.currentTrack.source === 'soundcloud') {
      this.scBridge.seek(target);
    } else if (isHtmlSource(this.currentTrack.source)) {
      const el = this.usingDirectFallback ? this.directAudio : this.htmlAudio;
      if (el) el.currentTime = target;
    } else if (this.currentTrack.source === 'synth' && this.isPlaying) {
      await this.loadTrack(this.currentTrack, true, target, false);
    }
    this.updateMediaSessionState();
  }

  setVolume(vol: number, muted = this.muted): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    const effective = this.muted ? 0 : this.volume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.02);
    }
    if (this.htmlAudio && !this.htmlMediaNode) {
      this.htmlAudio.volume = effective;
    }
    if (this.directAudio) {
      this.directAudio.volume = effective;
    }
    this.scBridge.setVolume(effective);
    this.ytBridge.setVolume(effective);
  }

  setEqualizer(enabled: boolean, gains: [number, number, number, number, number]): void {
    this.eqEnabled = enabled;
    this.eqGains = gains;
    if (!this.ctx || this.eqFilters.length === 0) return;
    const now = this.ctx.currentTime;
    this.eqFilters.forEach((filter, i) => {
      const target = enabled ? gains[i] : 0;
      filter.gain.cancelScheduledValues(now);
      filter.gain.setTargetAtTime(target, now, 0.012);
    });
  }

  setCrossfade(seconds: number): void {
    this.crossfade = Math.max(0, Math.min(12, seconds));
  }

  private mediaAction(action: string, seconds?: number) {
    switch (action) {
      case 'play': void this.play(); break;
      case 'pause': this.pause(); break;
      case 'stop': this.pause(); this.android.stop(); break;
      case 'previoustrack': this.callbacks.onPrev(); break;
      case 'nexttrack': this.callbacks.onNext(); break;
      case 'seekto': if (seconds !== undefined) void this.seek(seconds); break;
      case 'seekbackward': void this.seek(this.currentTime - (seconds || 10)); break;
      case 'seekforward': void this.seek(this.currentTime + (seconds || 10)); break;
    }
  }

  private setupMediaSessionHandlers(clear = false): void {
    if (!navigator.mediaSession) return;
    const actions: MediaSessionAction[] = [
      'play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekto', 'seekbackward', 'seekforward',
    ];
    for (const action of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, clear ? null :
          details => this.mediaAction(action, details.seekTime ?? details.seekOffset));
      } catch { /* WebViews support different subsets of the controls. */ }
    }
  }

  private updateMediaSessionMetadata(track: Track): void {
    if (track.id === this.currentTrack?.id) this.currentTrack = track;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
      return;
    }
    try {
      const artworkUrl = track.cover.startsWith('http')
        ? track.cover
        : new URL(track.cover, window.location.href).href;
      const artworkType = inferImageMime(artworkUrl);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'Blackmamer Music',
        artwork: [artworkType ? { src: artworkUrl, sizes: '512x512', type: artworkType } : { src: artworkUrl }],
      });
    } catch {
      // ignore
    }
  }

  private updateMediaSessionState(): void {
    this.android.sync(this.currentTrack, this.isPlaying, this.currentTime, this.duration);
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = this.isPlaying ? 'playing' : 'paused';
      if (
        typeof navigator.mediaSession.setPositionState === 'function' &&
        Number.isFinite(this.duration) &&
        this.duration > 0
      ) {
        const position = Math.max(0, Math.min(this.duration, this.currentTime || 0));
        navigator.mediaSession.setPositionState({
          duration: this.duration,
          playbackRate: 1,
          position,
        });
      }
    } catch {
      // ignore
    }
  }

  dispose(): void {
    this.loadSeq++;
    this.htmlPlaybackRequested = false;
    this.android.dispose();
    this.setupMediaSessionHandlers(true);
    if (this.songUrl) URL.revokeObjectURL(this.songUrl);
    if (this.onVisibilityChange && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.onVisibilityChange = null;
    }
    this.stopTicking();
    this.fadeOutActiveSynth(0.01);
    this.htmlAudio?.pause();
    this.htmlAudio?.remove();
    this.directAudio?.pause();
    this.directAudio?.remove();
    this.scBridge.dispose();
    this.ytBridge.dispose();
    void this.ctx?.close();
    this.ctx = null;
  }
}
