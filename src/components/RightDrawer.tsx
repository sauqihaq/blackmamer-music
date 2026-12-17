import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Cloud, Maximize2, PlaySquare, Share2, X } from 'lucide-react';
import { useLyricIndex, usePlayer } from '../context/PlayerContext';
import { formatTime } from '../utils/format';
import { GlassCircleButton } from './GlassButton';

const SyncedLyricsList: React.FC = () => {
  const { currentTrack, seek } = usePlayer();
  const lyrics = currentTrack?.lyrics;
  const activeIdx = useLyricIndex(lyrics);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const el = activeRef.current;
    if (!container || !el) return;
    const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }, [activeIdx, currentTrack?.id]);

  if (!lyrics || lyrics.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-xs text-white/70">
        {currentTrack?.lyricsSource === 'none'
          ? 'No synced lyrics found on LRCLIB for this track.'
          : 'Looking up synced lyrics via LRCLIB...'}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="no-scrollbar relative flex h-full flex-col gap-3.5 overflow-y-auto px-2 py-14 text-center"
    >
      {lyrics.map((line, i) => {
        const dist = Math.abs(i - activeIdx);
        const isActive = i === activeIdx;
        const opacity = isActive ? 1 : Math.max(0.38, 0.72 - dist * 0.14);
        return (
          <button
            key={`${line.time}-${i}`}
            ref={isActive ? activeRef : null}
            type="button"
            onClick={() => seek(line.time)}
            style={{
              opacity,
            }}
            className={`text-glass-shadow cursor-pointer leading-snug transition-[opacity,scale,color] duration-300 hover:opacity-100 ${
              isActive
                ? 'scale-[1.03] text-[14px] font-bold text-white'
                : 'text-[13px] font-medium text-white/85'
            }`}
          >
            {line.text}
          </button>
        );
      })}
      {currentTrack?.lyricsSource === 'lrclib' && (
        <span className="pt-4 text-[10px] tracking-wider text-white/45 uppercase">
          Synced via LRCLIB
        </span>
      )}
    </div>
  );
};

export const RightDrawer: React.FC = () => {
  const {
    rightOpen,
    rightTab,
    setRightTab,
    currentTrack,
    queue,
    tracks,
    playTrack,
    moveQueueItem,
    removeFromQueue,
    setImmersive,
    openSoundCloudForTrack,
    setShareTrack,
  } = usePlayer();

  if (!rightOpen || !currentTrack) return null;

  const byId = rightTab === 'queue' ? new Map(tracks.map(t => [t.id, t])) : null;
  const queueTracks = (byId ? queue : [])
    .map((id) => byId?.get(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <aside className="glass-panel hidden w-[264px] shrink-0 flex-col overflow-hidden rounded-[26px] p-4 lg:flex xl:w-[278px]">
      {/* Segmented Lyrics / Queue toggle */}
      <div className="relative mb-4 flex h-10 shrink-0 items-center rounded-full border border-white/25 bg-black/30 p-1">
        <span aria-hidden="true" className="selection-light absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full"
          style={{ transform: rightTab === 'queue' ? 'translateX(100%)' : 'translateX(0)' }} />
        {(['lyrics', 'queue'] as const).map((tab) => {
          const active = rightTab === tab;
          return (
            <button
              key={tab}
              type="button"
              aria-pressed={active}
              onClick={() => setRightTab(tab)}
              className={`relative h-full flex-1 cursor-pointer rounded-full text-xs font-semibold capitalize transition ${
                active ? 'text-[#090a0d]' : 'text-white/80 hover:text-white'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {rightTab === 'lyrics' ? (
        <div className="pane-enter flex min-h-0 flex-1 flex-col" key="lyrics">
          <div className="group relative mx-auto aspect-square w-full max-w-[214px] shrink-0 overflow-hidden rounded-[18px] border border-white/30 shadow-[0_14px_30px_rgba(0,0,0,0.45)]">
            <img
              src={currentTrack.cover}
              alt={currentTrack.title}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
            <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5 opacity-0 transition group-hover:opacity-100">
              <GlassCircleButton
                size="sm"
                label="Bagikan lagu"
                onClick={() => setShareTrack(currentTrack)}
              >
                <Share2 size={13} />
              </GlassCircleButton>
              <GlassCircleButton
                size="sm"
                label="Open Full-Screen"
                onClick={() => setImmersive(true)}
              >
                <Maximize2 size={13} />
              </GlassCircleButton>
            </div>
          </div>

          <div className="mt-3.5 shrink-0 text-center">
            <h3 className="text-glass-shadow truncate text-[17px] font-bold text-white">
              {currentTrack.title}
            </h3>
            <p className="mt-0.5 flex items-center justify-center gap-1.5 truncate text-xs text-white/75">
              {currentTrack.source === 'youtube' && (
                <PlaySquare size={12} className="shrink-0 text-red-400" />
              )}
              {currentTrack.source === 'soundcloud' && (
                <Cloud size={12} className="shrink-0 text-orange-300" />
              )}
              <span className="truncate">{currentTrack.artist}</span>
            </p>
            {currentTrack.isPreview && (
              <button
                type="button"
                onClick={() => openSoundCloudForTrack(currentTrack)}
                className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-full border border-red-400/35 bg-red-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-red-200 hover:bg-red-500/30"
              >
                <PlaySquare size={10} /> Preview 30s • Cari Full YT
              </button>
            )}
          </div>

          <div className="mt-2 min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(180deg,transparent,black_16%,black_84%,transparent)]">
            <SyncedLyricsList />
          </div>
        </div>
      ) : (
        <div key="queue" className="pane-enter glass-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          <p className="mb-2 px-1 text-[10px] font-bold tracking-[0.14em] text-white/65 uppercase">
            Playback Queue ({queueTracks.length})
          </p>
          {queueTracks.map((t, idx) => {
            const active = t.id === currentTrack.id;
            return (
              <div
                key={`${t.id}-${idx}`}
                onClick={() => playTrack(t)}
                className={`group flex cursor-pointer items-center gap-2 rounded-2xl px-2 py-1.5 transition ${
                  active
                    ? 'border border-white/35 bg-white/18'
                    : 'border border-transparent hover:bg-white/10'
                }`}
              >
                <img
                  src={t.cover}
                  alt={t.title}
                  className="h-9 w-9 shrink-0 rounded-lg border border-white/20 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">{t.title}</p>
                  <p className="truncate text-[11px] text-white/65">{t.artist}</p>
                </div>
                <div className="hidden items-center gap-0.5 group-hover:flex">
                  <button
                    type="button"
                    aria-label="Move up"
                    onClick={(e) => {
                      e.stopPropagation();
                      moveQueueItem(idx, idx - 1);
                    }}
                    className="rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    onClick={(e) => {
                      e.stopPropagation();
                      moveQueueItem(idx, idx + 1);
                    }}
                    className="rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
                  >
                    <ArrowDown size={11} />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove from queue"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromQueue(t.id);
                    }}
                    className="rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
                  >
                    <X size={11} />
                  </button>
                </div>
                <span className="text-[10px] text-white/55 tabular-nums group-hover:hidden">
                  {formatTime(t.duration)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
