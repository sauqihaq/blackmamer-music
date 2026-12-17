import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Pause, Play } from 'lucide-react';
import { renderTrackLoop } from '../audio/trackSynth';
import { DEFAULT_TRACKS, EQ_FREQUENCIES, EQ_LABELS, EQ_PRESETS } from '../data/defaultCatalog';

const demo = DEFAULT_TRACKS.find((track) => track.id === 'bm-02')!;
const heights = [
  14, 26, 38, 23, 45, 61, 82, 42, 64, 30, 17, 30, 60, 76, 46, 36, 24, 42, 65, 48, 28, 44, 81, 95, 70, 48, 61,
  30, 18, 41, 67, 52, 34, 54, 26, 39, 29, 16,
];

export function useDemo() {
  const [preset, setPreset] = useState<{ name: string; gains: number[] }>(EQ_PRESETS[2]);
  const [state, setState] = useState<'idle' | 'playing' | 'loading' | 'error'>('idle');
  const engine = useRef<{ ctx: AudioContext; bands: BiquadFilterNode[]; source: AudioBufferSourceNode }>();
  const current = useRef(preset);
  const apply = (value: typeof preset) => {
    current.current = value;
    setPreset(value);
    engine.current?.bands.forEach((band, i) =>
      band.gain.setTargetAtTime(value.gains[i], band.context.currentTime, 0.02),
    );
  };

  async function toggle() {
    if (state === 'loading') return;
    setState('loading');
    try {
      if (!engine.current) {
        const ctx = new AudioContext();
        const source = ctx.createBufferSource();
        const output = ctx.createGain();
        output.gain.value = 0.43;
        const bands = EQ_FREQUENCIES.map((freq, i) => {
          const band = ctx.createBiquadFilter();
          band.type = i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking';
          band.frequency.value = freq;
          band.Q.value = 1.05;
          band.gain.value = current.current.gains[i];
          return band;
        });
        engine.current = { ctx, source, bands };
        bands
          .reduce<AudioNode>((previous, band) => previous.connect(band), source)
          .connect(output)
          .connect(ctx.destination);
        await ctx.resume();
        source.buffer = await renderTrackLoop(demo.id, demo.synth!);
        source.loop = true;
        source.start();
      } else if (state === 'playing') {
        await engine.current.ctx.suspend();
        setState('idle');
        return;
      } else {
        await engine.current.ctx.resume();
      }
      setState('playing');
    } catch (error) {
      console.warn('Audio demo unavailable', error);
      void engine.current?.ctx.close();
      engine.current = undefined;
      setState('error');
    }
  }
  useEffect(() => {
    const silence = () => {
      if (engine.current && state === 'playing') {
        void engine.current.ctx.suspend();
        setState('idle');
      }
    };
    window.addEventListener('pagehide', silence);
    return () => window.removeEventListener('pagehide', silence);
  }, [state]);
  useEffect(
    () => () => {
      void engine.current?.ctx.close();
    },
    [],
  );
  const playing = state === 'playing';
  const label = playing ? 'Jeda demo' : state === 'loading' ? 'Memuat demo' : 'Putar demo';
  const icon =
    state === 'loading' ? (
      <LoaderCircle className="spin" size={18} />
    ) : playing ? (
      <Pause size={17} fill="currentColor" />
    ) : (
      <Play size={17} fill="currentColor" />
    );
  const controls = { onClick: toggle, disabled: state === 'loading', 'aria-label': label + ' Silver Mist' };
  return {
    player: (
      <button type="button" className={'player' + (playing ? ' playing' : '')} {...controls}>
        <span className="player-icon">{icon}</span>
        <span className="track">
          <strong>{demo.title}</strong>
          <small>{state === 'error' ? 'Coba lagi' : demo.artist}</small>
        </span>
        <span aria-hidden="true" className="wave">
          {heights.map((h, i) => (
            <i key={i} style={{ height: h + '%', animationDelay: i * -0.19 + 's' }} />
          ))}
        </span>
      </button>
    ),
    panel: (
      <section id="fitur" className="features wrap">
        <div>
          <span className="eyebrow">DEMO INTERAKTIF</span>
          <h2>Dengar bedanya.</h2>
          <p>
            Putar cuplikan <strong>Silver Mist</strong> dari Mira Lin, lalu ganti preset untuk mencoba
            equalizer 5 band Blackmamer.
          </p>
          <button className="pill outline" {...controls}>
            {icon} {label}
          </button>
          {state === 'error' && (
            <p role="alert">Audio belum bisa diputar. Coba lagi di browser yang mendukung Web Audio.</p>
          )}
        </div>
        <div className="eq">
          <div className="presets">
            {EQ_PRESETS.map((item) => (
              <button key={item.name} aria-pressed={item === preset} onClick={() => apply(item)}>
                {item.name}
              </button>
            ))}
          </div>
          <div className="meters" aria-live="polite">
            {preset.gains.map((gain, i) => (
              <div key={i}>
                <span className="meter">
                  <i style={{ height: 50 + gain * 3.7 + '%' }} />
                  <input
                    type="range"
                    min="-12"
                    max="12"
                    step=".5"
                    aria-label={EQ_LABELS[i]}
                    aria-valuetext={gain + ' dB'}
                    value={gain}
                    onChange={(e) =>
                      apply({
                        name: 'Custom',
                        gains: preset.gains.map((v, j) => (i === j ? +e.currentTarget.value : v)),
                      })
                    }
                  />
                </span>
                <strong>{EQ_LABELS[i]}</strong>
                <small>
                  {gain > 0 ? '+' : ''}
                  {gain} dB
                </small>
              </div>
            ))}
          </div>
        </div>
      </section>
    ),
  };
}
