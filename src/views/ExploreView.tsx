import React, { useEffect, useState } from 'react';
import { Cloud, Loader2, Play, Radio } from 'lucide-react';
import { GlassPillButton, SpotlightTiltCard, WhitePillButton } from '../components/GlassButton';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import { AUDIUS_GENRES, fetchAudiusTrending } from '../providers/audius';
import type { ChartCategory } from '../providers/charts';
import type { Track } from '../types/music';

const EXPLORE_MODES: Array<{ id: ChartCategory | 'indie'; label: string }> = [
  { id: 'viral-id', label: 'Viral Indonesia' },
  { id: 'viral-intl', label: 'Viral Internasional' },
  { id: 'pop-id', label: 'Pop Indonesia' },
  { id: 'asia', label: 'K-Pop & Asia' },
  { id: 'rnb', label: 'R&B & Soul' },
  { id: 'indie', label: 'Indie & Remix (Full • Audius)' },
];

export const ExploreView: React.FC = () => {
  const {
    charts,
    audiusTracks,
    refreshAudius,
    playlists,
    openPlaylist,
    playTrack,
    setScModalOpen,
    settings,
  } = usePlayer();
  const [mode, setMode] = useState<ChartCategory | 'indie'>('viral-id');
  const [audiusGenre, setAudiusGenre] = useState<string>('All');
  const [genreTracks, setGenreTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (mode !== 'indie') return;
    if (audiusGenre === 'All') {
      if (audiusTracks.length === 0) void refreshAudius();
      setGenreTracks([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void fetchAudiusTrending({ genre: audiusGenre, limit: 20, apiKey: settings.audius.apiKey })
      .then((res) => {
        if (!cancelled) setGenreTracks(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, audiusGenre, audiusTracks.length, refreshAudius, settings.audius.apiKey]);

  const list =
    mode === 'viral-id'
      ? charts.viralId
      : mode === 'viral-intl'
      ? charts.viralIntl
      : mode === 'pop-id'
      ? charts.popId
      : mode === 'asia'
      ? charts.asia
      : mode === 'rnb'
      ? charts.rnb
      : audiusGenre === 'All'
      ? audiusTracks
      : genreTracks;

  return (
    <div className="space-y-6 pb-8">
      {/* SoundCloud Spotlight */}
      <div className="glass-panel flex flex-col items-start justify-between gap-4 overflow-hidden rounded-[26px] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex w-full min-w-0 items-start gap-3.5 sm:w-auto">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-500/25 text-orange-200 ring-1 ring-orange-300/35">
            <Cloud size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-glass-shadow text-lg font-bold text-white">SoundCloud Bridge</h2>
            <p className="text-xs text-white/80">
              Tempel link lagu/playlist SoundCloud publik untuk streaming langsung (termasuk remix &amp; unreleased) lengkap dengan lirik LRCLIB.
            </p>
          </div>
        </div>
        <WhitePillButton onClick={() => setScModalOpen(true)}>
          <Cloud size={15} /> Import SoundCloud Link
        </WhitePillButton>
      </div>

      {/* Category Pills */}
      <section>
        <h2 className="text-glass-shadow mb-3 text-[16px] font-bold text-white">Jelajahi Chart</h2>
        <div className="flex flex-wrap gap-2">
          {EXPLORE_MODES.map((m) => (
            <GlassPillButton key={m.id} active={mode === m.id} onClick={() => setMode(m.id)}>
              {m.id === 'indie' && <Radio size={12} />}
              {m.label}
            </GlassPillButton>
          ))}
        </div>
      </section>

      {mode === 'indie' && (
        <div className="flex flex-wrap gap-1.5">
          {AUDIUS_GENRES.map((g) => (
            <GlassPillButton key={g} active={audiusGenre === g} onClick={() => setAudiusGenre(g)}>
              {g}
            </GlassPillButton>
          ))}
        </div>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-glass-shadow flex items-center gap-2 text-[16px] font-bold text-white">
            <span>{EXPLORE_MODES.find((x) => x.id === mode)?.label}</span>
            {loading && <Loader2 size={15} className="animate-spin" />}
          </h2>
          {list.length > 0 && (
            <button
              type="button"
              onClick={() => playTrack(list[0], list.map((t) => t.id))}
              className="cursor-pointer text-xs font-semibold text-white/85 hover:text-white"
            >
              Play all
            </button>
          )}
        </div>
        <div className="glass-panel rounded-[24px] p-2">
          {loading && list.length === 0 ? (
            <p className="py-8 text-center text-xs text-white/75">Memuat lagu...</p>
          ) : list.length === 0 ? (
            <p className="py-8 text-center text-xs text-white/75">
              Belum ada lagu termuat. Pastikan koneksi internet aktif.
            </p>
          ) : (
            list.map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} queueIds={list.map((x) => x.id)} />
            ))
          )}
        </div>
      </section>

      <section>
        <h2 className="text-glass-shadow mb-3 text-[16px] font-bold text-white">Your Playlists</h2>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {playlists.slice(0, 6).map((pl) => (
            <SpotlightTiltCard
              key={pl.id}
              disabled={settings.liteGlass}
              onClick={() => openPlaylist(pl.id)}
              className="flex cursor-pointer items-center gap-3.5 rounded-[22px] p-3"
            >
              <img
                src={pl.cover}
                alt={pl.name}
                className="h-14 w-14 shrink-0 rounded-2xl border border-white/30 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-glass-shadow truncate text-sm font-bold text-white">{pl.name}</p>
                <p className="truncate text-xs text-white/70">{pl.trackIds.length} tracks</p>
              </div>
              <Play size={15} className="mr-1 shrink-0 fill-white text-white/85" />
            </SpotlightTiltCard>
          ))}
        </div>
      </section>
    </div>
  );
};
