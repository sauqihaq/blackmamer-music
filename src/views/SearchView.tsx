import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardPaste,
  Cloud,
  ExternalLink,
  Loader2,
  Play,
  PlaySquare,
  Radio,
  Search,
  Server,
} from 'lucide-react';
import { SoundCloudNotConfiguredError, searchSoundCloudOfficial } from '../audio/soundcloudWidget';
import { YouTubeNotConfiguredError, searchYouTubeOfficial } from '../audio/youtubePlayer';
import { GlassPillButton, SpotlightTiltCard, WhitePillButton } from '../components/GlassButton';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import { searchAudiusTracks } from '../providers/audius';
import { searchMainstreamTracks } from '../providers/charts';
import { isSubsonicConfigured, searchSubsonicSongs } from '../providers/subsonic';
import { useCommunitySearch } from '../services/community';
import { openExternalUrl } from '../services/platform';
import type { SoundCloudSearchResult, Track, YouTubeSearchResult } from '../types/music';
import { formatTime, isValidSoundCloudUrl, isValidYouTubeUrl } from '../utils/format';

type FilterChip = 'All' | 'Hits' | 'YouTube' | 'SoundCloud' | 'Audius' | 'Library' | 'Server';
const CHIPS: FilterChip[] = ['All', 'Hits', 'YouTube', 'SoundCloud', 'Audius', 'Library', 'Server'];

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
    addYouTubeUrl,
    addYouTubeResult,
    setScModalOpen,
    setView,
    settings,
    showToast,
  } = usePlayer();
  const [query, setQuery] = useState('');
  const [chip, setChip] = useState<FilterChip>('All');

  const [mainstreamResults, setMainstreamResults] = useState<Track[]>([]);
  const [mainstreamLoading, setMainstreamLoading] = useState(false);

  const [audiusResults, setAudiusResults] = useState<Track[]>([]);
  const [audiusLoading, setAudiusLoading] = useState(false);

  const [subResults, setSubResults] = useState<Track[]>([]);

  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState('');
  const [ytNotConfigured, setYtNotConfigured] = useState(false);
  const [ytSearchedQuery, setYtSearchedQuery] = useState('');
  const ytReqRef = useRef(0);

  const [scResults, setScResults] = useState<SoundCloudSearchResult[]>([]);
  const [scLoading, setScLoading] = useState(false);
  const [scError, setScError] = useState('');
  const [scNotConfigured, setScNotConfigured] = useState(false);
  const [pasting, setPasting] = useState(false);

  const q = query.trim();
  const ql = q.toLowerCase();
  const isScUrl = isValidSoundCloudUrl(q);
  const isYtUrl = isValidYouTubeUrl(q);
  const isAnyUrl = isScUrl || isYtUrl;

  const showCommunity = !isAnyUrl && (chip === 'All' || chip === 'SoundCloud');
  const community = useCommunitySearch(showCommunity ? q : '');

  const hasYtApi =
    settings.youtube.enabled &&
    Boolean(settings.youtube.proxyUrl.trim() || settings.youtube.apiKey.trim());
  const hasScApi = Boolean(
    settings.soundcloud.proxyUrl.trim() ||
      settings.soundcloud.accessToken.trim() ||
      settings.soundcloud.clientId.trim()
  );
  const hasSubsonic = isSubsonicConfigured(settings.subsonic);

  // Instant debounced search for zero-quota-cost providers (iTunes/Deezer, Audius, Subsonic, optional SC)
  useEffect(() => {
    if (q.length < 2 || isAnyUrl) {
      setMainstreamResults([]);
      setAudiusResults([]);
      setSubResults([]);
      setScResults([]);
      setScError('');
      setMainstreamLoading(false);
      setAudiusLoading(false);
      if (q.length < 2) {
        setYtResults([]);
        setYtError('');
        setYtSearchedQuery('');
      }
      return;
    }
    let cancelled = false;
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      setMainstreamLoading(true);
      void searchMainstreamTracks(q, { limit: 14, signal: ac.signal })
        .then((res) => {
          if (!cancelled) setMainstreamResults(res);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setMainstreamLoading(false);
        });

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
          .finally(() => {
            if (!cancelled) setScLoading(false);
          });
      }

      if (settings.audius.enabled) {
        setAudiusLoading(true);
        void searchAudiusTracks(q, { limit: 8, apiKey: settings.audius.apiKey, signal: ac.signal })
          .then((res) => {
            if (!cancelled) setAudiusResults(res);
          })
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setAudiusLoading(false);
          });
      }
      if (hasSubsonic) {
        void searchSubsonicSongs(settings.subsonic, q)
          .then((res) => {
            if (!cancelled) setSubResults(res);
          })
          .catch(() => {});
      }
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [
    q,
    isAnyUrl,
    hasScApi,
    settings.soundcloud,
    settings.audius.enabled,
    settings.audius.apiKey,
    hasSubsonic,
    settings.subsonic,
  ]);

  // Quota-aware YouTube search (runs on Enter, clicking "Cari YouTube", or when on YouTube chip)
  const runYouTubeSearch = useCallback(
    async (term: string) => {
      const clean = term.trim();
      if (clean.length < 2 || !hasYtApi) return;
      const reqId = ++ytReqRef.current;
      setYtLoading(true);
      setYtError('');
      try {
        const res = await searchYouTubeOfficial(clean, settings.youtube);
        if (reqId !== ytReqRef.current) return;
        setYtNotConfigured(false);
        setYtResults(res);
        setYtSearchedQuery(clean.toLowerCase());
      } catch (err) {
        if (reqId !== ytReqRef.current) return;
        if (err instanceof YouTubeNotConfiguredError) {
          setYtNotConfigured(true);
          setYtError('');
        } else {
          setYtNotConfigured(false);
          setYtError(err instanceof Error ? err.message : 'Pencarian YouTube gagal.');
        }
      } finally {
        if (reqId === ytReqRef.current) setYtLoading(false);
      }
    },
    [hasYtApi, settings.youtube]
  );

  // When user switches directly to the YouTube tab, run search once after a gentle pause
  useEffect(() => {
    if (chip !== 'YouTube' || q.length < 2 || isAnyUrl || !hasYtApi || ytNotConfigured) return;
    if (ytSearchedQuery === ql) return;
    const t = window.setTimeout(() => {
      void runYouTubeSearch(q);
    }, 650);
    return () => window.clearTimeout(t);
  }, [chip, q, ql, isAnyUrl, hasYtApi, ytNotConfigured, ytSearchedQuery, runYouTubeSearch]);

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

  const importDirectLink = async (raw: string) => {
    const clean = raw.trim();
    if (isValidYouTubeUrl(clean)) {
      setYtLoading(true);
      setYtError('');
      try {
        await addYouTubeUrl(clean, true);
        setQuery('');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat link YouTube.';
        setYtError(msg);
        showToast(msg, 'error');
      } finally {
        setYtLoading(false);
      }
      return true;
    }
    if (isValidSoundCloudUrl(clean)) {
      setScLoading(true);
      setScError('');
      try {
        await addSoundCloudUrl(clean, true);
        setQuery('');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat link SoundCloud.';
        setScError(msg);
        showToast(msg, 'error');
      } finally {
        setScLoading(false);
      }
      return true;
    }
    return false;
  };

  const handlePasteAndPlay = async () => {
    setPasting(true);
    try {
      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) {
        showToast('Clipboard kosong. Salin dulu link YouTube atau SoundCloud.', 'error');
        return;
      }
      const ok = await importDirectLink(clip);
      if (!ok) {
        showToast('Clipboard bukan link YouTube / SoundCloud yang valid.', 'error');
      }
    } catch {
      setScModalOpen(true);
    } finally {
      setPasting(false);
    }
  };

  const handleSubmit = async () => {
    if (!q) return;
    if (isAnyUrl) {
      await importDirectLink(q);
      return;
    }
    if (hasYtApi && !ytNotConfigured) {
      void runYouTubeSearch(q);
    }
    if (hasScApi && !scNotConfigured) {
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
    }
  };

  const ytIsStale = ytSearchedQuery !== ql;

  const renderYouTubeSection = () => {
    if (!settings.youtube.enabled || (chip !== 'All' && chip !== 'YouTube')) return null;
    return (
      <section>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-glass-shadow flex items-center gap-2 text-sm font-bold text-white">
            <PlaySquare size={15} className="text-red-400" /> YouTube Resmi
            {ytSearchedQuery === ql && !ytLoading ? ` (${ytResults.length})` : ''}
            {ytLoading && <Loader2 size={13} className="animate-spin" />}
          </h2>
          <button
            type="button"
            onClick={() => void openExternalUrl(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-white/80 hover:text-white"
          >
            Buka YouTube <ExternalLink size={11} />
          </button>
        </div>

        <div className="glass-panel rounded-[24px] p-4">
          {ytError && <p className="mb-2 text-xs text-red-300">{ytError}</p>}

          {!hasYtApi || ytNotConfigured ? (
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-xs leading-relaxed text-white/80">
                Tempel link YouTube apa saja langsung jalan <strong>100% gratis</strong> tanpa API key. Untuk ketik &amp; cari langsung di sini, tambahkan <code>YOUTUBE_API_KEY</code> gratis (Google Cloud) di Vercel atau{' '}
                <button
                  type="button"
                  onClick={() => setView('settings')}
                  className="cursor-pointer font-semibold text-white underline"
                >
                  Settings
                </button>
                .
              </p>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={pasting}
                  onClick={() => void handlePasteAndPlay()}
                  className="glass-card inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <ClipboardPaste size={12} /> Paste &amp; Play
                </button>
                <WhitePillButton
                  compact
                  onClick={() =>
                    void openExternalUrl(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`)
                  }
                >
                  <ExternalLink size={12} /> Buka YouTube
                </WhitePillButton>
              </div>
            </div>
          ) : ytLoading && ytIsStale ? (
            <p className="flex items-center justify-center gap-2 py-4 text-xs text-white/75">
              <Loader2 size={13} className="animate-spin" /> Mencari di YouTube...
            </p>
          ) : ytIsStale ? (
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-xs text-white/80">
                Tekan <strong>Enter</strong> atau klik tombol di samping untuk mencari &ldquo;{q}&rdquo; di YouTube{' '}
                <span className="text-white/60">(hemat kuota gratis 10.000 unit/hari)</span>.
              </p>
              <WhitePillButton compact onClick={() => void runYouTubeSearch(q)}>
                <Search size={12} /> Cari YouTube
              </WhitePillButton>
            </div>
          ) : ytResults.length === 0 ? (
            <p className="text-xs text-white/70">
              Tidak ada video YouTube yang bisa di-embed untuk &ldquo;{q}&rdquo;.
            </p>
          ) : (
            <div className="space-y-1.5">
              {ytResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addYouTubeResult(item, true)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition hover:bg-white/12"
                >
                  <img
                    src={item.cover}
                    alt={item.title}
                    loading="lazy"
                    className="h-10 w-16 shrink-0 rounded-lg border border-white/25 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                    <p className="truncate text-[11px] text-white/70">{item.artist}</p>
                  </div>
                  {item.duration > 0 && (
                    <span className="text-[11px] text-white/65 tabular-nums">
                      {formatTime(item.duration)}
                    </span>
                  )}
                  <Play size={13} className="shrink-0 fill-white text-white" />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-5 pb-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        className="glass-panel flex items-center gap-2.5 rounded-full px-4 py-2.5 sm:px-5"
      >
        <Search size={18} className="shrink-0 text-white/85" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari lagu/artis, atau tempel link YouTube / SoundCloud..."
          className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder-white/55 outline-none"
        />
        {isAnyUrl ? (
          <WhitePillButton compact type="submit" disabled={ytLoading || scLoading}>
            {ytLoading || scLoading ? (
              <Loader2 size={12} className="animate-spin" />
            ) : isYtUrl ? (
              <PlaySquare size={12} />
            ) : (
              <Cloud size={12} />
            )}
            Import &amp; Play
          </WhitePillButton>
        ) : !q ? (
          <button
            type="button"
            disabled={pasting}
            onClick={() => void handlePasteAndPlay()}
            className="glass-card inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            title="Tempel link YouTube atau SoundCloud dari clipboard lalu langsung putar"
          >
            {pasting ? <Loader2 size={12} className="animate-spin" /> : <ClipboardPaste size={12} />}
            <span className="hidden sm:inline">Paste &amp; Play</span>
          </button>
        ) : hasYtApi && !ytNotConfigured ? (
          <WhitePillButton compact type="submit" disabled={ytLoading}>
            {ytLoading ? <Loader2 size={12} className="animate-spin" /> : <PlaySquare size={12} />}
            Cari YT
          </WhitePillButton>
        ) : null}
      </form>

      {(!q || isScUrl) && (
        <p className="text-xs text-white/75">Lagu SoundCloud publik yang kamu impor bisa dicari semua pengguna.</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {CHIPS.map((c) => (
          <GlassPillButton key={c} active={chip === c} onClick={() => setChip(c)}>
            {c === 'YouTube' && <PlaySquare size={12} />}
            {c === 'SoundCloud' && <Cloud size={12} />}
            {c === 'Audius' && <Radio size={12} />}
            {c === 'Server' && <Server size={12} />}
            {c}
          </GlassPillButton>
        ))}
      </div>

      {!ql ? (
        <div className="space-y-5">
          {/* Quick 1-click free link import strip */}
          <div className="glass-panel flex flex-col items-start justify-between gap-3 overflow-hidden rounded-[24px] p-4 sm:flex-row sm:items-center">
            <div className="w-full min-w-0">
              <p className="text-xs font-bold text-white">Punya link remix SoundCloud atau YouTube?</p>
              <p className="mt-0.5 text-[11px] text-white/75">
                Salin link lagu dari SoundCloud/YouTube lalu klik <strong>Paste &amp; Play</strong> — 100% gratis tanpa API key.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScModalOpen(true)}
                className="glass-card cursor-pointer rounded-full px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                Masukkan Manual
              </button>
              <WhitePillButton compact disabled={pasting} onClick={() => void handlePasteAndPlay()}>
                <ClipboardPaste size={12} /> Paste &amp; Play
              </WhitePillButton>
            </div>
          </div>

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
        </div>
      ) : (
        <div className="space-y-5">
          {showCommunity && q.length >= 2 && (community?.items.length || chip === 'SoundCloud' || community?.error) ? (
            <section aria-label="SoundCloud bersama">
              <h2 className="text-glass-shadow mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
                <Cloud size={16} className="text-orange-300" /> SoundCloud bersama
                {!community && <Loader2 size={13} className="animate-spin" />}
              </h2>
              <div className="glass-panel space-y-1 rounded-[24px] p-2">
                {community?.items.map(item => (
                  <button key={item.id} type="button" onClick={() => addSoundCloudResult(item, true)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-white/10">
                    <img src={item.cover} alt="" loading="lazy" className="h-11 w-11 rounded-xl object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{item.title}</span>
                      <span className="block truncate text-xs text-white/75">{item.artist}</span>
                    </span>
                    <Play size={15} className="fill-current" />
                  </button>
                ))}
                {!community?.items.length && (
                  <p className="p-2 text-xs text-white/75">
                    {community?.error ? 'Katalog bersama sedang tidak tersedia.' : community ? 'Belum ada lagu yang cocok di katalog bersama.' : 'Mencari lagu…'}
                  </p>
                )}
              </div>
            </section>
          ) : null}
          {(chip === 'All' || chip === 'YouTube') && renderYouTubeSection()}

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

          {/* SoundCloud (Free Paste Link + optional Artist Pro API) */}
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
                    <p className="text-xs leading-relaxed text-white/80">
                      Belum ketemu? Tempel link lagu publik untuk menambahkannya ke katalog bersama.
                    </p>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={pasting}
                        onClick={() => void handlePasteAndPlay()}
                        className="glass-card inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                      >
                        <ClipboardPaste size={12} /> Paste &amp; Play
                      </button>
                      <WhitePillButton
                        compact
                        onClick={() =>
                          void openExternalUrl(`https://soundcloud.com/search?q=${encodeURIComponent(q)}`)
                        }
                      >
                        <ExternalLink size={12} /> Buka SoundCloud
                      </WhitePillButton>
                    </div>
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
                    {scResults.filter(item => !community?.items.some(t => t.id === item.id)).map((item) => (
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
