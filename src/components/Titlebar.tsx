import React from 'react';
import { Minus, PanelRight, Search, Square, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { isTauri, windowClose, windowMinimize, windowToggleMaximize } from '../services/platform';
import { GlassCircleButton } from './GlassButton';

export const Titlebar: React.FC = () => {
  const { setCommandOpen, rightOpen, setRightOpen, setView } = usePlayer();
  const desktopNative = isTauri();

  return (
    <header
      data-tauri-drag-region
      className="relative z-20 hidden h-13 shrink-0 items-center justify-between px-4 md:flex"
    >
      {/* Left: Exact Blackmamer icon mark + Blackmamer Music */}
      <button
        type="button"
        onClick={() => setView('home')}
        className="flex cursor-pointer items-center gap-2.5 rounded-full py-1 pr-3 pl-1 transition hover:bg-white/10"
      >
        <img
          src="/brand/blackmamer-mark.webp"
          alt="Blackmamer Music"
          className="h-6 w-6 rounded-md object-contain shadow-md"
        />
        <span className="text-glass-shadow text-sm font-semibold tracking-tight text-white">
          Blackmamer Music
        </span>
      </button>

      {/* Center: Draggable-free search pill (Ctrl+K) */}
      <div className="flex flex-1 justify-center px-4" data-tauri-drag-region>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="glass-panel flex h-9 w-full max-w-[440px] cursor-pointer items-center justify-between rounded-full px-4 text-xs text-white/85 transition hover:border-white/50 hover:text-white"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Search size={14} className="shrink-0 text-white/80" />
            <span className="truncate">Search music, artists, or paste SoundCloud URL...</span>
          </span>
          <kbd className="ml-2 shrink-0 rounded-full border border-white/25 bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white/90">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right: Drawer toggle + Custom Frameless Windows controls */}
      <div className="flex items-center gap-2">
        <GlassCircleButton
          size="sm"
          active={rightOpen}
          label={rightOpen ? 'Hide Now Playing panel' : 'Show Now Playing panel'}
          onClick={() => setRightOpen(!rightOpen)}
          className="hidden lg:inline-flex"
        >
          <PanelRight size={14} />
        </GlassCircleButton>

        {desktopNative && (
          <div className="ml-1 flex items-center gap-1">
            <button
              type="button"
              aria-label="Minimize"
              onClick={() => void windowMinimize()}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              aria-label="Maximize"
              onClick={() => void windowToggleMaximize()}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white"
            >
              <Square size={11} />
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={() => void windowClose()}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-red-500/80 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
