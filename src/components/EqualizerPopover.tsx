import React, { useCallback, useRef } from 'react';
import { m } from 'framer-motion';
import { usePlayer } from '../context/PlayerContext';
import { EQ_LABELS, EQ_PRESETS } from '../data/defaultCatalog';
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
    eqEnabled,
    setEqEnabled,
    eqPreset,
    eqGains,
    selectEqPreset,
    setEqBand,
    crossfade,
    setCrossfade,
    isSoundCloudActive,
  } = usePlayer();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingIdx = useRef<number | null>(null);

  const updateFromClientY = useCallback(
    (clientY: number) => {
      const idx = draggingIdx.current;
      const svg = svgRef.current;
      if (idx === null || !svg) return;
      const rect = svg.getBoundingClientRect();
      const y = ((clientY - rect.top) / rect.height) * SVG_H;
      setEqBand(idx, yToDb(y));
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
  const scActive = isSoundCloudActive();

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setEqOpen(false)} />
      <m.div
        initial={{ opacity: 0, y: 14, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="glass-panel-strong fixed right-4 bottom-24 z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded-[24px] p-5"
      >
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-[15px] font-bold text-white">Equalizer</h3>
          <GlassToggle checked={eqEnabled} onChange={setEqEnabled} label="Toggle Equalizer" />
        </div>

        {/* Preset pills */}
        <div className="mb-4 grid grid-cols-4 gap-2">
          {EQ_PRESETS.map((p) => {
            const active = eqEnabled && eqPreset === p.name;
            return (
              <button
                key={p.name}
                type="button"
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
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="h-[112px] w-full touch-none overflow-visible"
            onPointerMove={(e) => {
              if (draggingIdx.current !== null) updateFromClientY(e.clientY);
            }}
            onPointerUp={() => {
              draggingIdx.current = null;
            }}
            onPointerLeave={() => {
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
                  r={15}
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

        {scActive && (
          <p className="mt-2.5 text-[10.5px] leading-snug text-white/65">
            Note: EQ &amp; crossfade apply to built-in, local, and direct-stream tracks. SoundCloud &amp; YouTube iframe audio is sandboxed by their official players.
          </p>
        )}
      </m.div>
    </>
  );
};
