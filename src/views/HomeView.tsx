import React, { useRef, useState } from 'react';
import { FolderOpen, Link2, Pause, Play, PlaySquare, RefreshCw } from 'lucide-react';
import {
  GlassCircleButton,
  GlassPillButton,
  SpotlightTiltCard,
  WhitePillButton,
} from '../components/GlassButton';
import { HeartBurstButton } from '../components/HeartBurstButton';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import type { ChartCategory } from '../providers/charts';
import type { Track } from '../types/music';

const CHART_TABS: Array<{ id: ChartCategory; label: string }> = [
  { id: 'viral-id', label: 'Viral Indo' },
  { id: 'viral-intl', label: 'Internasional' },
  { id: 'pop-id', label: 'Pop Indo' },
  { id: 'asia', label: 'K-Pop & Asia' },
  { id: 'rnb', label: 'R&B & Soul' },
];

export const HomeView: React.FC = () => {
  const {
    tracks,
    remoteTracks,
    charts,
    loadingCharts,
    refreshCharts,
    recentIds,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    isLiked,
    toggleLike,
    openSoundCloudForTrack,
    setScModalOpen,
    importLocalFiles,
    settings,
  } = usePlayer();
  const [chartTab, setChartTab] = useState<ChartCategory>('viral-id');
  const folderRef = useRef<HTMLInputElement | null>(null);

  const featured: Track | undefined =
    charts.viralId[0] ?? charts.viralIntl[0] ?? tracks[0];

  const recentTracks = recentIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is Track => Boolean(t));

  const quickPicks = (
    recentTracks.length >= 3 ? recentTracks : charts.viralId.slice(1, 4)
  ).slice(0, 3);
  const viralIndoRow = charts.viralId.slice(0, 4);
  const viralIntlRow = charts.viralIntl.slice(0, 4);
  const popIndoRow = charts.popId.slice(0, 4);

  const activeChartTracks =
    chartTab === 'viral-id'
      ? charts.viralId
      : chartTab === 'viral-intl'
      ? charts.viralIntl
      : chartTab === 'pop-id'
      ? charts.popId
      : chartTab === 'asia'
      ? charts.asia
      : charts.rnb;

  const displayChart = activeChartTracks.length > 0 ? activeChartTracks.slice(0, 15) : tracks.slice(0, 10);
  const hasCharts = charts.viralId.length > 0 || charts.viralIntl.length > 0;

  const renderCardGrid = (title: string, subtitle: string, items: Track[], tabTarget?: ChartCategory) => {
    if (items.length === 0) return null;
    const ids = items.map((t) => t.id);
    return (
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-glass-shadow text-[16px] font-bold text-white">{title}</h2>
            <p className="text-glass-shadow text-[11px] text-white/75">{subtitle}</p>
          </div>
          {tabTarget && (
            <button
              type="button"
              onClick={() => {
                setChartTab(tabTarget);
                document.getElementById('home-top-charts')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-glass-shadow shrink-0 cursor-pointer text-xs font-semibold text-white/80 hover:text-white"
            >
              Lihat chart
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          {items.map((track) => {
            const active = currentTrack?.id === track.id && isPlaying;
            return (
              <SpotlightTiltCard
                key={track.id}
                tilt={!settings.liteGlass}
                disabled={settings.liteGlass}
                onClick={() => (currentTrack?.id === track.id ? togglePlay() : playTrack(track, ids))}
                className="group cursor-pointer rounded-[20px] p-2.5"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-[13px] border border-white/25 bg-black/30">
                  <img
                    src={track.cover}
                    alt={track.title}
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/covers/cover-vinyl.webp';
                    }}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  {track.isPreview && (
                    <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[9.5px] font-semibold text-white/95 backdrop-blur-sm">
                      30s
                    </span>
                  )}
                  <div className="absolute right-2 bottom-2 translate-y-1 opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">
                    <GlassCircleButton size="sm" active label={`Play ${track.title}`}>
                      {active ? (
                        <Pause size={13} className="fill-[#090a0d] text-[#090a0d]" />
                      ) : (
                        <Play size={13} className="ml-0.5 fill-[#090a0d] text-[#090a0d]" />
                      )}
                    </GlassCircleButton>
                  </div>
                </div>
                <p className="text-glass-shadow mt-2.5 truncate px-0.5 text-[13.5px] font-semibold text-white">
                  {track.title}
                </p>
                <p className="truncate px-0.5 text-[11.5px] text-white/75">{track.artist}</p>
              </SpotlightTiltCard>
            );
          })}
        </div>
      </section>
    );
  };

  if (!featured) return null;
  const featPlaying = currentTrack?.id === featured.id && isPlaying;
  const viralIds = charts.viralId.map((t) => t.id);

  return (
    <div className="min-w-0 space-y-6 pb-8">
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

      {/* Featured #1 Viral Indonesia Hero Banner */}
      <SpotlightTiltCard
        disabled={settings.liteGlass}
        className="flex w-full min-w-0 flex-col-reverse items-start justify-between gap-4 overflow-hidden rounded-[26px] p-5 sm:flex-row sm:items-center sm:p-7"
      >
        <div className="w-full min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-glass-shadow text-[11px] font-bold tracking-[0.16em] text-white/90 uppercase">
              {hasCharts ? '#1 Viral Indonesia' : 'Featured'}
            </span>
            {featured.isPreview && (
              <span className="rounded-full border border-white/25 bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white/85">
                Preview 30 dtk
              </span>
            )}
          </div>
          <h1 className="text-glass-shadow mt-1.5 line-clamp-2 break-words text-2xl leading-tight font-bold tracking-tight text-white sm:line-clamp-none sm:truncate sm:text-4xl">
            {featured.title}
          </h1>
          <p className="text-glass-shadow mt-1 truncate text-sm text-white/85">
            {featured.artist} • {featured.genre}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <WhitePillButton
              onClick={() => {
                if (currentTrack?.id === featured.id) togglePlay();
                else playTrack(featured, viralIds.length ? viralIds : tracks.map((t) => t.id));
              }}
            >
              {featPlaying ? (
                <>
                  <Pause size={15} className="fill-current" /> Pause
                </>
              ) : (
                <>
                  <Play size={15} className="fill-current" /> Play Now
                </>
              )}
            </WhitePillButton>
            <HeartBurstButton
              liked={isLiked(featured.id)}
              onToggle={() => toggleLike(featured.id)}
              size="lg"
            />
            <button
              type="button"
              onClick={() =>
                featured.isPreview ? openSoundCloudForTrack(featured) : setScModalOpen(true)
              }
              className="glass-card inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-white/95 hover:text-white"
            >
              {featured.isPreview ? (
                <PlaySquare size={14} className="text-red-400" />
              ) : (
                <Link2 size={14} className="text-white" />
              )}
              <span>{featured.isPreview ? 'Full via YouTube' : 'Paste Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => folderRef.current?.click()}
              className="glass-card hidden cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-white/95 hover:text-white xl:inline-flex"
            >
              <FolderOpen size={14} />
              <span>Folder MP3</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => playTrack(featured, viralIds.length ? viralIds : undefined)}
          className="group relative h-32 w-32 shrink-0 cursor-pointer overflow-hidden rounded-[20px] border border-white/35 bg-black/30 shadow-[0_14px_30px_rgba(0,0,0,0.45)] sm:h-40 sm:w-40"
        >
          <img
            src={featured.cover}
            alt={featured.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        </button>
      </SpotlightTiltCard>

      {/* Sedang Naik / Terakhir Diputar (single balanced 3-pill row keeping vinyl visible) */}
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-glass-shadow min-w-0 truncate text-[16px] font-bold text-white">
            {recentTracks.length >= 3 ? 'Terakhir Diputar' : 'Sedang Viral Hari Ini'}
          </h2>
          <button
            type="button"
            onClick={() => void refreshCharts(true)}
            disabled={loadingCharts}
            className="text-glass-shadow inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white"
          >
            <RefreshCw size={12} className={loadingCharts ? 'animate-spin' : ''} />
            {loadingCharts ? 'Memuat...' : 'Refresh Chart'}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(quickPicks.length > 0 ? quickPicks : tracks.slice(0, 3)).map((track) => {
            const active = currentTrack?.id === track.id && isPlaying;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => (currentTrack?.id === track.id ? togglePlay() : playTrack(track))}
                className="glass-card glass-spotlight group flex h-[56px] w-full min-w-0 cursor-pointer items-center gap-3 rounded-full p-2 pr-4 text-left"
              >
                <img
                  src={track.cover}
                  alt={track.title}
                  loading="lazy"
                  className="h-10 w-10 shrink-0 rounded-full border border-white/30 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-glass-shadow truncate text-[13px] font-semibold text-white">
                    {track.title}
                  </p>
                  <p className="truncate text-[10.5px] text-white/75">{track.artist}</p>
                </div>
                <span className="opacity-0 transition group-hover:opacity-100">
                  {active ? (
                    <Pause size={14} className="fill-white text-white" />
                  ) : (
                    <Play size={14} className="fill-white text-white" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Curated remote catalog (public/catalog.json) when populated */}
      {remoteTracks.length > 0 &&
        renderCardGrid('Pilihan Blackmamer', 'Koleksi pilihan YouTube & SoundCloud', remoteTracks.slice(0, 8))}

      {/* Mainstream Chart Carousels */}
      {renderCardGrid('Viral Indonesia', 'Chart resmi paling banyak diputar di Indonesia', viralIndoRow, 'viral-id')}
      {renderCardGrid('Viral Internasional', 'Hits global yang sedang mendunia saat ini', viralIntlRow, 'viral-intl')}
      {renderCardGrid('Pop & Hits Indonesia', 'Bernadya, Tulus, Juicy Luicy, Hindia, Nadin Amizah & lainnya', popIndoRow, 'pop-id')}

      {/* Interactive Top Charts with Category Switcher */}
      <section id="home-top-charts">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-glass-shadow text-[16px] font-bold text-white">Top Charts</h2>
          <div className="flex flex-wrap gap-1.5">
            {CHART_TABS.map((t) => (
              <GlassPillButton key={t.id} active={chartTab === t.id} onClick={() => setChartTab(t.id)}>
                {t.label}
              </GlassPillButton>
            ))}
          </div>
        </div>
        <div className="glass-panel min-w-0 rounded-[24px] p-2">
          {loadingCharts && displayChart.length === 0 ? (
            <p className="py-8 text-center text-xs text-white/75">Memuat chart resmi...</p>
          ) : (
            displayChart.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                queueIds={displayChart.map((t) => t.id)}
              />
            ))
          )}
        </div>
        {hasCharts && (
          <p className="text-glass-shadow mt-2 break-words px-2 text-[11px] text-white/70">
            Daftar chart diambil dari Apple iTunes &amp; Deezer. Saat diklik, lagu otomatis diputar <strong>full lewat YouTube resmi</strong> (jika <code>YOUTUBE_API_KEY</code> gratis sudah dipasang di Vercel; hasil disimpan di cache biar hemat kuota) — atau fallback ke preview 30 dtk / Paste Link manual.
          </p>
        )}
      </section>
    </div>
  );
};
