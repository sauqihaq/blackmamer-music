import React, { useState } from 'react';
import { m } from 'framer-motion';
import { ClipboardPaste, Cloud, ExternalLink, Link2, Loader2, Play, PlaySquare, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { SOUNDCLOUD_CURATED_STARTERS } from '../data/defaultCatalog';
import { openExternalUrl } from '../services/platform';
import { isValidSoundCloudUrl, isValidYouTubeUrl } from '../utils/format';
import { WhitePillButton } from './GlassButton';

export const SoundCloudModal: React.FC = () => {
  const { scModalOpen, setScModalOpen, scSearchHint, addSoundCloudUrl, addYouTubeUrl } = usePlayer();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!scModalOpen) return null;

  const handleImport = async (target: string) => {
    const clean = target.trim();
    const isSc = isValidSoundCloudUrl(clean);
    const isYt = isValidYouTubeUrl(clean);
    if (!isSc && !isYt) {
      setError('Tempel link SoundCloud atau YouTube yang valid (contoh: https://youtu.be/... atau https://soundcloud.com/...).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      if (isYt) {
        await addYouTubeUrl(clean, true);
      } else {
        await addSoundCloudUrl(clean, true);
      }
      setUrl('');
      setScModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat link lagu.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasteAndPlay = async () => {
    setError('');
    try {
      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) {
        setError('Clipboard kosong. Salin dulu link YouTube atau SoundCloud.');
        return;
      }
      setUrl(clip);
      await handleImport(clip);
    } catch {
      setError('Izin clipboard ditolak browser. Tekan Ctrl+V di kotak di bawah lalu klik Import & Play.');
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
        aria-label="Paste Link YouTube atau SoundCloud"
        onClick={(e) => e.stopPropagation()}
        className="glass-panel-strong w-full max-w-lg rounded-[26px] p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30">
              <Link2 size={17} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Putar dari Link</h3>
              <p className="text-[11px] text-white/70">
                SoundCloud &amp; YouTube resmi — 100% gratis, tanpa API key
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
            placeholder="https://youtu.be/... atau https://soundcloud.com/..."
            className="w-full rounded-2xl border border-white/25 bg-black/35 px-4 py-3 text-sm text-white placeholder-white/45 outline-none focus:border-white/60"
            autoFocus
          />
          {error && <p className="text-xs text-red-300">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handlePasteAndPlay()}
              className="glass-card inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              <ClipboardPaste size={13} /> Paste &amp; Play
            </button>
            <WhitePillButton type="submit" disabled={loading || !url.trim()}>
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} className="fill-current" />}
              Import &amp; Play
            </WhitePillButton>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/15 pt-3.5">
          <button
            type="button"
            onClick={() =>
              void openExternalUrl(
                scSearchHint
                  ? `https://www.youtube.com/results?search_query=${encodeURIComponent(scSearchHint)}`
                  : 'https://www.youtube.com'
              )
            }
            className="glass-card inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium text-white/90 hover:text-white"
          >
            <PlaySquare size={12} className="text-red-400" />
            {scSearchHint ? `Cari "${scSearchHint.slice(0, 22)}" di YouTube` : 'Buka YouTube'}
            <ExternalLink size={10} className="opacity-70" />
          </button>
          <button
            type="button"
            onClick={() =>
              void openExternalUrl(
                scSearchHint
                  ? `https://soundcloud.com/search/sounds?q=${encodeURIComponent(scSearchHint)}`
                  : 'https://soundcloud.com/discover'
              )
            }
            className="glass-card inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium text-white/90 hover:text-white"
          >
            <Cloud size={12} className="text-orange-300" />
            {scSearchHint ? `Cari di SoundCloud` : 'Buka SoundCloud'}
            <ExternalLink size={10} className="opacity-70" />
          </button>
        </div>

        <div className="mt-4 border-t border-white/15 pt-3.5">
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
          <p className="mt-3 text-[11px] text-white/60">
            Catatan: lagu YouTube memutar kotak video resmi kecil di layar (min. 200×200 px) sesuai aturan YouTube.
          </p>
        </div>
      </m.div>
    </div>
  );
};
