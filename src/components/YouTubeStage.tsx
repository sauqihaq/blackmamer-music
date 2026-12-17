import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, PlaySquare, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { openExternalUrl } from '../services/platform';

/**
 * Persistent visible floating video player for official YouTube playback.
 * Strictly obeys YouTube Terms of Service:
 * - Always visible at >= 200x200 px while a YouTube track is active & playing.
 * - Uses YouTube's official IFrame Player API with native controls enabled.
 * - Never overlays elements on top of the iframe or hides playback in the background.
 * - Closing the panel immediately pauses YouTube playback; pressing Play re-opens it.
 */
export const YouTubeStage: React.FC = () => {
  const { currentTrack, isPlaying, togglePlay, attachYouTubeContainer, immersive } = usePlayer();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const isYouTube = currentTrack?.source === 'youtube' && Boolean(currentTrack.youtubeId);
  const videoId = currentTrack?.youtubeId ?? null;

  // Re-open when switching to a different YouTube track or resuming playback
  useEffect(() => {
    setDismissed(false);
  }, [videoId]);

  useEffect(() => {
    if (isYouTube && isPlaying) {
      setDismissed(false);
    }
  }, [isYouTube, isPlaying]);

  const visible = isYouTube && (!dismissed || isPlaying);

  useEffect(() => {
    if (!visible) {
      attachYouTubeContainer(null);
      return;
    }
    attachYouTubeContainer(hostRef.current);
    return () => {
      attachYouTubeContainer(null);
    };
  }, [visible, attachYouTubeContainer]);

  if (!visible || !currentTrack) return null;

  const handleCloseAndPause = () => {
    if (isPlaying) togglePlay();
    setDismissed(true);
  };

  const watchUrl = currentTrack.permalink || `https://www.youtube.com/watch?v=${currentTrack.youtubeId}`;

  return (
    <div
      className={`glass-panel-strong fixed z-[45] overflow-hidden rounded-[20px] shadow-[0_18px_46px_rgba(0,0,0,0.65)] transition-[width] duration-200 ${
        immersive
          ? 'top-[74px] left-1/2 -translate-x-1/2 md:top-auto md:right-7 md:bottom-[136px] md:left-auto md:translate-x-0'
          : 'right-3 bottom-[154px] md:right-4 md:bottom-[98px]'
      }`}
    >
      {/* Slim control header (outside iframe — never covers video area) */}
      <div className="flex h-8 items-center justify-between gap-2 border-b border-white/15 bg-black/45 px-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <PlaySquare size={12} className="shrink-0 text-red-400" />
          <span className="truncate text-[11px] font-semibold text-white/90">
            {currentTrack.title}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title="Buka di YouTube"
            onClick={() => void openExternalUrl(watchUrl)}
            className="cursor-pointer rounded-full p-1 text-white/75 hover:bg-white/15 hover:text-white"
          >
            <ExternalLink size={12} />
          </button>
          <button
            type="button"
            title={expanded ? 'Perkecil video' : 'Perbesar video'}
            onClick={() => setExpanded((v) => !v)}
            className="hidden cursor-pointer rounded-full p-1 text-white/75 hover:bg-white/15 hover:text-white sm:inline-flex"
          >
            {expanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
          <button
            type="button"
            title="Tutup & jeda video"
            onClick={handleCloseAndPause}
            className="cursor-pointer rounded-full p-1 text-white/75 hover:bg-white/15 hover:text-white"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Strict >= 200x200 px visible YouTube iframe container */}
      <div
        ref={hostRef}
        className={`min-h-[200px] min-w-[200px] bg-black ${
          expanded
            ? 'h-[200px] w-[calc(100vw-1.5rem)] max-w-[560px] sm:h-[315px] sm:w-[560px]'
            : 'h-[200px] w-[280px] sm:h-[200px] sm:w-[356px]'
        }`}
      />
    </div>
  );
};
