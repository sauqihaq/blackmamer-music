import React, { useEffect, useMemo, useState } from 'react';
import { Cloud, ExternalLink, Loader2, Play, Radio, Search, Server } from 'lucide-react';
import { SoundCloudNotConfiguredError, searchSoundCloudOfficial } from '../audio/soundcloudWidget';
import { GlassPillButton, SpotlightTiltCard, WhitePillButton } from '../components/GlassButton';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import { searchAudiusTracks } from '../providers/audius';
import { searchMainstreamTracks } from '../providers/charts';
import { isSubsonicConfigured, searchSubsonicSongs } from '../providers/subsonic';
import { openExternalUrl } from '../services/platform';
import type { SoundCloudSearchResult, Track } from '../types/music';
import { formatTime, isValidSoundCloudUrl } from '../utils/format';

type FilterChip = 'All' | 'Hits' | 'Library' | 'SoundCloud' | 'Audius' | 'Server';
const CHIPS: FilterChip[] = ['All', 'Hits', 'Library', 'SoundCloud', 'Audius', 'Server'];

const QUICK_SEARCH_CARDS = [
  'Bernadya',
  'Tulus',
  'Hindia',
  'Juicy Luicy',
  'The Weeknd',
  'Olivia Rodrigo',
  'The 1975',
  'BTS',
];

export const SearchView: React.FC = () => {
  const {
    tracks,
    playlists,
    openPlaylist,
    addSoundCloudUrl,
    addSoundCloudResult,
    setScModalOpen,
    setView,
    settings,
  } = usePlayer();
  const [query, setQuery] = useState('');
  const [chip, setChip] = useState<FilterChip>('All');

  const [mainstreamResults, setMainstreamResults] = useState<Track[]>([]);
  const [mainstreamLoading, setMainstreamLoading] = useState(false);

  const [audiusResults, setAudiusResults] = useState<Track[]>([]);
  const [audiusLoading, setAudiusLoading] = useState(false);

  const [subResults, setSubResults] = useState<Track[]>([]);
  const [scResults, setScResults] = useState<SoundCloudSearchResult[]>([]);
  const [scLoading, setScLoading] = useState(false);
  const [scError, setScError] = useState('');
  const [scNotConfigured, setScNotConfigured] = useState(false);

  const q = query.trim();
  const ql = q.toLowerCase();
  const isScUrl = isValidSoundCloudUrl(q);
  const hasScApi = Boolean(
    settings.soundcloud.proxyUrl.trim() ||
      settings.soundcloud.accessToken.trim() ||
      settings.soundcloud.clientId.trim()
  );
  const hasSubsonic = isSubsonicConfigured(settings.subsonic);

  // Instant debounced live search: Mainstream (iTunes/Deezer) + SoundCloud (when API configured) + Audius + Subsonic
  useEffect(() => {
    if (q.length < 2 || isScUrl) {
      setMainstreamResults([]);
      setAudiusResults([]);
      setSubResults([]);
      setScResults([]);
      setScError('');
      setMainstreamLoading(false);
      setAudiusLoading(false);
      return;
    }
    let cancelled = false;
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      setMainstreamLoading(true);
      void searchMainstreamTracks(q, { limit: 14, signal: ac.signal })
        .then((res) => { if (!cancelled) setMainstreamResults(res); })
        .catch(() => {})
        .finally(() => { if (!cancelled) setMainstreamLoading(false); });

      if (hasScApi) {
        setScLoading(true);
        setScError('');
        void searchSoundCloudOfficial(q, settings.soundcloud)
          .then((res) => {
            if (!cancelled) {
              setScNotConfigured(false);
              setScResults(res);
            }
          })
          .catch((err) => {
            if (cancelled) return;
            if (err instanceof SoundCloudNotConfiguredError) {
              setScNotConfigured(true);
              setScError('');
            } else {
              setScNotConfigured(false);
              setScError(err instanceof Error ? err.message : 'SoundCloud search failed.');
            }
          })
          .finally(() => { if (!cancelled) setScLoading(false); });
      }

      if (settings.audius.enabled) {
        setAudiusLoading(true);
        void searchAudiusTracks(q, { limit: 8, apiKey: settings.audius.apiKey, signal: ac.signal })
          .then((res) => { if (!cancelled) setAudiusResults(res); })
          .catch(() => {})
          .finally(() => { if (!cancelled) setAudiusLoading(false); });
      }
      if (hasSubsonic) {
        void searchSubsonicSongs(settings.subsonic, q)
          .then((res) => { if (!cancelled) setSubResults(res); })
          .catch(() => {});
      }
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [q, isScUrl, hasScApi, settings.soundcloud, settings.audius.enabled, settings.audius.apiKey, hasSubsonic, settings.subsonic]);

  const localMatches = useMemo(() => {
    if (!ql) return [];
    return tracks.filter(
      (t) =>
        t.source !== 'audius' &&
        t.source !== 'chart' &&
        (t.title.toLowerCase().includes(ql) ||
          t.artist.toLowerCase().includes(ql) ||
          t.genre.toLowerCase().includes(ql) ||
          t.album.toLowerCase().includes(ql))
    );
  }, [tracks, ql]);

  const matchedPlaylists = useMemo(() => {
    if (!ql) return [];
    return playlists.filter((p) => p.name.toLowerCase().includes(ql));
  }, [playlists, ql]);

  const runSoundCloudAction = async () => {
    if (!q) return;
    if (isScUrl) {
      setScLoading(true);
      setScError('');
      try {
        await addSoundCloudUrl(q, true);
        setQuery('');
      } catch (err) {
        setScError(err instanceof Error ? err.message : 'Failed to import SoundCloud URL.');
      } finally {
        setScLoading(false);
      }
      return;
    }
    if (!hasScApi) return;
    setScLoading(true);
    setScError('');
    try {
      const res = await searchSoundCloudOfficial(q, settings.soundcloud);
      setScNotConfigured(false);
      setScResults(res);
    } catch (err) {
      if (err instanceof SoundCloudNotConfiguredError) {
        setScNotConfigured(true);
        setScError('');
      } else {
        setScNotConfigured(false);
        setScError(err instanceof Error ? err.message : 'SoundCloud search failed.');
      }
    } finally {
      setScLoading(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSoundCloudAction();
        }}
        className="glass-panel flex items-center gap-3 rounded-full px-5 py-3"
      >
        <Search size={18} className="shrink-0 text-white/85" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any song or artist (Audius, Library, Server) or paste SoundCloud URL..."
          className="flex-1 bg-transparent text-sm text-white placeholder-white/55 outline-none"
        />
        {(isScUrl || (hasScApi && q)) && (
          <WhitePillButton compact type="submit" disabled={scLoading}>
            {scLoading ? <Loader2 size={12} className="animate-spin" /> : <Cloud size={12} />}
            {isScUrl ? 'Import' : 'Search SC'}
          </WhitePillButton>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {CHIPS.map((c) => (
          <GlassPillButton key={c} active={chip === c} onClick={() => setChip(c)}>
            {c === 'SoundCloud' && <Cloud size={12} />}
            {c === 'Audius' && <Radio size={12} />}
            {c === 'Server' && <Server size={12} />}
            {c}
          </GlassPillButton>
        ))}
      </div>

      {!ql ? (
        <section>
          <h2 className="text-glass-shadow mb-3 text-[16px] font-bold text-white">
            Pencarian Populer
          </h2>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {QUICK_SEARCH_CARDS.map((artist) => (
              <SpotlightTiltCard
                key={artist}
                tilt={!settings.liteGlass}
                disabled={settings.liteGlass}
                onClick={() => setQuery(artist)}
                className="flex h-28 cursor-pointer flex-col justify-end rounded-[22px] p-4"
              >
                <p className="text-glass-shadow text-base font-bold text-white">{artist}</p>
              </SpotlightTiltCard>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          {/* Mainstream Hits (iTunes ID / Deezer) */}
          {(chip === 'All' || chip === 'Hits') && (
            <section>
              <h2 className="text-glass-shadow mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
                Lagu Populer ({mainstreamResults.length})
                {mainstreamLoading && <Loader2 size={13} className="animate-spin" />}
              </h2>
              <div className="glass-panel rounded-[24px] p-2">
                {mainstreamLoading && mainstreamResults.length === 0 ? (
                  <p className="py-6 text-center text-xs text-white/70">Mencari lagu...</p>
                ) : mainstreamResults.length === 0 ? (
                  <p className="py-5 text-center text-xs text-white/65">
                    Tidak ada hasil untuk &ldquo;{q}&rdquo;.
                  </p>
                ) : (
                  mainstreamResults.map((t, i) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={i}
                      queueIds={mainstreamResults.map((x) => x.id)}
                    />
                  ))
                )}
              </div>
            </section>
          )}

          {/* Live Audius Full-Track Results */}
          {(chip === 'All' || chip === 'Audius') && settings.audius.enabled && (
            <section>
              <h2 className="text-glass-shadow mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
                <Radio size={14} /> Indie &amp; Remix — Full Track ({audiusResults.length})
                {audiusLoading && <Loader2 size={13} className="animate-spin" />}
              </h2>
              <div className="glass-panel rounded-[24px] p-2">
                {audiusLoading && audiusResults.length === 0 ? (
                  <p className="py-6 text-center text-xs text-white/70">Searching Audius...</p>
                ) : audiusResults.length === 0 ? (
                  <p className="py-5 text-center text-xs text-white/65">
                    No Audius tracks matched &ldquo;{q}&rdquo;.
                  </p>
                ) : (
                  audiusResults.map((t, i) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={i}
                      queueIds={audiusResults.map((x) => x.id)}
                    />
                  ))
                )}
              </div>
            </section>
          )}

          {/* Local / Library */}
          {(chip === 'All' || chip === 'Library') && (localMatches.length > 0 || chip === 'Library') && (
            <section>
              <h2 className="text-glass-shadow mb-2.5 text-sm font-bold text-white">
                Your Library ({localMatches.length})
              </h2>
              <div className="glass-panel rounded-[24px] p-2">
                {localMatches.length === 0 ? (
                  <p className="py-5 text-center text-xs text-white/65">
                    No local or saved tracks matched &ldquo;{q}&rdquo;.
                  </p>
                ) : (
                  localMatches.map((t, i) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={i}
                      queueIds={localMatches.map((x) => x.id)}
                    />
                  ))
                )}
              </div>
            </section>
          )}

          {/* Subsonic / Navidrome */}
          {(chip === 'All' || chip === 'Server') && (hasSubsonic || chip === 'Server') && (
            <section>
              <h2 className="text-glass-shadow mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
                <Server size={14} /> Subsonic / Navidrome ({subResults.length})
              </h2>
              <div className="glass-panel rounded-[24px] p-3">
                {!hasSubsonic ? (
                  <p className="text-xs text-white/75">
                    Connect your own Navidrome / OpenSubsonic server in{' '}
                    <button
                      type="button"
                      onClick={() => setView('settings')}
                      className="cursor-pointer font-semibold text-white underline"
                    >
                      Settings
                    </button>{' '}
                    to search your entire private collection.
                  </p>
                ) : subResults.length === 0 ? (
                  <p className="py-3 text-center text-xs text-white/65">No matches on server.</p>
                ) : (
                  subResults.map((t, i) => (
                    <TrackRow key={t.id} track={t} index={i} queueIds={subResults.map((x) => x.id)} />
                  ))
                )}
              </div>
            </section>
          )}

          {/* Playlists */}
          {chip === 'All' && matchedPlaylists.length > 0 && (
            <section>
              <h2 className="text-glass-shadow mb-2.5 text-sm font-bold text-white">Playlists</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {matchedPlaylists.map((pl) => (
                  <SpotlightTiltCard
                    key={pl.id}
                    disabled={settings.liteGlass}
                    onClick={() => openPlaylist(pl.id)}
                    className="cursor-pointer rounded-[20px] p-3"
                  >
                    <img
                      src={pl.cover}
                      alt={pl.name}
                      className="aspect-square w-full rounded-xl border border-white/25 object-cover"
                    />
                    <p className="mt-2 truncate text-xs font-bold text-white">{pl.name}</p>
                  </SpotlightTiltCard>
                ))}
              </div>
            </section>
          )}

          {/* SoundCloud Official */}
          {(chip === 'All' || chip === 'SoundCloud') && (
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-glass-shadow flex items-center gap-2 text-sm font-bold text-white">
                  <Cloud size={15} className="text-orange-300" /> SoundCloud
                </h2>
                <button
                  type="button"
                  onClick={() => setScModalOpen(true)}
                  className="cursor-pointer text-xs font-semibold text-white/80 underline hover:text-white"
                >
                  Paste URL
                </button>
              </div>
              <div className="glass-panel rounded-[24px] p-4">
                {scError && <p className="mb-2 text-xs text-red-300">{scError}</p>}
                {!hasScApi || scNotConfigured ? (
                  <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                    <p className="text-xs text-white/80">
                      {scNotConfigured ? (
                        <>
                          SoundCloud proxy sudah terhubung, tetapi <code>SOUNDCLOUD_CLIENT_ID</code> &amp;{' '}
                          <code>SOUNDCLOUD_CLIENT_SECRET</code> belum ditambahkan di Vercel Environment Variables.
                          Sementara itu, kamu tetap bisa buka SoundCloud lalu paste link lagu langsung di sini.
                        </>
                      ) : (
                        <>
                          For live SoundCloud keyword search inside the app, configure your official SoundCloud
                          Developer proxy/token in{' '}
                          <button
                            type="button"
                            onClick={() => setView('settings')}
                            className="cursor-pointer font-semibold text-white underline"
                          >
                            Settings
                          </button>
                          . Or open SoundCloud and paste any track link directly here.
                        </>
                      )}
                    </p>
                    <WhitePillButton
                      compact
                      onClick={() =>
                        void openExternalUrl(`https://soundcloud.com/search?q=${encodeURIComponent(q)}`)
                      }
                    >
                      <ExternalLink size={12} /> Open SoundCloud
                    </WhitePillButton>
                  </div>
                ) : scLoading && scResults.length === 0 ? (
                  <p className="flex items-center justify-center gap-2 py-4 text-xs text-white/75">
                    <Loader2 size={13} className="animate-spin" /> Mencari di SoundCloud...
                  </p>
                ) : scResults.length === 0 ? (
                  <p className="text-xs text-white/70">
                    Tidak ada hasil SoundCloud untuk &ldquo;{q}&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {scResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addSoundCloudResult(item, true)}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-white/12"
                      >
                        <img
                          src={item.cover}
                          alt={item.title}
                          className="h-10 w-10 rounded-xl border border-white/25 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                          <p className="truncate text-[11px] text-white/70">{item.artist}</p>
                        </div>
                        <span className="text-[11px] text-white/65 tabular-nums">
                          {formatTime(item.duration)}
                        </span>
                        <Play size={13} className="fill-white text-white" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
