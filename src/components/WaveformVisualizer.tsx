import React, { useEffect, useRef } from 'react';
import { usePlayer } from '../context/PlayerContext';

interface WaveformVisualizerProps {
  bars?: number;
  height?: number;
  className?: string;
}

/**
 * Lightweight real-time frequency spectrum canvas driven directly by Web Audio
 * AnalyserNode. Automatically stops requestAnimationFrame when paused or when
 * the tab/window is hidden, keeping idle CPU/GPU usage at ~0%.
 */
export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  bars = 42,
  height = 44,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { isPlaying, getAnalyser, isSoundCloudActive, getTime } = usePlayer();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let running = true;
    const freqData = new Uint8Array(128);
    const smoothed = new Float32Array(bars);

    const drawStatic = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 300;
      const h = height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const { currentTime, duration } = getTime();
      const progress = duration > 0 ? currentTime / duration : 0;
      const step = w / bars;
      const bw = Math.max(2, step * 0.48);

      for (let i = 0; i < bars; i++) {
        const t = i / (bars - 1);
        const env = Math.pow(Math.sin(t * Math.PI), 0.72);
        const idleAmp = 0.14 + 0.18 * Math.abs(Math.sin(i * 1.13 + 0.4));
        const val = Math.max(smoothed[i], idleAmp * env);
        const bh = Math.max(3, val * (h - 4));
        const x = i * step + (step - bw) / 2;
        const y = (h - bh) / 2;
        ctx.fillStyle = t <= progress ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.34)';
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, bw / 2);
        ctx.fill();
      }
    };

    let lastFrame = 0;
    const tick = (now: number) => {
      if (!running || document.hidden) return;
      if (now - lastFrame < 30 || canvas.clientWidth === 0) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastFrame = now;
      const analyser = getAnalyser();
      const scMode = isSoundCloudActive();

      if (analyser && !scMode) {
        analyser.getByteFrequencyData(freqData);
        for (let i = 0; i < bars; i++) {
          const t = i / (bars - 1);
          // Focus on musical lower-to-upper bins (0..82)
          const bin = Math.min(82, Math.floor(Math.pow(t, 0.85) * 76) + 1);
          const raw = freqData[bin] / 255;
          const env = 0.45 + 0.55 * Math.pow(Math.sin(t * Math.PI), 0.6);
          const target = Math.min(1, raw * env * 1.15);
          smoothed[i] += (target - smoothed[i]) * (target > smoothed[i] ? 0.45 : 0.16);
        }
      } else {
        // Gentle rhythmic pulse when playing cross-origin SoundCloud Widget
        const sec = now * 0.004;
        for (let i = 0; i < bars; i++) {
          const t = i / (bars - 1);
          const env = Math.pow(Math.sin(t * Math.PI), 0.7);
          const wave = 0.28 + 0.52 * Math.abs(Math.sin(sec + i * 0.42) * Math.cos(sec * 0.6 - i * 0.19));
          const target = wave * env;
          smoothed[i] += (target - smoothed[i]) * 0.18;
        }
      }

      drawStatic();
      rafId = window.requestAnimationFrame(tick);
    };

    if (isPlaying) {
      rafId = window.requestAnimationFrame(tick);
      const onVis = () => {
        if (!document.hidden && running) {
          window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(tick);
        }
      };
      document.addEventListener('visibilitychange', onVis);
      return () => {
        running = false;
        window.cancelAnimationFrame(rafId);
        document.removeEventListener('visibilitychange', onVis);
      };
    }

    drawStatic();
    return () => {
      running = false;
    };
  }, [isPlaying, bars, height, getAnalyser, isSoundCloudActive, getTime]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      className={`block w-full ${className}`}
      aria-hidden="true"
    />
  );
};
