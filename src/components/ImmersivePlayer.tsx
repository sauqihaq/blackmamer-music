import React, { useEffect, useRef, useState } from 'react';
import { m } from 'framer-motion';
import {
  ChevronDown,
  Cloud,
  ListMusic,
  MessageSquareQuote,
  Minus,
  Pause,
  Play,
  PlaySquare,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useVolume, useLyricIndex, usePlaybackTime, usePlayer } from '../context/PlayerContext';
import { isTauri, windowClose, windowMinimize, windowToggleMaximize } from '../services/platform';
import { formatTime } from '../utils/format';
import { GlassCircleButton } from './GlassButton';
import { HeartBurstButton } from './HeartBurstButton';
import { WaveformVisualizer } from './WaveformVisualizer';

const ImmersiveSeek: React.FC = () => {
  const { seek } = usePlayer();
  const { currentTime, duration } = usePlaybackTime();
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex w-full items-center gap-3">
      <span className="w-9 text-right text-xs font-medium text-white/80 tabular-nums">
        {formatTime(currentTime)}
      </span>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.5}
        value={Math.min(currentTime, duration || 1)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Seek"
        style={{ '--pct': `${pct}%` } as React.CSSProperties}
        className="glass-range flex-1"
      />
      <span className="w-9 text-xs font-medium text-white/80 tabular-nums">
        {formatTime(duration)}
      </span>
    </div>
  );
};

const ImmersiveLyrics: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => {
  const { currentTrack, seek } = usePlayer();
  const lyrics = currentTrack?.lyrics;
  const activeIdx = useLyricIndex(lyrics);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIdx, currentTrack?.id]);

  if (!lyrics || lyrics.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-white/65">
        No synced lyrics for this track.
      </div>
    );
  }

  return (
    <div className="glass-scroll flex h-full flex-col gap-6 overflow-y-auto px-6 py-16 md:gap-8 md:px-10 md:py-24">
      {lyrics.map((line, i) => {
        const dist = Math.abs(i - activeIdx);
        const isActive = i === activeIdx;
        const opacity = isActive ? 1 : Math.max(0.28, 0.62 - dist * 0.14);
        return (
          <button
            key={`${line.time}-${i}`}
            ref={isActive ? activeRef : null}
            type="button"
            onClick={() => seek(line.time)}
            style={{
              opacity,
            }}
            className={`cursor-pointer text-left leading-tight transition-[opacity,scale,color] duration-300 hover:opacity-100 ${
              isActive
                ? mobile
                  ? 'text-glass-shadow text-2xl font-bold text-white'
                  : 'text-glass-shadow text-3xl font-bold text-white xl:text-[34px]'
                : mobile
                ? 'text-lg font-semibold text-white/90'
                : 'text-2xl font-semibold text-white/90 xl:text-[26px]'
            }`}
          >
            {line.text}
          </button>
        );
      })}
    </div>
  );
};

export const ImmersivePlayer: React.FC = () => {
  const {
    getTime,
    showToast,
    immersive,
    setImmersive,
    currentTrack,
    isPlaying,
    togglePlay,
    nextTrack,
    prevTrack,
    shuffle,
    toggleShuffle,
    repeat,
    cycleRepeat,
    isLiked,
    toggleLike,
    eqOpen,
    setEqOpen,
    setRightOpen,
    setRightTab,
    setShareTrack,
  } = usePlayer();
  const [mobileLyrics, setMobileLyrics] = useState(false);

  const { volume, muted, setVolume, toggleMute } = useVolume();
  if (!immersive || !currentTrack) return null;

  const effVol = muted ? 0 : volume;
  const nativeWin = isTauri();

  return (
    <m.div
      initial={{ opacity: 0, y: 28, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 28, scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="pt-safe pb-safe fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#050608]/25"
    >
      {/* Top Bar */}
      <div
        data-tauri-drag-region
        className="flex h-16 shrink-0 items-center justify-between px-4 md:px-7"
      >
        <div className="flex items-center gap-3.5">
          <GlassCircleButton
            size="md"
            label="Collapse player"
            onClick={() => setImmersive(false)}
          >
            <ChevronDown size={18} />
          </GlassCircleButton>
          <img
            src="/brand/blackmamer-logo.webp"
            alt="Blackmamer Music"
            className="hidden h-10 w-auto object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] sm:block"
          />
          <div className="hidden h-7 w-px bg-white/30 sm:block" />
          <div className="hidden sm:block">
            <p className="text-glass-shadow text-sm font-bold leading-tight text-white">
              Blackmamer Music
            </p>
            <p className="text-glass-shadow text-[10px] font-medium tracking-[0.16em] text-white/80 uppercase">
              Now Playing
            </p>
          </div>
        </div>

        <span className="text-glass-shadow text-xs font-bold tracking-[0.18em] text-white/90 uppercase sm:hidden">
          {currentTrack.source === 'youtube' ? null : mobileLyrics ? 'Lyrics' : 'Now Playing'}
        </span>

        <div className="flex items-center gap-1.5">
          {currentTrack.source === 'youtube' && currentTrack.youtubeId && (
            <a
              href={'https://www.youtube.com/watch?v=' + encodeURIComponent(currentTrack.youtubeId)}
              className="glass-card inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-white"
              rel="noopener noreferrer"
              target="_blank"
              onClick={event => {
                const link = new URL(event.currentTarget.href);
                link.searchParams.set('t', Math.max(0, Math.floor(getTime().currentTime)) + 's');
                if (isPlaying) togglePlay();
                if (isTauri()) {
                  event.preventDefault();
                  void import('@tauri-apps/plugin-opener').then(({openUrl}) => openUrl(link.href))
                    .catch(() => showToast('YouTube tidak bisa dibuka. Tekan Play untuk lanjut di sini.', 'error'));
                } else {
                  event.currentTarget.href = link.href;
                }
              }}
            >
              <PlaySquare size={16}/>
              <span>Lanjut di YouTube<small className="mt-0.5 block text-[10px] font-medium text-white/80">Layar mati dengan Premium</small></span>
            </a>
          )}
          {nativeWin ? (
            <>
              <button
                type="button"
                aria-label="Minimize"
                onClick={() => void windowMinimize()}
                className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 hover:bg-white/15 md:inline-flex"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                aria-label="Maximize"
                onClick={() => void windowToggleMaximize()}
                className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 hover:bg-white/15 md:inline-flex"
              >
                <Square size={11} />
              </button>
              <button
                type="button"
                aria-label="Close"
                onClick={() => void windowClose()}
                className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 hover:bg-red-500/80 md:inline-flex"
              >
                <X size={14} />
              </button>
            </>
          ) : (
            currentTrack.source !== 'youtube' && <div className="w-9 sm:hidden" />
          )}
        </div>
      </div>

      {/* Desktop Split Showcase (matches approved mockup) */}
      <div className="mx-auto hidden min-h-0 w-full max-w-[1320px] flex-1 items-stretch justify-between gap-10 px-10 py-4 md:flex">
        {/* Left: Album Art + Title + Waveform */}
        <div className="glass-panel flex w-[370px] shrink-0 flex-col justify-between rounded-[28px] p-6 xl:w-[400px]">
          <div className="aspect-square w-full overflow-hidden rounded-[20px] border border-white/35 shadow-[0_18px_40px_rgba(0,0,0,0.48)]">
            <img
              src={currentTrack.cover}
              alt={currentTrack.title}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="mt-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-glass-shadow truncate text-2xl font-bold text-white">
                {currentTrack.title}
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-white/80">
                {currentTrack.source === 'youtube' && (
                  <PlaySquare size={13} className="shrink-0 text-red-400" />
                )}
                {currentTrack.source === 'soundcloud' && (
                  <Cloud size={13} className="shrink-0 text-orange-300" />
                )}
                <span className="truncate">
                  {currentTrack.artist} • {currentTrack.album}
                </span>
              </p>
            </div>
            <HeartBurstButton
              liked={isLiked(currentTrack.id)}
              onToggle={() => toggleLike(currentTrack.id)}
              size="lg"
              activeStyle="white"
            />
          </div>
          <div className="mt-4">
            <WaveformVisualizer bars={44} height={42} />
          </div>
        </div>

        {/* Right: Synced Lyrics Card */}
        <div className="glass-panel min-h-0 flex-1 overflow-hidden rounded-[28px] [mask-image:linear-gradient(180deg,black_88%,transparent)]">
          <ImmersiveLyrics />
        </div>
      </div>

      {/* Desktop Bottom Control Dock */}
      <div className="hidden shrink-0 justify-center px-6 pt-3 pb-6 md:flex">
        <div className="glass-panel-strong flex w-full max-w-[840px] flex-col gap-3 rounded-[34px] px-8 py-4">
          <ImmersiveSeek />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <GlassCircleButton
                size="md"
                active={eqOpen}
                label="Equalizer"
                onClick={() => setEqOpen(!eqOpen)}
              >
                <SlidersHorizontal size={15} />
              </GlassCircleButton>
              <HeartBurstButton
                liked={isLiked(currentTrack.id)}
                onToggle={() => toggleLike(currentTrack.id)}
                size="md"
              />
              <GlassCircleButton
                size="md"
                label="Bagikan lagu"
                onClick={() => setShareTrack(currentTrack)}
              >
                <Share2 size={15} />
              </GlassCircleButton>
            </div>

            <div className="flex items-center gap-3">
              <GlassCircleButton size="md" active={shuffle} label="Shuffle" onClick={toggleShuffle}>
                <Shuffle size={15} />
              </GlassCircleButton>
              <GlassCircleButton size="md" label="Previous" onClick={prevTrack} className="h-10 w-10">
                <SkipBack size={16} className="fill-current" />
              </GlassCircleButton>
              <GlassCircleButton
                size="xl"
                active
                label={isPlaying ? 'Pause' : 'Play'}
                onClick={togglePlay}
              >
                {isPlaying ? (
                  <Pause size={22} className="fill-[#090a0d] text-[#090a0d]" />
                ) : (
                  <Play size={22} className="ml-0.5 fill-[#090a0d] text-[#090a0d]" />
                )}
              </GlassCircleButton>
              <GlassCircleButton size="md" label="Next" onClick={nextTrack} className="h-10 w-10">
                <SkipForward size={16} className="fill-current" />
              </GlassCircleButton>
              <GlassCircleButton
                size="md"
                active={repeat !== 'off'}
                label={`Repeat: ${repeat}`}
                onClick={cycleRepeat}
              >
                {repeat === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
              </GlassCircleButton>
            </div>

            <div className="flex items-center gap-2.5">
              <GlassCircleButton
                size="md"
                label="Open Queue"
                onClick={() => {
                  setRightTab('queue');
                  setRightOpen(true);
                  setImmersive(false);
                }}
              >
                <ListMusic size={15} />
              </GlassCircleButton>
              <button
                type="button"
                aria-label={muted ? 'Unmute' : 'Mute'}
                onClick={toggleMute}
                className="cursor-pointer text-white/85 hover:text-white"
              >
                {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={effVol}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Volume"
                style={{ '--pct': `${effVol * 100}%` } as React.CSSProperties}
                className="glass-range w-20"
              />
              <GlassCircleButton size="md" active label="Lyrics" onClick={() => {}}>
                <MessageSquareQuote size={15} />
              </GlassCircleButton>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Now Playing / Synced Lyrics */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-5 md:hidden">
        {mobileLyrics ? (
          <>
            <div className="glass-panel mb-3 flex items-center gap-3 rounded-[22px] p-2.5">
              <img
                src={currentTrack.cover}
                alt={currentTrack.title}
                className="h-11 w-11 rounded-xl border border-white/25 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{currentTrack.title}</p>
                <p className="truncate text-xs text-white/75">{currentTrack.artist}</p>
              </div>
              <GlassCircleButton size="sm" label="Close lyrics" onClick={() => setMobileLyrics(false)}>
                <X size={14} />
              </GlassCircleButton>
            </div>
            <div className="glass-panel mb-3 min-h-0 flex-1 overflow-hidden rounded-[26px]">
              <ImmersiveLyrics mobile />
            </div>
            <div className="glass-panel-strong flex flex-col gap-3 rounded-[26px] px-5 py-3.5">
              <ImmersiveSeek />
              <div className="flex items-center justify-center gap-6">
                <GlassCircleButton size="md" label="Previous" onClick={prevTrack}>
                  <SkipBack size={16} className="fill-current" />
                </GlassCircleButton>
                <GlassCircleButton size="lg" active label={isPlaying ? 'Pause' : 'Play'} onClick={togglePlay} className="h-12 w-12">
                  {isPlaying ? (
                    <Pause size={19} className="fill-[#090a0d] text-[#090a0d]" />
                  ) : (
                    <Play size={19} className="ml-0.5 fill-[#090a0d] text-[#090a0d]" />
                  )}
                </GlassCircleButton>
                <GlassCircleButton size="md" label="Next" onClick={nextTrack}>
                  <SkipForward size={16} className="fill-current" />
                </GlassCircleButton>
              </div>
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-4">
            <div className="mx-auto aspect-square w-full max-w-[320px] shrink overflow-hidden rounded-[24px] border border-white/35 shadow-[0_18px_40px_rgba(0,0,0,0.48)]">
              <img
                src={currentTrack.cover}
                alt={currentTrack.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="glass-panel-strong flex flex-col gap-4 rounded-[28px] p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-bold text-white">{currentTrack.title}</h2>
                  <p className="truncate text-xs text-white/80">{currentTrack.artist}</p>
                </div>
                <HeartBurstButton
                  liked={isLiked(currentTrack.id)}
                  onToggle={() => toggleLike(currentTrack.id)}
                  size="md"
                  activeStyle="white"
                />
              </div>
              <WaveformVisualizer bars={36} height={34} />
              <ImmersiveSeek />
              <div className="flex items-center justify-between px-1">
                <GlassCircleButton size="md" active={shuffle} label="Shuffle" onClick={toggleShuffle}>
                  <Shuffle size={15} />
                </GlassCircleButton>
                <GlassCircleButton size="md" label="Previous" onClick={prevTrack} className="h-11 w-11">
                  <SkipBack size={17} className="fill-current" />
                </GlassCircleButton>
                <GlassCircleButton size="xl" active label={isPlaying ? 'Pause' : 'Play'} onClick={togglePlay}>
                  {isPlaying ? (
                    <Pause size={24} className="fill-[#090a0d] text-[#090a0d]" />
                  ) : (
                    <Play size={24} className="ml-0.5 fill-[#090a0d] text-[#090a0d]" />
                  )}
                </GlassCircleButton>
                <GlassCircleButton size="md" label="Next" onClick={nextTrack} className="h-11 w-11">
                  <SkipForward size={17} className="fill-current" />
                </GlassCircleButton>
                <GlassCircleButton size="md" active={repeat !== 'off'} label="Repeat" onClick={cycleRepeat}>
                  {repeat === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
                </GlassCircleButton>
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setMobileLyrics(true)}
                  className="glass-card inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
                >
                  <MessageSquareQuote size={14} /> Lyrics
                </button>
                <div className="flex items-center gap-2">
                  <GlassCircleButton
                    size="md"
                    label="Bagikan lagu"
                    onClick={() => setShareTrack(currentTrack)}
                  >
                    <Share2 size={15} />
                  </GlassCircleButton>
                  <GlassCircleButton size="md" active={eqOpen} label="Equalizer" onClick={() => setEqOpen(!eqOpen)}>
                    <SlidersHorizontal size={15} />
                  </GlassCircleButton>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </m.div>
  );
};
