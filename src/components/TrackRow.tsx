import React, { useState } from 'react';
import { Cloud, HardDrive, ListPlus, Pause, Play, PlaySquare, Plus, Radio, Server, Share2, Trash2 } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';
import { formatTime } from '../utils/format';
import { HeartBurstButton } from './HeartBurstButton';

interface TrackRowProps {
  track: Track;
  index?: number;
  queueIds?: string[];
  onRemove?: () => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({ track, index, queueIds, onRemove }) => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    isLiked,
    toggleLike,
    addToQueue,
    playlists,
    addTrackToPlaylist,
    openSoundCloudForTrack,
    setShareTrack,
  } = usePlayer();
  const [menuOpen, setMenuOpen] = useState(false);

  const isCurrent = currentTrack?.id === track.id;
  const activePlaying = isCurrent && isPlaying;

  const handleRowClick = () => {
    if (isCurrent) togglePlay();
    else playTrack(track, queueIds);
  };

  return (
    <div
      onClick={handleRowClick}
      className={`group relative flex min-w-0 cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2 transition ${
        isCurrent
          ? 'glass-card border-white/45 bg-white/15'
          : 'border-transparent hover:border-white/25 hover:bg-black/28'
      }`}
    >
      {typeof index === 'number' && (
        <div className="w-6 shrink-0 text-center text-xs font-semibold text-white/65 tabular-nums">
          <span className={activePlaying ? 'hidden' : 'group-hover:hidden'}>
            {String(index + 1).padStart(2, '0')}
          </span>
          <span className={activePlaying ? 'inline-flex text-white' : 'hidden text-white group-hover:inline-flex'}>
            {activePlaying ? <Pause size={13} className="fill-current" /> : <Play size={13} className="fill-current" />}
          </span>
        </div>
      )}

      <img
        src={track.cover}
        alt={track.title}
        loading="lazy"
        className="h-10 w-10 shrink-0 rounded-xl border border-white/25 object-cover"
      />

      <div className="min-w-0 flex-1">
        <p className="text-glass-shadow truncate text-[13.5px] font-semibold text-white">
          {track.title}
        </p>
        <p className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-white/75">
          {track.source === 'chart' && track.isPreview && (
            <span className="inline-flex shrink-0 items-center rounded-full bg-white/15 px-1.5 py-0.2 text-[9px] font-semibold text-white/90">
              30s
            </span>
          )}
          {track.source === 'youtube' && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-red-500/25 px-1.5 py-0.2 text-[9.5px] font-semibold text-red-200">
              <PlaySquare size={9} /> YT
            </span>
          )}
          {track.source === 'soundcloud' && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-orange-500/25 px-1.5 py-0.2 text-[9.5px] font-semibold text-orange-200">
              <Cloud size={9} /> SC
            </span>
          )}
          {track.source === 'audius' && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-white/90">
              <Radio size={9} /> Audius
            </span>
          )}
          {track.source === 'subsonic' && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-white/90">
              <Server size={9} /> Server
            </span>
          )}
          {track.source === 'local' && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-white/90">
              <HardDrive size={9} /> Local
            </span>
          )}
          <span className="truncate">{track.artist}</span>
        </p>
      </div>

      <span className="hidden text-xs text-white/65 sm:inline">{track.genre}</span>

      <div className="flex shrink-0 items-center gap-1.5">
        {track.isPreview && (
          <button
            type="button"
            title="Putar versi full via YouTube / SoundCloud"
            onClick={(e) => {
              e.stopPropagation();
              openSoundCloudForTrack(track);
            }}
            className="hidden h-6 w-6 cursor-pointer items-center justify-center rounded-full text-red-400/90 transition hover:bg-red-500/25 hover:text-red-300 sm:inline-flex"
          >
            <PlaySquare size={13} />
          </button>
        )}
        <HeartBurstButton
          liked={isLiked(track.id)}
          onToggle={() => toggleLike(track.id)}
          size="xs"
        />
        <button
          type="button"
          title="Bagikan lagu"
          onClick={(e) => {
            e.stopPropagation();
            setShareTrack(track);
          }}
          className="hidden h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white sm:inline-flex"
        >
          <Share2 size={12.5} />
        </button>
        <button
          type="button"
          title="Add to queue"
          onClick={(e) => {
            e.stopPropagation();
            addToQueue(track.id);
          }}
          className="hidden h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white sm:inline-flex"
        >
          <ListPlus size={13} />
        </button>

        <div className="relative">
          <button
            type="button"
            title="Add to playlist"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="hidden h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white sm:inline-flex"
          >
            <Plus size={13} />
          </button>
          {menuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              onMouseLeave={() => setMenuOpen(false)}
              className="glass-panel-strong absolute right-0 bottom-8 z-50 w-44 rounded-2xl p-1.5"
            >
              <p className="px-2.5 py-1 text-[10px] font-bold tracking-wider text-white/60 uppercase">
                Add to playlist
              </p>
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    addTrackToPlaylist(pl.id, track.id);
                    setMenuOpen(false);
                  }}
                  className="block w-full cursor-pointer truncate rounded-xl px-2.5 py-1.5 text-left text-xs text-white/90 hover:bg-white/15"
                >
                  {pl.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {onRemove && (
          <button
            type="button"
            title="Remove"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-red-500/35 hover:text-white"
          >
            <Trash2 size={12} />
          </button>
        )}

        <span className="w-10 text-right text-xs text-white/75 tabular-nums">
          {formatTime(track.duration)}
        </span>
      </div>
    </div>
  );
};
