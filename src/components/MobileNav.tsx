import React from 'react';
import { m } from 'framer-motion';
import { Coffee, Home, Library, Pause, Play, Search, Settings } from 'lucide-react';
import { usePlaybackTime, usePlayer } from '../context/PlayerContext';
import type { AppView } from '../types/music';
import { GlassCircleButton } from './GlassButton';

const MiniProgressLine: React.FC = () => {
  const { currentTime, duration } = usePlaybackTime();
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  return (
    <div className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-white/20">
      <div className="h-full origin-left rounded-full bg-white transition-transform duration-150 ease-linear" style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
};

export const MobileHeader: React.FC = () => {
  const { setView } = usePlayer();
  return (
    <header className="pt-safe relative z-20 flex shrink-0 items-center justify-between px-4 pb-2 md:hidden">
      <button
        type="button"
        onClick={() => setView('home')}
        className="flex flex-col items-start pt-2"
      >
        <img
          src="/brand/blackmamer-logo.webp"
          alt="Blackmamer Music"
          className="h-10 w-auto object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]"
        />
        <span className="text-glass-shadow -mt-0.5 pl-0.5 text-[11px] font-semibold text-white/95">
          Blackmamer Music
        </span>
      </button>
      <div className="flex items-center gap-2 pt-2">
        <GlassCircleButton size="md" label="Search" onClick={() => setView('search')}>
          <Search size={16} />
        </GlassCircleButton>
        <GlassCircleButton size="md" label="Settings" onClick={() => setView('settings')}>
          <Settings size={16} />
        </GlassCircleButton>
      </div>
    </header>
  );
};

const TABS: Array<{ id: AppView; label: string; icon: React.ElementType }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'support', label: 'Support', icon: Coffee },
];

export const MobileBottomNav: React.FC = () => {
  const { view, setView, currentTrack, isPlaying, togglePlay, nextTrack, prevTrack, setImmersive } =
    usePlayer();

  return (
    <div className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2.5 px-3.5 pb-2.5 md:hidden">
      {/* Swipeable floating frosted glass mini-player */}
      {currentTrack && (
        <m.div
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.28}
          onDragEnd={(_e, info) => {
            if (info.offset.x < -55) nextTrack();
            else if (info.offset.x > 55) prevTrack();
          }}
          onClick={() => setImmersive(true)}
          className="glass-panel-strong pointer-events-auto flex cursor-pointer items-center gap-3 rounded-[20px] px-2.5 py-2 active:scale-[0.985]"
        >
          <img
            src={currentTrack.cover}
            alt={currentTrack.title}
            className="h-10 w-10 shrink-0 rounded-xl border border-white/25 object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{currentTrack.title}</p>
            <p className="truncate text-[10.5px] text-white/70">{currentTrack.artist}</p>
            <MiniProgressLine />
          </div>
          <GlassCircleButton
            size="sm"
            active
            label={isPlaying ? 'Pause' : 'Play'}
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
          >
            {isPlaying ? (
              <Pause size={14} className="fill-[#090a0d] text-[#090a0d]" />
            ) : (
              <Play size={14} className="ml-0.5 fill-[#090a0d] text-[#090a0d]" />
            )}
          </GlassCircleButton>
        </m.div>
      )}

      {/* Frosted capsule bottom tab bar */}
      <nav className="glass-panel-strong pointer-events-auto flex h-14 items-center justify-between rounded-full p-1.5">
        <span aria-hidden="true" className="selection-light absolute inset-y-1.5 left-1.5 w-[calc((100%-0.75rem)/4)] rounded-full"
          style={{ transform: `translateX(${view === 'home' ? 0 : view === 'search' ? 100 : view === 'support' ? 300 : 200}%)`,
            opacity: ['home', 'search', 'library', 'liked', 'playlist', 'support'].includes(view) ? 1 : 0 }} />
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = view === id || (id === 'library' && (view === 'liked' || view === 'playlist'));
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-1.5 text-[11px] font-semibold transition-colors sm:gap-2 sm:px-2 sm:text-xs ${
                active ? 'flex-1 text-[#090a0d]' : 'flex-1 text-white/80'
              }`}
            >
              <Icon size={17} className="shrink-0" fill={active && id === 'home' ? '#090a0d' : 'none'} />
              {active && <span className="pane-enter truncate">{label}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
