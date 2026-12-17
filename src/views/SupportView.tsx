import React, { useEffect, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  Check,
  Coffee,
  Copy,
  Download,
  Heart,
  Maximize2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { WhitePillButton } from '../components/GlassButton';
import { usePlayer } from '../context/PlayerContext';

const MERCHANT_NAME = 'BLACKMAMER STUDIO';
const MERCHANT_NMID = 'ID1026512256060';
const QRIS_SRC = '/brand/qris-blackmamer.jpg';
const SUPPORTED_APPS = [
  'GoPay',
  'DANA',
  'OVO',
  'ShopeePay',
  'LinkAja',
  'SeaBank',
  'BCA / BRI / Mandiri / BNI',
  'Semua Bank QRIS',
];

export const SupportView: React.FC = () => {
  const { showToast } = usePlayer();
  const [zoomOpen, setZoomOpen] = useState(false);
  const [copiedNmid, setCopiedNmid] = useState(false);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomOpen]);

  const handleCopyNmid = async () => {
    try {
      await navigator.clipboard.writeText(MERCHANT_NMID);
      setCopiedNmid(true);
      showToast('NMID berhasil disalin');
      window.setTimeout(() => setCopiedNmid(false), 2000);
    } catch {
      showToast('Gagal menyalin NMID', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-10">
      {/* Header Hero */}
      <section className="glass-panel rounded-[26px] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="logo-badge-circle flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl p-1.5">
            <img
              src="/brand/blackmamer-mark.webp"
              alt="Blackmamer Studio"
              className="h-full w-full rounded-xl object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wider text-white/90 uppercase">
              <Coffee size={11} /> Support Developer
            </span>
            <h1 className="text-glass-shadow mt-1.5 text-2xl font-bold text-white">
              Dukung Blackmamer Music
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-white/80">
              Blackmamer Music dibuat &amp; dijalankan gratis oleh <strong>Blackmamer Studio</strong>. Jika aplikasi ini menemani harimu, kamu bisa ikut traktir kopi atau bantu biaya server &amp; pengembangan lewat QRIS di bawah — 100% sukarela dan seikhlasnya.
            </p>
          </div>
        </div>
      </section>

      {/* QRIS Card + Instructions */}
      <div className="grid gap-5 md:grid-cols-[minmax(0,316px)_1fr] md:items-start">
        {/* Left: Unmodified crisp QRIS card */}
        <section className="glass-panel-strong flex flex-col items-center rounded-[26px] p-4 sm:p-5">
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            aria-label="Perbesar QRIS BLACKMAMER STUDIO"
            className="w-full cursor-zoom-in overflow-hidden rounded-[18px] bg-white p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.48)] ring-1 ring-white/40 transition hover:scale-[1.01]"
          >
            <img
              src={QRIS_SRC}
              alt="QRIS BLACKMAMER STUDIO (NMID ID1026512256060)"
              className="block h-auto w-full rounded-[13px]"
            />
          </button>

          <div className="mt-3.5 text-center">
            <p className="text-sm font-bold tracking-wide text-white">{MERCHANT_NAME}</p>
            <button
              type="button"
              onClick={() => void handleCopyNmid()}
              className="mt-0.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white/75 transition hover:bg-white/10 hover:text-white"
              title="Salin NMID"
            >
              <span className="tabular-nums">NMID: {MERCHANT_NMID}</span>
              {copiedNmid ? <Check size={11} className="text-emerald-300" /> : <Copy size={11} />}
            </button>
          </div>

          <div className="mt-4 flex w-full items-center justify-center gap-2">
            <a
              href={QRIS_SRC}
              download="QRIS-Blackmamer-Studio.jpg"
              onClick={() => showToast('QRIS disimpan — pilih dari galeri di aplikasi e-wallet/bank.')}
              className="glass-white-btn inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[#090a0d] no-underline transition hover:brightness-95"
            >
              <Download size={13} /> Unduh QRIS
            </a>
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              className="glass-card inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Maximize2 size={13} /> Perbesar
            </button>
          </div>
        </section>

        {/* Right: Guide & Usage */}
        <div className="space-y-4">
          <section className="glass-panel space-y-3 rounded-[24px] p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Smartphone size={16} /> Cara Scan QRIS
            </h2>
            <ol className="space-y-2.5 text-xs leading-relaxed text-white/80">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10.5px] font-bold text-white">
                  1
                </span>
                <span>
                  <strong>Dari HP lain:</strong> buka aplikasi e-wallet atau m-banking, pilih <strong>Scan QRIS</strong>, lalu arahkan kamera ke kode QR di samping.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10.5px] font-bold text-white">
                  2
                </span>
                <span>
                  <strong>Dari HP ini:</strong> klik <strong>Unduh QRIS</strong>, buka e-wallet/m-banking → <strong>Scan QRIS</strong> → pilih ikon <strong>Galeri</strong> dan pilih gambar QRIS yang baru disimpan.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10.5px] font-bold text-white">
                  3
                </span>
                <span>
                  Pastikan nama penerima yang muncul adalah <strong>{MERCHANT_NAME}</strong>, masukkan nominal seikhlasnya, lalu selesaikan pembayaran.
                </span>
              </li>
            </ol>
          </section>

          <section className="glass-panel space-y-2.5 rounded-[24px] p-5">
            <h2 className="text-xs font-bold tracking-wider text-white/75 uppercase">
              Satu QRIS Untuk Semua
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORTED_APPS.map((name) => (
                <span
                  key={name}
                  className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-medium text-white/88"
                >
                  {name}
                </span>
              ))}
            </div>
          </section>

          <section className="glass-panel space-y-2.5 rounded-[24px] p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles size={15} /> Dukunganmu Dipakai Untuk
            </h2>
            <ul className="space-y-1.5 text-xs text-white/80">
              <li className="flex items-start gap-2">
                <Heart size={12} className="mt-1 shrink-0 text-white/70" />
                <span>Menjaga server, penyimpanan, dan kuota API tetap lancar.</span>
              </li>
              <li className="flex items-start gap-2">
                <Heart size={12} className="mt-1 shrink-0 text-white/70" />
                <span>Pengembangan fitur baru &amp; update rutin Web, Windows, Android, dan iOS.</span>
              </li>
              <li className="flex items-start gap-2">
                <Heart size={12} className="mt-1 shrink-0 text-white/70" />
                <span>Menjaga Blackmamer Music tetap ringan dan bebas dipakai semua orang.</span>
              </li>
            </ul>
            <p className="mt-2 flex items-start gap-2 rounded-2xl border border-white/15 bg-black/25 px-3 py-2 text-[11px] leading-relaxed text-white/70">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-white/80" />
              <span>
                Dukungan bersifat 100% sukarela — tidak ada fitur aplikasi yang dikunci atau diwajibkan berbayar. Terima kasih banyak sudah mendukung!
              </span>
            </p>
          </section>
        </div>
      </div>

      {/* Fullscreen QRIS Zoom Lightbox */}
      <AnimatePresence>
        {zoomOpen && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/82 p-4 backdrop-blur-md"
            onClick={() => setZoomOpen(false)}
          >
            <m.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              role="dialog"
              aria-modal="true"
              aria-label="QRIS BLACKMAMER STUDIO"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92dvh] w-full max-w-[440px] flex-col items-center gap-3"
            >
              <div className="flex w-full items-center justify-between text-white">
                <span className="text-xs font-bold tracking-wider uppercase">{MERCHANT_NAME}</span>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => setZoomOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="overflow-hidden rounded-[22px] bg-white p-2 shadow-2xl">
                <img
                  src={QRIS_SRC}
                  alt="QRIS BLACKMAMER STUDIO"
                  className="block max-h-[72dvh] w-auto rounded-[16px]"
                />
              </div>
              <WhitePillButton compact onClick={() => setZoomOpen(false)}>
                Selesai
              </WhitePillButton>
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
