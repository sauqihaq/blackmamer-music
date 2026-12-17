import React, { useState } from 'react';
import { m } from 'framer-motion';
import { Cloud, ExternalLink, Loader2, Play, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { SOUNDCLOUD_CURATED_STARTERS } from '../data/defaultCatalog';
import { openExternalUrl } from '../services/platform';
import { isValidSoundCloudUrl } from '../utils/format';
import { WhitePillButton } from './GlassButton';

export const SoundCloudModal: React.FC = () => {
  const { scModalOpen, setScModalOpen, scSearchHint, addSoundCloudUrl, setView } = usePlayer();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!scModalOpen) return null;

  const handleImport = async (target: string) => {
    const clean = target.trim();
    if (!isValidSoundCloudUrl(clean)) {
      setError('Paste a valid SoundCloud URL (e.g. https://soundcloud.com/artist/track).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await addSoundCloudUrl(clean, true);
      setUrl('');
      setScModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SoundCloud link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-[4px]"
      onClick={() => setScModalOpen(false)}
    >
      <m.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        role="dialog"
        aria-modal="true"
        aria-label="Add from SoundCloud"
        onClick={(e) => e.stopPropagation()}
        className="glass-panel-strong w-full max-w-lg rounded-[26px] p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500/25 text-orange-200 ring-1 ring-orange-300/35">
              <Cloud size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Add from SoundCloud</h3>
              <p className="text-[11px] text-white/70">
                Uses SoundCloud&apos;s official oEmbed &amp; HTML5 Widget — no API key needed
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setScModalOpen(false)}
            className="cursor-pointer rounded-full p-1.5 text-white/70 hover:bg-white/15 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleImport(url);
          }}
          className="flex flex-col gap-3"
        >
          <input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError('');
            }}
            placeholder="https://soundcloud.com/artist/song-or-playlist"
            className="w-full rounded-2xl border border-white/25 bg-black/35 px-4 py-3 text-sm text-white placeholder-white/45 outline-none focus:border-white/60"
            autoFocus
          />
          {error && <p className="text-xs text-red-300">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                void openExternalUrl(
                  scSearchHint
                    ? `https://soundcloud.com/search/sounds?q=${encodeURIComponent(scSearchHint)}`
                    : 'https://soundcloud.com/discover'
                )
              }
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-white/85 hover:text-white"
            >
              <ExternalLink size={12} />{' '}
              {scSearchHint ? `Cari "${scSearchHint.slice(0, 28)}" di SoundCloud` : 'Browse SoundCloud'}
            </button>
            <WhitePillButton type="submit" disabled={loading || !url.trim()}>
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} className="fill-current" />}
              Import &amp; Play
            </WhitePillButton>
          </div>
        </form>

        <div className="mt-5 border-t border-white/15 pt-4">
          <p className="mb-2.5 text-[10px] font-bold tracking-[0.14em] text-white/65 uppercase">
            Quick Starters
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {SOUNDCLOUD_CURATED_STARTERS.map((s) => (
              <button
                key={s.url}
                type="button"
                disabled={loading}
                onClick={() => void handleImport(s.url)}
                className="glass-card flex cursor-pointer items-center justify-between rounded-2xl px-3.5 py-2.5 text-left"
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate text-xs font-semibold text-white">{s.label}</p>
                  <p className="text-[10.5px] text-white/65">{s.genre}</p>
                </div>
                <Play size={12} className="shrink-0 fill-white text-white/85" />
              </button>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-white/65">
            Want live SoundCloud keyword search inside the Search tab? Add your official SoundCloud API credentials or proxy in{' '}
            <button
              type="button"
              onClick={() => {
                setScModalOpen(false);
                setView('settings');
              }}
              className="cursor-pointer font-semibold text-white underline"
            >
              Settings
            </button>
            .
          </p>
        </div>
      </m.div>
    </div>
  );
};
