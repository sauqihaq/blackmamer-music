import React, { useState } from 'react';
import { m } from 'framer-motion';
import { ListPlus, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { WhitePillButton } from './GlassButton';

export const CreatePlaylistModal: React.FC = () => {
  const { createPlOpen, setCreatePlOpen, createPlaylist, openPlaylist } = usePlayer();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  if (!createPlOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const pl = createPlaylist(name, desc);
    setName('');
    setDesc('');
    setCreatePlOpen(false);
    openPlaylist(pl.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-[4px]"
      onClick={() => setCreatePlOpen(false)}
    >
      <m.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        role="dialog"
        aria-modal="true"
        aria-label="New Playlist"
        onClick={(e) => e.stopPropagation()}
        className="glass-panel-strong w-full max-w-md rounded-[26px] p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white">
              <ListPlus size={17} />
            </div>
            <h3 className="text-base font-bold text-white">New Playlist</h3>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setCreatePlOpen(false)}
            className="cursor-pointer rounded-full p-1.5 text-white/70 hover:bg-white/15 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Playlist name (e.g. Midnight Drive)"
            maxLength={48}
            className="w-full rounded-2xl border border-white/25 bg-black/35 px-4 py-3 text-sm text-white placeholder-white/45 outline-none focus:border-white/60"
            autoFocus
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Short description (optional)"
            maxLength={100}
            className="w-full rounded-2xl border border-white/20 bg-black/30 px-4 py-2.5 text-xs text-white placeholder-white/45 outline-none focus:border-white/55"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreatePlOpen(false)}
              className="cursor-pointer rounded-full px-4 py-2 text-xs font-medium text-white/75 hover:bg-white/10 hover:text-white"
            >
              Cancel
            </button>
            <WhitePillButton type="submit" disabled={!name.trim()}>
              Create Playlist
            </WhitePillButton>
          </div>
        </form>
      </m.div>
    </div>
  );
};
