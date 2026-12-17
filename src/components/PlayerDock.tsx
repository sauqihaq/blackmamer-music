import React from 'react';
import {
  Cloud,
  Maximize2,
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
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useVolume, usePlaybackTime, usePlayer } from '../context/PlayerContext';
import { formatTime } from '../utils/format';
import { GlassCircleButton } from './GlassButton';
import { HeartBurstButton } from './HeartBurstButton';

const DockSeekBar: React.FC = () => {
  const { seek } = usePlayer();
  const { currentTime, duration } = usePlaybackTime();
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex w-full max-w-[460px] items-center gap-2.5">
      <span className="w-9 text-right text-[11px] font-medium text-white/75 tabular-nums">
        {formatTime(currentTime)}
      </span>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.5}
        value={Math.min(currentTime, duration || 1)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Seek track"
        style={{ '--pct': `${pct}%` } as React.CSSProperties}
        className="glass-range flex-1"
      />
      <span className="w-9 text-[11px] font-medium text-white/75 tabular-nums">
        {formatTime(duration)}
      </span>
    </div>
  );
};

export const PlayerDock: React.FC = () => {
  const {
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
    setImmersive,
    setShareTrack,
  } = usePlayer();

  const { volume, muted, setVolume, toggleMute } = useVolume();
  if (!currentTrack) return null;

  const effVol = muted ? 0 : volume;

  return (
    <footer className="glass-panel-strong relative z-30 mx-3 mb-3 hidden h-[76px] shrink-0 items-center justify-between rounded-[24px] px-3.5 md:flex">
      {/* Left: Track Info */}
      <div className="flex w-[200px] min-w-0 items-center gap-2.5 lg:w-[270px]">
        <button
          type="button"
          onClick={() => setImmersive(true)}
          className="group relative h-[52px] w-[52px] shrink-0 cursor-pointer overflow-hidden rounded-[13px] border border-white/30 shadow-md"
          title="Open Full-Screen Player"
        >
          <img
            src={currentTrack.cover}
            alt={currentTrack.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        </button>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setImmersive(true)}
            className="block max-w-full cursor-pointer truncate text-left text-[13.5px] font-semibold text-white hover:underline"
          >
            {currentTrack.title}
          </button>
          <p className="flex items-center gap-1 truncate text-[11.5px] text-white/70">
            {currentTrack.source === 'youtube' && (
              <PlaySquare size={11} className="shrink-0 text-red-400" />
            )}
            {currentTrack.source === 'soundcloud' && (
              <Cloud size={11} className="shrink-0 text-orange-300" />
            )}
            <span className="truncate">{currentTrack.artist}</span>
          </p>
        </div>
        <HeartBurstButton
          liked={isLiked(currentTrack.id)}
          onToggle={() => toggleLike(currentTrack.id)}
          size="sm"
        />
      </div>

      {/* Center: Transport + Seek */}
      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-4">
        <div className="flex items-center gap-2.5">
          <GlassCircleButton
            size="sm"
            active={shuffle}
            label="Shuffle"
            onClick={toggleShuffle}
            className="h-[30px] w-[30px]"
          >
            <Shuffle size={13} />
          </GlassCircleButton>
          <GlassCircleButton size="sm" label="Previous track" onClick={prevTrack}>
            <SkipBack size={14} className="fill-current" />
          </GlassCircleButton>
          <GlassCircleButton
            size="lg"
            active
            label={isPlaying ? 'Pause' : 'Play'}
            onClick={togglePlay}
            className="h-10 w-10"
          >
            {isPlaying ? (
              <Pause size={17} className="fill-[#090a0d] text-[#090a0d]" />
            ) : (
              <Play size={17} className="ml-0.5 fill-[#090a0d] text-[#090a0d]" />
            )}
          </GlassCircleButton>
          <GlassCircleButton size="sm" label="Next track" onClick={nextTrack}>
            <SkipForward size={14} className="fill-current" />
          </GlassCircleButton>
          <GlassCircleButton
            size="sm"
            active={repeat !== 'off'}
            label={`Repeat: ${repeat}`}
            onClick={cycleRepeat}
            className="h-[30px] w-[30px]"
          >
            {repeat === 'one' ? <Repeat1 size={13} /> : <Repeat size={13} />}
          </GlassCircleButton>
        </div>
        <DockSeekBar />
      </div>

      {/* Right: Share, EQ, Volume, Fullscreen */}
      <div className="flex w-[210px] items-center justify-end gap-2 lg:w-[270px]">
        <GlassCircleButton
          size="sm"
          label="Bagikan lagu"
          onClick={() => setShareTrack(currentTrack)}
        >
          <Share2 size={14} />
        </GlassCircleButton>
        <GlassCircleButton
          size="sm"
          active={eqOpen}
          label="Equalizer & Crossfade"
          onClick={() => setEqOpen(!eqOpen)}
        >
          <SlidersHorizontal size={14} />
        </GlassCircleButton>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={muted ? 'Unmute' : 'Mute'}
            onClick={toggleMute}
            className="cursor-pointer rounded-full p-1 text-white/85 transition hover:text-white"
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
            className="glass-range w-20 lg:w-24"
          />
        </div>

        <GlassCircleButton
          size="sm"
          label="Full-Screen Immersive Mode"
          onClick={() => setImmersive(true)}
        >
          <Maximize2 size={14} />
        </GlassCircleButton>
      </div>
    </footer>
  );
};
