import React, { useEffect, useMemo, useRef, useState } from 'react';
import { m } from 'framer-motion';
import {
  Check,
  Download,
  Instagram,
  Link2,
  Loader2,
  MessageCircle,
  Send,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { openExternalUrl } from '../services/platform';
import {
  SHARE_THEMES,
  buildShareCaption,
  buildShareUrl,
  extractAccentColor,
  isYouTubeLetterboxThumb,
  loadCanvasImage,
  renderShareCardBlob,
  slugifyFilename,
  triggerBlobDownload,
  type RgbTuple,
  type ShareFormat,
  type ShareThemeId,
} from '../services/share';

function getPreviewBackdropStyle(
  theme: ShareThemeId,
  accent: RgbTuple
): React.CSSProperties {
  const [r, g, b] = accent;
  if (theme === 'glow') {
    return {
      background: `radial-gradient(circle at 50% 24%, rgba(${Math.min(255, r + 60)}, ${Math.min(255, g + 60)}, ${Math.min(255, b + 60)}, 0.45), transparent 62%), linear-gradient(168deg, rgb(${Math.min(245, Math.round(r * 0.92 + 16))}, ${Math.min(245, Math.round(g * 0.92 + 16))}, ${Math.min(245, Math.round(b * 0.92 + 16))}) 0%, rgb(${Math.round(r * 0.44)}, ${Math.round(g * 0.44)}, ${Math.round(b * 0.44)}) 42%, rgb(${Math.round(r * 0.1)}, ${Math.round(g * 0.1)}, ${Math.round(b * 0.12)}) 84%, #06070a 100%)`,
    };
  }
  if (theme === 'frost') {
    return {
      background:
        'radial-gradient(circle at 18% 16%, rgba(232,238,248,0.36), rgba(180,192,212,0.10) 42%, transparent 72%), radial-gradient(circle at 85% 82%, rgba(210,220,235,0.22), transparent 65%), linear-gradient(135deg, #2a2f3a 0%, #14171e 34%, #090b10 72%, #1c212b 100%)',
    };
  }
  if (theme === 'noir') {
    return {
      background:
        'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.08), transparent 65%), linear-gradient(180deg, #14171f 0%, #090a0e 46%, #040507 100%)',
    };
  }
  return { background: '#07080c' };
}

function getSwatchStyle(theme: ShareThemeId, accent: RgbTuple): React.CSSProperties {
  const [r, g, b] = accent;
  if (theme === 'glow') {
    return {
      background: `linear-gradient(180deg, rgb(${r},${g},${b}) 0%, rgb(${Math.round(r * 0.25)},${Math.round(g * 0.25)},${Math.round(b * 0.28)}) 100%)`,
    };
  }
  if (theme === 'frost') {
    return { background: 'linear-gradient(135deg, #e2e8f0 0%, #475569 55%, #0f172a 100%)' };
  }
  if (theme === 'blur') {
    return { background: '#0e1016' };
  }
  if (theme === 'vinyl') {
    return {
      background: 'conic-gradient(from 40deg, #16a34a, #2563eb, #ea580c, #cbd5e1, #0f172a, #16a34a)',
    };
  }
  return { background: 'linear-gradient(180deg, #272a34 0%, #060709 100%)' };
}

export const ShareModal: React.FC = () => {
  const { shareTrack, setShareTrack, showToast } = usePlayer();
  const [theme, setTheme] = useState<ShareThemeId>('glow');
  const [format, setFormat] = useState<ShareFormat>('story');
  const [showLink, setShowLink] = useState(true);
  const [accent, setAccent] = useState<RgbTuple>([168, 182, 202]);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<'story' | 'save' | null>(null);
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const coverLoadedForRef = useRef<string>('');

  const shareUrl = useMemo(() => (shareTrack ? buildShareUrl(shareTrack) : null), [shareTrack]);
  const caption = useMemo(
    () => (shareTrack ? buildShareCaption(shareTrack, shareUrl) : ''),
    [shareTrack, shareUrl]
  );

  useEffect(() => {
    if (!shareTrack) return;
    let cancelled = false;
    setCopied(false);
    setAccent([168, 182, 202]);
    coverImgRef.current = null;
    coverLoadedForRef.current = shareTrack.cover;

    void loadCanvasImage(shareTrack.cover).then((img) => {
      if (cancelled) return;
      coverImgRef.current = img;
      if (img) {
        setAccent(extractAccentColor(img, shareTrack.cover));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [shareTrack]);

  if (!shareTrack) return null;

  const isLocalOnly = shareUrl === null;
  const cropYt = isYouTubeLetterboxThumb(shareTrack.cover);
  const isStory = format === 'story';

  const copyTextSafe = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) {
      showToast('Lagu lokal/privat tidak punya link publik — bagikan sebagai PNG.', 'error');
      return;
    }
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopied(true);
      showToast('Link lagu berhasil disalin!');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('Gagal menyalin link.', 'error');
    }
  };

  const ensureCoverImg = async () => {
    if (coverLoadedForRef.current === shareTrack.cover && coverImgRef.current) {
      return coverImgRef.current;
    }
    const img = await loadCanvasImage(shareTrack.cover);
    coverImgRef.current = img;
    coverLoadedForRef.current = shareTrack.cover;
    return img;
  };

  const handleSavePng = async () => {
    if (busy) return;
    setBusy('save');
    try {
      const coverImg = await ensureCoverImg();
      const blob = await renderShareCardBlob(shareTrack, {
        theme,
        format,
        accent,
        showLink,
        coverImg,
      });
      triggerBlobDownload(blob, slugifyFilename(shareTrack.title));
      showToast(`Kartu ${isStory ? 'Story 9:16' : 'Square 1:1'} PNG tersimpan!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat kartu PNG.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleShareStory = async () => {
    if (busy) return;
    setBusy('story');
    try {
      const coverImg = await ensureCoverImg();
      const blob = await renderShareCardBlob(shareTrack, {
        theme,
        format,
        accent,
        showLink,
        coverImg,
      });
      const filename = slugifyFilename(shareTrack.title);
      const file = new File([blob], filename, { type: 'image/png' });

      if (shareUrl) {
        await copyTextSafe(shareUrl);
      }

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({
            files: [file],
            title: `${shareTrack.title} — ${shareTrack.artist}`,
            text: caption,
          });
          if (shareUrl) {
            showToast('Link ikut disalin! Di IG Story, tap Stiker → Link → Tempel.');
          }
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }

      // Desktop / unsupported browser fallback: download PNG + link already copied
      triggerBlobDownload(blob, filename);
      showToast(
        shareUrl
          ? 'Kartu Story tersimpan & link disalin! Di IG Story, tambah Stiker → Link → Tempel.'
          : 'Kartu PNG tersimpan — tinggal upload ke IG Story!'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyiapkan kartu.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleWhatsApp = () => {
    void openExternalUrl(`https://wa.me/?text=${encodeURIComponent(caption)}`);
  };

  const handleX = () => {
    const text = `Lagi dengerin "${shareTrack.title}" — ${shareTrack.artist} di Blackmamer Music`;
    const params = new URLSearchParams({ text });
    if (shareUrl) params.set('url', shareUrl);
    void openExternalUrl(`https://twitter.com/intent/tweet?${params.toString()}`);
  };

  const handleShareLink = async () => {
    if (!shareUrl) {
      showToast('Lagu lokal/privat tidak punya link publik — bagikan sebagai PNG.', 'error');
      return;
    }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${shareTrack.title} — ${shareTrack.artist}`,
          text: `Lagi dengerin "${shareTrack.title}" — ${shareTrack.artist} di Blackmamer Music`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopied(true);
      showToast('Link lagu disalin — tempel di IG DM, bio, atau Stiker Link!');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('Gagal menyalin link.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/72 backdrop-blur-md sm:items-center sm:p-4"
      onClick={() => setShareTrack(null)}
    >
      <m.div
        initial={{ opacity: 0, y: 28, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        role="dialog"
        aria-modal="true"
        aria-label="Bagikan lagu"
        onClick={(e) => e.stopPropagation()}
        className="glass-panel-strong flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden sm:h-auto sm:max-h-[94dvh] sm:rounded-[30px]"
      >
        {/* Top Bar */}
        <div className="pt-safe flex shrink-0 items-center justify-between px-4 py-3.5">
          <button
            type="button"
            aria-label="Tutup"
            onClick={() => setShareTrack(null)}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X size={18} />
          </button>

          <h2 className="text-sm font-bold tracking-wide text-white">Share</h2>

          {/* Compact 9:16 / 1:1 switch */}
          <div className="flex items-center rounded-full border border-white/20 bg-black/35 p-0.5 text-[10.5px] font-semibold">
            {(
              [
                ['story', '9:16'],
                ['square', '1:1'],
              ] as Array<[ShareFormat, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFormat(id)}
                className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                  format === id ? 'bg-white text-[#090a0d]' : 'text-white/75 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Glassmorph Card Preview */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 pb-3">
          <div
            style={getPreviewBackdropStyle(theme, accent)}
            className={`relative flex flex-col items-center justify-center overflow-hidden rounded-[26px] border border-white/20 shadow-[0_20px_60px_rgba(0,0,0,0.65)] transition-all duration-300 ${
              isStory
                ? 'aspect-[9/16] h-[50dvh] max-h-[440px] max-w-full'
                : 'aspect-square w-full max-h-[38dvh] max-w-[320px] sm:max-h-[330px]'
            }`}
          >
            {/* Dynamic image backdrops for Blur & Vinyl themes */}
            {theme === 'blur' && (
              <>
                <img
                  src={shareTrack.cover}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-[28px] saturate-150 brightness-[0.82]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-black/30 to-black/72" />
              </>
            )}
            {theme === 'vinyl' && (
              <>
                <img
                  src="/brand/vinyl-bg-blur.webp"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover brightness-[0.86]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/38 via-black/25 to-black/68" />
              </>
            )}

            {/* Toggle domain pill on top-right of Story preview */}
            {isStory && (
              <button
                type="button"
                onClick={() => setShowLink((v) => !v)}
                className={`absolute top-3 right-3 z-10 inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold backdrop-blur-md transition ${
                  showLink
                    ? 'border-white/35 bg-black/35 text-white'
                    : 'border-white/15 bg-black/25 text-white/55 hover:text-white/85'
                }`}
                title="Tampilkan / sembunyikan link di kartu"
              >
                <Link2 size={10} />
                {showLink ? 'Link' : 'Polos'}
              </button>
            )}

            {/* Center Liquid-Glass Track Card */}
            <div
              className={`relative z-10 flex flex-col border border-white/40 bg-[linear-gradient(135deg,rgba(255,255,255,0.22),rgba(24,28,36,0.34)_32%,rgba(10,12,16,0.48)_72%,rgba(255,255,255,0.12))] shadow-[0_18px_46px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.45)] backdrop-blur-2xl ${
                isStory
                  ? 'w-[74%] rounded-[18px] p-3 -translate-y-3'
                  : 'w-[63%] rounded-[16px] p-2.5 -translate-y-2'
              }`}
            >
              <div
                className={`relative aspect-square w-full overflow-hidden border border-white/28 bg-[#0d1016] shadow-[0_10px_24px_rgba(0,0,0,0.42)] ${
                  isStory ? 'rounded-[11px]' : 'rounded-[10px]'
                }`}
              >
                <img
                  src={shareTrack.cover}
                  alt={shareTrack.title}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/covers/cover-vinyl.webp';
                  }}
                  className={`h-full w-full object-cover ${cropYt ? 'scale-[1.35]' : ''}`}
                />
              </div>

              <div className="mt-2.5 min-w-0">
                <p className="line-clamp-2 text-[12px] leading-tight font-bold text-white">
                  {shareTrack.title}
                </p>
                <p className="mt-0.5 truncate text-[10px] font-medium text-white/72">
                  {shareTrack.artist}
                </p>
              </div>

              <div className="my-2 h-px w-full bg-white/15" />

              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <img
                    src="/brand/blackmamer-mark.webp"
                    alt="Blackmamer"
                    className="h-4 w-4 shrink-0 rounded-[4px] border border-white/30 object-cover"
                  />
                  <span className="truncate text-[8.5px] font-semibold text-white/92">
                    Blackmamer Music
                  </span>
                </div>
                <span className="flex shrink-0 items-center gap-1 text-[6.5px] font-semibold tracking-wider text-white/62 uppercase">
                  <span className="inline-flex items-end gap-[1.5px]">
                    <span className="h-[5px] w-[1.5px] rounded-full bg-white/80" />
                    <span className="h-[8px] w-[1.5px] rounded-full bg-white/80" />
                    <span className="h-[6px] w-[1.5px] rounded-full bg-white/80" />
                  </span>
                  Playing
                </span>
              </div>
            </div>

            {/* Optional subtle frosted domain pill under card */}
            {isStory && showLink && (
              <span className="relative z-10 mt-0.5 rounded-full border border-white/28 bg-white/12 px-2.5 py-0.5 text-[8px] font-medium text-white/85 backdrop-blur-md">
                blackmamer-music.vercel.app
              </span>
            )}

            {/* Circular Theme Swatches (Spotify-style bottom row inside preview) */}
            <div className="absolute inset-x-0 bottom-3 z-20 flex items-center justify-center gap-2.5 px-3">
              {SHARE_THEMES.map((t) => {
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-label={`Tema ${t.label}`}
                    title={t.label}
                    onClick={() => setTheme(t.id)}
                    style={getSwatchStyle(t.id, accent)}
                    className={`relative h-8 w-8 cursor-pointer overflow-hidden rounded-full border transition ${
                      active
                        ? 'scale-110 border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,0.45),0_4px_14px_rgba(255,255,255,0.35)]'
                        : 'border-white/40 opacity-85 hover:scale-105 hover:opacity-100'
                    }`}
                  >
                    {t.id === 'blur' && (
                      <>
                        <img
                          src={shareTrack.cover}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full scale-125 object-cover blur-[2px]"
                        />
                        <span className="absolute inset-0 bg-black/15" />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {isLocalOnly && (
            <p className="mt-2 text-center text-[11px] text-white/65">
              Lagu lokal/privat tidak punya link publik — kamu tetap bisa bagikan kartu PNG-nya.
            </p>
          )}
        </div>

        {/* Bottom Glass Share Sheet (Spotify-style circular actions) */}
        <div className="pb-safe shrink-0 rounded-t-[26px] border-t border-white/18 bg-black/55 px-4 pt-3 pb-4 backdrop-blur-2xl sm:rounded-t-none">
          <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/25 sm:hidden" />

          {/* Visible clickable-link bar */}
          {shareUrl && (
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="mb-3 flex w-full cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-white/8 px-3.5 py-1.5 text-left transition hover:bg-white/14"
              title="Salin link lagu"
            >
              <Link2 size={12} className="shrink-0 text-white/75" />
              <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-white/85">
                {shareUrl.replace(/^https?:\/\//, '')}
              </span>
              <span className="shrink-0 text-[10.5px] font-bold text-white">
                {copied ? 'Tersalin ✓' : 'Salin'}
              </span>
            </button>
          )}

          <div className="grid grid-cols-6 gap-1.5 text-center">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              disabled={isLocalOnly}
              className="group flex cursor-pointer flex-col items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="glass-white-btn flex h-11 w-11 items-center justify-center rounded-full text-[#090a0d] transition group-hover:scale-105">
                {copied ? <Check size={18} /> : <Link2 size={18} />}
              </span>
              <span className="text-[10px] font-medium text-white/85">
                {copied ? 'Tersalin' : 'Salin'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareLink()}
              disabled={isLocalOnly}
              className="group flex cursor-pointer flex-col items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="glass-circle flex h-11 w-11 items-center justify-center rounded-full bg-white/18 text-white transition group-hover:scale-105">
                <Send size={17} />
              </span>
              <span className="text-[10px] font-medium text-white/85">Kirim Link</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareStory()}
              disabled={busy !== null}
              className="group flex cursor-pointer flex-col items-center gap-1.5 disabled:opacity-60"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-[radial-gradient(circle_at_30%_107%,#fdf497_0%,#fd5949_45%,#d6249f_65%,#285AEB_90%)] text-white shadow-[0_6px_18px_rgba(214,36,159,0.35)] transition group-hover:scale-105">
                {busy === 'story' ? <Loader2 size={17} className="animate-spin" /> : <Instagram size={18} />}
              </span>
              <span className="text-[10px] font-medium text-white/85">IG Story</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSavePng()}
              disabled={busy !== null}
              className="group flex cursor-pointer flex-col items-center gap-1.5 disabled:opacity-60"
            >
              <span className="glass-circle flex h-11 w-11 items-center justify-center rounded-full text-white transition group-hover:scale-105">
                {busy === 'save' ? <Loader2 size={17} className="animate-spin" /> : <Download size={18} />}
              </span>
              <span className="text-[10px] font-medium text-white/85">Simpan</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsApp}
              className="group flex cursor-pointer flex-col items-center gap-1.5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-300/35 bg-emerald-500/85 text-white shadow-[0_6px_16px_rgba(16,185,129,0.28)] transition group-hover:scale-105">
                <MessageCircle size={18} />
              </span>
              <span className="text-[10px] font-medium text-white/85">WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleX}
              className="group flex cursor-pointer flex-col items-center gap-1.5"
            >
              <span className="glass-circle flex h-11 w-11 items-center justify-center rounded-full bg-black/80 text-white transition group-hover:scale-105">
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </span>
              <span className="text-[10px] font-medium text-white/85">X</span>
            </button>
          </div>
          <p className="mt-2.5 text-center text-[10px] leading-snug text-white/60">
            Link otomatis membuka app <strong>(.exe / .apk / .ipa)</strong> atau ke <strong>/download</strong> jika belum terpasang. Di <strong>IG Story</strong>, tambah <strong>Stiker → Link → Tempel</strong> agar bisa diklik.
          </p>
        </div>
      </m.div>
    </div>
  );
};
