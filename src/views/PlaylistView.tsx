import React from 'react';
import { ArrowLeft, Play, Trash2 } from 'lucide-react';
import { GlassCircleButton, WhitePillButton } from '../components/GlassButton';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';

export const PlaylistView: React.FC = () => {
  const {
    playlists,
    activePlaylistId,
    tracks,
    setView,
    playTrack,
    removeTrackFromPlaylist,
    deletePlaylist,
  } = usePlayer();

  const playlist = playlists.find((p) => p.id === activePlaylistId);
  if (!playlist) {
    return (
      <div className="glass-panel rounded-[24px] p-8 text-center text-sm text-white/75">
        Playlist not found.{' '}
        <button type="button" onClick={() => setView('library')} className="underline">
          Back to Library
        </button>
      </div>
    );
  }

  const items = playlist.trackIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <div className="space-y-5 pb-8">
      <div className="glass-panel flex flex-col gap-5 overflow-hidden rounded-[26px] p-6 sm:flex-row sm:items-end">
        <img
          src={playlist.cover}
          alt={playlist.name}
          className="h-36 w-36 shrink-0 rounded-[20px] border border-white/35 object-cover shadow-xl"
        />
        <div className="w-full min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-2">
            <GlassCircleButton size="xs" label="Back" onClick={() => setView('library')}>
              <ArrowLeft size={12} />
            </GlassCircleButton>
            <span className="text-[10px] font-bold tracking-[0.16em] text-white/75 uppercase">
              Playlist
            </span>
          </div>
          <h1 className="text-glass-shadow line-clamp-2 break-words text-2xl leading-tight font-bold text-white sm:line-clamp-none sm:truncate sm:text-3xl">
            {playlist.name}
          </h1>
          {playlist.description && (
            <p className="mt-1 text-xs text-white/75">{playlist.description}</p>
          )}
          <div className="mt-4 flex items-center gap-3">
            <WhitePillButton
              disabled={items.length === 0}
              onClick={() => items[0] && playTrack(items[0], items.map((t) => t.id))}
            >
              <Play size={14} className="fill-current" /> Play ({items.length})
            </WhitePillButton>
            {!playlist.builtIn && (
              <GlassCircleButton
                size="md"
                label="Delete playlist"
                onClick={() => deletePlaylist(playlist.id)}
              >
                <Trash2 size={15} />
              </GlassCircleButton>
            )}
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-[24px] p-2">
        {items.length === 0 ? (
          <p className="py-8 text-center text-xs text-white/70">
            This playlist is empty. Click the <strong>+</strong> button on any track to add it here.
          </p>
        ) : (
          items.map((t, i) => (
            <TrackRow
              key={t.id}
              track={t}
              index={i}
              queueIds={items.map((x) => x.id)}
              onRemove={() => removeTrackFromPlaylist(playlist.id, t.id)}
            />
          ))
        )}
      </div>
    </div>
  );
};
