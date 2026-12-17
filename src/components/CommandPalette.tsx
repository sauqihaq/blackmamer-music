import React, { useEffect, useMemo, useRef, useState } from 'react';
import { m } from 'framer-motion';
import { Cloud, ListMusic, Loader2, PlaySquare, Plus, Search, Settings } from 'lucide-react';
import { useCommunitySearch } from '../services/community';
import { usePlayer } from '../context/PlayerContext';
import { searchMainstreamTracks } from '../providers/charts';
import type { Track } from '../types/music';
import { formatTime, isValidSoundCloudUrl, isValidYouTubeUrl } from '../utils/format';

export const CommandPalette: React.FC = () => {
  const {
    commandOpen,
    setCommandOpen,
    tracks,
    playlists,
    playTrack,
    openPlaylist,
    addSoundCloudUrl,
    addSoundCloudResult,
    addYouTubeUrl,
    setCreatePlOpen,
    setScModalOpen,
    setView,
  } = usePlayer();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [importing, setImporting] = useState(false);
  const [liveHits, setLiveHits] = useState<Track[]>([]);
  const [searchingLive, setSearchingLive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setSelected(0);
      setLiveHits([]);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandOpen]);

  const isScLink = isValidSoundCloudUrl(query);
  const isYtLink = isValidYouTubeUrl(query);
  const isAnyLink = isScLink || isYtLink;
  const community = useCommunitySearch(commandOpen && !isAnyLink ? query : '');

  useEffect(() => {
    const q = query.trim();
    if (!commandOpen || q.length < 2 || isAnyLink) {
      setLiveHits([]);
      setSearchingLive(false);
      return;
    }
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchingLive(true);
      void searchMainstreamTracks(q, { limit: 6, signal: ac.signal })
        .then((res) => setLiveHits(res))
        .catch(() => {})
        .finally(() => setSearchingLive(false));
    }, 280);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [query, commandOpen, isAnyLink]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{
      id: string;
      title: string;
      subtitle: string;
      right?: string;
      cover?: string;
      kind: 'track' | 'playlist' | 'action' | 'soundcloud' | 'youtube';
      run: () => void | Promise<void>;
    }> = [];

    if (isYtLink) {
      out.push({
        id: 'import-yt',
        title: 'Import & Play from YouTube',
        subtitle: query.trim(),
        kind: 'youtube',
        run: async () => {
          setImporting(true);
          try {
            await addYouTubeUrl(query.trim(), true);
            setCommandOpen(false);
          } finally {
            setImporting(false);
          }
        },
      });
    }

    if (isScLink) {
      out.push({
        id: 'import-sc',
        title: 'Import & Play from SoundCloud',
        subtitle: 'Lagu publik bisa dicari semua pengguna.',
        kind: 'soundcloud',
        run: async () => {
          setImporting(true);
          try {
            await addSoundCloudUrl(query.trim(), true);
            setCommandOpen(false);
          } finally {
            setImporting(false);
          }
        },
      });
    }

    const seenIds = new Set<string>();
    const matchedTracks = (q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.genre.toLowerCase().includes(q)
        )
      : tracks
    ).slice(0, 4);

    for (const t of matchedTracks) {
      seenIds.add(t.id);
      out.push({
        id: `tr-${t.id}`,
        title: t.title,
        subtitle: `${t.artist} • ${
          t.source === 'youtube'
            ? 'YouTube'
            : t.source === 'audius'
            ? 'Audius'
            : t.source === 'soundcloud'
            ? 'SoundCloud'
            : 'Library'
        }`,
        right: formatTime(t.duration),
        cover: t.cover,
        kind: 'track',
        run: () => {
          playTrack(t);
          setCommandOpen(false);
        },
      });
    }

    for (const item of community?.items.slice(0, 5) ?? []) {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      out.push({
        id: 'community-' + item.id,
        title: item.title,
        subtitle: item.artist + ' • SoundCloud bersama',
        cover: item.cover,
        kind: 'soundcloud',
        run: () => { addSoundCloudResult(item, true); setCommandOpen(false); },
      });
    }

    for (const t of liveHits) {
      if (seenIds.has(t.id)) continue;
      seenIds.add(t.id);
      out.push({
        id: `live-${t.id}`,
        title: t.title,
        subtitle: `${t.artist} • Preview 30s`,
        right: '0:30',
        cover: t.cover,
        kind: 'track',
        run: () => {
          playTrack(t);
          setCommandOpen(false);
        },
      });
    }

    const matchedPl = (q
      ? playlists.filter((p) => p.name.toLowerCase().includes(q))
      : playlists
    ).slice(0, 2);

    for (const p of matchedPl) {
      out.push({
        id: `pl-${p.id}`,
        title: p.name,
        subtitle: `Playlist • ${p.trackIds.length} Tracks`,
        cover: p.cover,
        kind: 'playlist',
        run: () => {
          openPlaylist(p.id);
          setCommandOpen(false);
        },
      });
    }

    if (!q || 'soundcloud'.includes(q) || 'youtube'.includes(q) || 'link'.includes(q) || 'paste'.includes(q)) {
      out.push({
        id: 'act-sc',
        title: 'Putar dari link YouTube / SoundCloud',
        subtitle: 'Action • 100% gratis, tanpa API key',
        kind: 'soundcloud',
        run: () => {
          setCommandOpen(false);
          setScModalOpen(true);
        },
      });
    }
    if (!q || 'playlist'.includes(q) || 'create'.includes(q)) {
      out.push({
        id: 'act-pl',
        title: 'Create New Playlist',
        subtitle: 'Action • Library',
        kind: 'action',
        run: () => {
          setCommandOpen(false);
          setCreatePlOpen(true);
        },
      });
    }
    if (q && ('settings'.includes(q) || 'update'.includes(q))) {
      out.push({
        id: 'act-set',
        title: 'Open Settings & Auto-Updates',
        subtitle: 'Action • Check app version & SoundCloud API',
        kind: 'action',
        run: () => {
          setCommandOpen(false);
          setView('settings');
        },
      });
    }

    return out;
  }, [query, isScLink, isYtLink, community, addSoundCloudResult, tracks, liveHits, playlists, playTrack, openPlaylist, addSoundCloudUrl, addYouTubeUrl, setCommandOpen, setCreatePlOpen, setScModalOpen, setView]);

  if (!commandOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((s) => (items.length ? (s + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((s) => (items.length ? (s - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selected]) {
      e.preventDefault();
      void items[selected].run();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-[4px]"
      onClick={() => setCommandOpen(false)}
    >
      <m.div
        initial={{ opacity: 0, y: -16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="glass-panel-strong w-full max-w-[580px] overflow-hidden rounded-[26px]"
      >
        <div className="flex items-center gap-3 border-b border-white/18 px-5 py-4">
          <Search size={19} className="shrink-0 text-white/85" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            placeholder="Cari lagu, artis, atau tempel link YouTube / SoundCloud..."
            className="flex-1 bg-transparent text-base font-medium text-white placeholder-white/50 outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            className="cursor-pointer rounded-lg border border-white/25 bg-black/35 px-2.5 py-1 text-[10px] font-bold text-white/85 hover:bg-white/15"
          >
            ESC
          </button>
        </div>

        <div className="glass-scroll max-h-[340px] overflow-y-auto px-3 py-3">
          <p className="mb-2 flex items-center gap-2 px-2.5 text-[10px] font-bold tracking-[0.14em] text-white/65 uppercase">
            <span>{importing ? 'Memuat link...' : searchingLive ? 'Mencari lagu...' : 'Results'}</span>
            {(importing || searchingLive) && <Loader2 size={11} className="animate-spin" />}
          </p>
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-white/65">
              Tidak ada hasil. Tempel link YouTube atau SoundCloud apa saja untuk langsung diputar.
            </div>
          ) : (
            <div className="space-y-1">
              {items.map((item, i) => {
                const active = i === selected;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelected(i)}
                    onClick={() => void item.run()}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-full px-3 py-2 text-left transition ${
                      active ? 'glass-pill-dir' : 'hover:bg-white/10'
                    }`}
                  >
                    {item.cover ? (
                      <img
                        src={item.cover}
                        alt={item.title}
                        className="h-10 w-10 shrink-0 rounded-xl border border-white/25 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-black/35 text-white">
                        {item.kind === 'youtube' ? (
                          <PlaySquare size={17} className="text-red-400" />
                        ) : item.kind === 'soundcloud' ? (
                          <Cloud size={17} className="text-orange-300" />
                        ) : item.kind === 'playlist' ? (
                          <ListMusic size={17} />
                        ) : item.id === 'act-set' ? (
                          <Settings size={17} />
                        ) : (
                          <Plus size={17} />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-white">{item.title}</p>
                      <p className="truncate text-[11.5px] text-white/70">{item.subtitle}</p>
                    </div>
                    {item.right && (
                      <span className="pr-2 text-xs text-white/70 tabular-nums">{item.right}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-5 border-t border-white/15 px-5 py-2.5 text-[11px] text-white/65">
          <span>Up/Down Navigate</span>
          <span>Enter Play</span>
          <span>Esc Close</span>
        </div>
      </m.div>
    </div>
  );
};
