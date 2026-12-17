import React, { useCallback, useRef } from 'react';
import { m } from 'framer-motion';
import { useEqualizer, usePlayer } from '../context/PlayerContext';
import { EQ_LABELS, EQ_PRESETS } from '../data/defaultCatalog';
import { isTauri } from '../services/platform';
import { GlassToggle } from './GlassButton';

const SVG_W = 296;
const SVG_H = 112;
const PAD_X = 20;
const PAD_Y = 14;

function dbToY(db: number): number {
  const norm = (12 - db) / 24; // +12 top, -12 bottom
  return PAD_Y + norm * (SVG_H - PAD_Y * 2);
}

function yToDb(y: number): number {
  const norm = (y - PAD_Y) / (SVG_H - PAD_Y * 2);
  return Math.max(-12, Math.min(12, 12 - norm * 24));
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export const EqualizerPopover: React.FC = () => {
  const {
    eqOpen,
    setEqOpen,
    currentTrack,
  } = usePlayer();
  const {
    crossfade,
    setCrossfade,
    eqAvailable,
    eqEnabled,
    setEqEnabled,
    eqPreset,
    eqGains,
    selectEqPreset,
    setEqBand,
  } = useEqualizer();
  const [nativeStatus, setNativeStatus] = React.useState(() => document.documentElement.dataset.bmNativeEq);
  const [tabEq, setTabEq] = React.useState(() => document.documentElement.dataset.bmEq === 'on');
  React.useEffect(() => {
    const update = () => {
      setTabEq(document.documentElement.dataset.bmEq === 'on');
      setNativeStatus(document.documentElement.dataset.bmNativeEq);
    };
    window.addEventListener('bm-eq-status', update);
    update();
    return () => window.removeEventListener('bm-eq-status', update);
  }, []);
  const native = isTauri();
  const embedded = currentTrack?.source === 'youtube' || currentTrack?.source === 'soundcloud';
  const nativeEq = native && embedded && nativeStatus === 'active';
  const supported = eqAvailable || tabEq || nativeEq;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingIdx = useRef<number | null>(null);

  const pending = useRef(0);
  React.useEffect(() => () => cancelAnimationFrame(pending.current), []);

  const updateFromClientY = useCallback(
    (clientY: number) => {
      const idx = draggingIdx.current;
      const svg = svgRef.current;
      if (idx === null || !svg) return;
      const rect = svg.getBoundingClientRect();
      const y = ((clientY - rect.top) / rect.height) * SVG_H;
      cancelAnimationFrame(pending.current);
      pending.current = requestAnimationFrame(() => setEqBand(idx, yToDb(y)));
    },
    [setEqBand]
  );

  if (!eqOpen) return null;

  const points = eqGains.map((db, i) => ({
    x: PAD_X + (i / (eqGains.length - 1)) * (SVG_W - PAD_X * 2),
    y: dbToY(eqEnabled ? db : 0),
  }));
  const linePath = buildSmoothPath(points);
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${SVG_H} L ${points[0].x} ${SVG_H} Z`;
  const sourceName = currentTrack?.source === 'youtube' ? 'YouTube'
    : currentTrack?.source === 'soundcloud' ? 'SoundCloud' : 'Stream ini';

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setEqOpen(false)} />
      <m.div
        initial={{ opacity: 0, y: 14, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="glass-panel-strong glass-scroll fixed right-4 bottom-[min(6rem,10vh)] z-50 max-h-[85dvh] w-[340px] overflow-y-auto max-w-[calc(100vw-2rem)] rounded-[24px] p-5"
      >
        <div className="mb-3.5 flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-white">Equalizer</h3>
            <p className={`mt-0.5 text-[11px] ${supported && eqEnabled ? 'text-emerald-300' : 'text-white/70'}`}>
              {!eqEnabled ? 'Nonaktif' : nativeEq ? 'EQ ' + sourceName + ' aktif · ' + eqPreset
                : supported ? (eqAvailable ? 'Aktif · ' : 'EQ tab aktif · ') + eqPreset
                : native && embedded && nativeStatus !== 'unavailable' ? 'Menunggu audio ' + sourceName
                : 'Tidak aktif di lagu ini'}
            </p>
          </div>
          <GlassToggle checked={eqEnabled} onChange={setEqEnabled} label="Toggle Equalizer" />
        </div>

        {native && !supported && eqEnabled && (
          <p className="mb-3 rounded-xl bg-white/10 px-3 py-2 text-[11px] leading-relaxed text-white/85">
            {embedded && nativeStatus !== 'unavailable'
              ? 'Putar lagu untuk mengaktifkan EQ. Jika status tidak berubah, pemutar perangkat ini belum mendukung EQ untuk lagu ini.'
              : 'Audio ini diputar tanpa EQ. Setelan tetap tersimpan untuk lagu yang didukung.'}
          </p>
        )}
        {!native && !supported && (
          <p className="mb-3 rounded-xl bg-white/10 px-3 py-2 text-[11px] leading-relaxed text-white/85">
            {sourceName} memutar audio di luar EQ bawaan. Di Chrome desktop, aktifkan{' '}
            <a className="font-semibold text-white underline" href="/blackmamer-eq.zip" download>ekstensi Blackmamer EQ</a>{' '}
            untuk memproses suara tab ini. Panduan ada di dalam ZIP.
          </p>
        )}

        {/* Preset pills */}
        <div className="mb-4 grid grid-cols-4 gap-2">
          {EQ_PRESETS.map((p) => {
            const active = eqEnabled && eqPreset === p.name;
            return (
              <button
                key={p.name}
                type="button"
                aria-pressed={active}
                onClick={() => selectEqPreset(p.name)}
                className={`h-8 cursor-pointer rounded-full text-xs font-medium transition ${
                  active
                    ? 'glass-white-btn font-semibold text-[#090a0d]'
                    : 'border border-white/25 bg-black/35 text-white/85 hover:border-white/45 hover:text-white'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>

        {/* Interactive 5-band SVG curve */}
        <div className="relative select-none">
          <svg
            ref={svgRef}
            preserveAspectRatio="none"
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="h-[112px] w-full touch-none overflow-visible"
            onPointerMove={(e) => {
              if (draggingIdx.current !== null) updateFromClientY(e.clientY);
            }}
            onPointerUp={(event) => {
              updateFromClientY(event.clientY);
              draggingIdx.current = null;
            }}
            onPointerCancel={() => {
              draggingIdx.current = null;
            }}
          >
            <defs>
              <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.01)" />
              </linearGradient>
            </defs>
            {/* Zero-dB center guide */}
            <line
              x1={PAD_X}
              x2={SVG_W - PAD_X}
              y1={SVG_H / 2}
              y2={SVG_H / 2}
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="3 4"
            />
            <path d={areaPath} fill="url(#eqFill)" opacity={eqEnabled ? 1 : 0.35} />
            <path
              d={linePath}
              fill="none"
              stroke="rgba(250,252,255,0.94)"
              strokeWidth={2.5}
              strokeLinecap="round"
              opacity={eqEnabled ? 1 : 0.4}
            />
            {points.map((pt, i) => (
              <g key={EQ_LABELS[i]}>
                <line
                  x1={pt.x}
                  x2={pt.x}
                  y1={pt.y + 6}
                  y2={SVG_H - 4}
                  stroke="rgba(255,255,255,0.20)"
                  strokeWidth={1}
                />
                {/* Larger invisible hit target */}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  role="slider"
                  tabIndex={0}
                  aria-label={EQ_LABELS[i]}
                  aria-orientation="vertical"
                  aria-valuemin={-12}
                  aria-valuemax={12}
                  aria-valuenow={eqEnabled ? eqGains[i] : 0}
                  aria-valuetext={(eqEnabled ? eqGains[i] : 0) + ' dB'}
                  onKeyDown={(e) => {
                    if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
                    e.preventDefault();
                    const delta = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.5 : -0.5;
                    setEqBand(i, e.key === 'Home' ? -12 : e.key === 'End' ? 12 : (eqEnabled ? eqGains[i] : 0) + delta);
                  }}
                  r={18}
                  fill="transparent"
                  className="cursor-ns-resize"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    draggingIdx.current = i;
                    updateFromClientY(e.clientY);
                  }}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={5.5}
                  fill="#ffffff"
                  className="pointer-events-none"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.7))' }}
                />
              </g>
            ))}
          </svg>
          <div className="mt-1 flex justify-between px-2 text-[10.5px] text-white/75">
            {EQ_LABELS.map((lbl, i) => (
              <span key={lbl} className="w-10 text-center tabular-nums">
                {lbl}
                <span className="block text-[9px] text-white/50">
                  {eqEnabled ? `${eqGains[i] > 0 ? '+' : ''}${eqGains[i]}dB` : '0dB'}
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* Crossfade slider */}
        <div className="mt-4 border-t border-white/15 pt-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-white/95">Crossfade</span>
            <span className="text-white/75 tabular-nums">{crossfade}s</span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={crossfade}
            onChange={(e) => setCrossfade(Number(e.target.value))}
            aria-label="Crossfade seconds"
            style={{ '--pct': `${(crossfade / 12) * 100}%` } as React.CSSProperties}
            className="glass-range w-full"
          />
        </div>

      </m.div>
    </>
  );
};
