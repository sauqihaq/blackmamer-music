import React, { useRef, useState } from 'react';
import { FileAudio, FolderOpen, Heart, Link2, ListMusic, Play, PlaySquare, Plus, Server } from 'lucide-react';
import { GlassPillButton, SpotlightTiltCard, WhitePillButton } from '../components/GlassButton';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import { isTauri } from '../services/platform';

type LibTab = 'all' | 'playlists' | 'liked' | 'local' | 'youtube' | 'soundcloud' | 'subsonic';

export const LibraryView: React.FC<{ initialTab?: LibTab }> = ({ initialTab = 'all' }) => {
  const {
    tracks,
    playlists,
    likedIds,
    openPlaylist,
    playTrack,
    importLocalFiles,
    scanMusicFolder,
    setScModalOpen,
    setCreatePlOpen,
    settings,
  } = usePlayer();
  const [tab, setTab] = useState<LibTab>(initialTab);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const folderRef = useRef<HTMLInputElement | null>(null);
  const native = isTauri();

  const likedTracks = likedIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const localTracks = tracks.filter((t) => t.source === 'local');
  const ytTracks = tracks.filter((t) => t.source === 'youtube');
  const scTracks = tracks.filter((t) => t.source === 'soundcloud');
  const serverTracks = tracks.filter((t) => t.source === 'subsonic');

  const displayTracks =
    tab === 'liked'
      ? likedTracks
      : tab === 'youtube'
      ? ytTracks
      : tab === 'soundcloud'
      ? scTracks
      : tab === 'local'
      ? localTracks
      : tab === 'subsonic'
      ? serverTracks
      : tracks;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-glass-shadow text-2xl font-bold text-white">
          {tab === 'liked' ? 'Liked Songs' : 'Your Library'}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) importLocalFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={folderRef}
            type="file"
            multiple
            // @ts-expect-error webkitdirectory selects an entire music folder at once
            webkitdirectory=""
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) importLocalFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (native) void scanMusicFolder();
              else folderRef.current?.click();
            }}
            className="glass-card inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
          >
            <FolderOpen size={14} /> {native ? 'Scan Music Folder' : 'Import Folder'}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="glass-card inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
          >
            <FileAudio size={14} /> Import Files
          </button>
          <button
            type="button"
            onClick={() => setScModalOpen(true)}
            className="glass-card inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
          >
            <Link2 size={14} className="text-white" /> Paste Link
          </button>
          <WhitePillButton compact onClick={() => setCreatePlOpen(true)}>
            <Plus size={14} /> New Playlist
          </WhitePillButton>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All Tracks'],
            ['playlists', 'Playlists'],
            ['liked', `Liked (${likedTracks.length})`],
            ['local', `Local (${localTracks.length})`],
            ['youtube', `YouTube (${ytTracks.length})`],
            ['soundcloud', `SoundCloud (${scTracks.length})`],
            ['subsonic', `Server (${serverTracks.length})`],
          ] as Array<[LibTab, string]>
        ).map(([id, label]) => (
          <GlassPillButton key={id} active={tab === id} onClick={() => setTab(id)}>
            {id === 'liked' && <Heart size={11} />}
            {id === 'playlists' && <ListMusic size={11} />}
            {id === 'youtube' && <PlaySquare size={11} className="text-red-400" />}
            {id === 'subsonic' && <Server size={11} />}
            {label}
          </GlassPillButton>
        ))}
      </div>

      {(tab === 'all' || tab === 'playlists') && (
        <section>
          <h2 className="text-glass-shadow mb-3 text-sm font-bold text-white">Playlists</h2>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {playlists.map((pl) => (
              <SpotlightTiltCard
                key={pl.id}
                tilt={!settings.liteGlass}
                disabled={settings.liteGlass}
                onClick={() => openPlaylist(pl.id)}
                className="cursor-pointer rounded-[20px] p-3"
              >
                <img
                  src={pl.cover}
                  alt={pl.name}
                  className="aspect-square w-full rounded-xl border border-white/25 object-cover"
                />
                <p className="mt-2.5 truncate text-sm font-bold text-white">{pl.name}</p>
                <p className="truncate text-xs text-white/70">{pl.trackIds.length} tracks</p>
              </SpotlightTiltCard>
            ))}
          </div>
        </section>
      )}

      {tab !== 'playlists' && (
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-glass-shadow text-sm font-bold text-white">
              Tracks ({displayTracks.length})
            </h2>
            {displayTracks.length > 0 && (
              <WhitePillButton
                compact
                onClick={() => playTrack(displayTracks[0], displayTracks.map((t) => t.id))}
              >
                <Play size={12} className="fill-current" /> Play All
              </WhitePillButton>
            )}
          </div>
          <div className="glass-panel rounded-[24px] p-2">
            {displayTracks.length === 0 ? (
              <div className="py-10 text-center text-xs text-white/70">
                {tab === 'youtube'
                  ? 'Belum ada lagu YouTube. Klik "Paste Link" atau cari di tab Search untuk menambahkan video/lagu YouTube.'
                  : tab === 'soundcloud'
                  ? 'Belum ada lagu SoundCloud. Klik "Paste Link" untuk menempel link lagu atau playlist SoundCloud (100% gratis).'
                  : tab === 'local'
                  ? 'No local files imported yet. Click "Import Folder" to index your MP3/FLAC/WAV music with ID3 tags & cover art.'
                  : tab === 'subsonic'
                  ? 'No Subsonic / Navidrome server connected yet. Configure it inside Settings → Music Sources.'
                  : 'No tracks here yet.'}
              </div>
            ) : (
              displayTracks.map((t, i) => (
                <TrackRow
                  key={t.id}
                  track={t}
                  index={i}
                  queueIds={displayTracks.map((x) => x.id)}
                />
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
};
