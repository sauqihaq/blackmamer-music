import type { SynthRecipe } from '../types/music';

const SAMPLE_RATE = 44100;
const MAX_CACHED_BUFFERS = 3; // Keep RAM footprint very light

const bufferCache = new Map<string, AudioBuffer>();

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createReverbImpulse(ctx: BaseAudioContext, seconds = 2.1, decay = 2.8): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      const white = Math.random() * 2 - 1;
      // Gentle warm 1-pole lowpass so reverb sounds velvety, never harsh
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env;
    }
  }
  return impulse;
}

function createNoiseBuffer(ctx: BaseAudioContext, duration = 0.25): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

/**
 * Renders a lush, seamless 8-bar stereo AudioBuffer on demand using OfflineAudioContext.
 * Zero external MP3 bloat, zero CORS errors, full live FFT & EQ responsiveness.
 */
export async function renderTrackLoop(trackId: string, recipe: SynthRecipe, decoder?: AudioContext): Promise<AudioBuffer> {
  const cached = bufferCache.get(trackId);
  if (cached) {
    // Refresh LRU order
    bufferCache.delete(trackId);
    bufferCache.set(trackId, cached);
    return cached;
  }

  // Android can spend tens of seconds convolving reverb in OfflineAudioContext.
  // These short Opus loops are renders of the bundled recipes, with no network dependency.
  if (decoder && /^bm-(0[1-9]|10)$/.test(trackId)) {
    try {
      const response = await fetch('/loops/' + trackId + '.ogg');
      if (response.ok) {
        const audio = await decoder.decodeAudioData(await response.arrayBuffer());
        return cacheLoop(trackId, audio);
      }
    } catch {
      // Older WebViews can still synthesize the same song below.
    }
  }

  const beat = 60 / recipe.bpm;
  const bar = beat * 4;
  const chordCount = recipe.chords.length; // 4 chords x 2 bars = 8 bars
  const chordDur = bar * 2;
  const totalDur = chordDur * chordCount;
  const totalFrames = Math.ceil(totalDur * SAMPLE_RATE);

  const offline = new OfflineAudioContext(2, totalFrames, SAMPLE_RATE);
  const noiseBuf = createNoiseBuffer(offline, 0.25);

  // Master bus with warm limiter
  const master = offline.createGain();
  master.gain.value = 0.82;
  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 18;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.008;
  comp.release.value = 0.22;
  master.connect(comp);
  comp.connect(offline.destination);

  // Shared lush stereo reverb send
  const reverb = offline.createConvolver();
  reverb.buffer = createReverbImpulse(offline, 2.0, 2.7);
  const reverbGain = offline.createGain();
  reverbGain.gain.value = recipe.reverbMix;
  reverb.connect(reverbGain);
  reverbGain.connect(master);

  // Stereo ping-pong-ish delay for arp/plucks
  const delayL = offline.createDelay(1.5);
  const delayR = offline.createDelay(1.5);
  delayL.delayTime.value = beat * 0.75;
  delayR.delayTime.value = beat * 1.125;
  const dFbL = offline.createGain();
  const dFbR = offline.createGain();
  dFbL.gain.value = 0.34;
  dFbR.gain.value = 0.30;
  const dFilter = offline.createBiquadFilter();
  dFilter.type = 'lowpass';
  dFilter.frequency.value = 2100;
  const merger = offline.createChannelMerger(2);
  const delayWet = offline.createGain();
  delayWet.gain.value = 0.28;
  delayL.connect(dFilter);
  dFilter.connect(dFbL);
  dFbL.connect(delayR);
  delayR.connect(dFbR);
  dFbR.connect(delayL);
  delayL.connect(merger, 0, 0);
  delayR.connect(merger, 0, 1);
  merger.connect(delayWet);
  delayWet.connect(master);

  // Sidechain pump bus for pads & bass
  const sidechain = offline.createGain();
  sidechain.gain.value = 1.0;
  sidechain.connect(master);

  // Pad filter with slow breathing sweep across the loop
  const padFilter = offline.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.Q.value = 1.1;
  padFilter.frequency.setValueAtTime(recipe.cutoff * 0.65, 0);
  padFilter.frequency.linearRampToValueAtTime(recipe.cutoff * 1.15, totalDur * 0.5);
  padFilter.frequency.linearRampToValueAtTime(recipe.cutoff * 0.65, totalDur);
  padFilter.connect(sidechain);
  padFilter.connect(reverb);

  // 1. Warm Silk Pads + Sub Bass + Felt Electric Piano
  recipe.chords.forEach((chord, ci) => {
    const start = ci * chordDur;
    const end = start + chordDur;

    // Pad voices (gentle detuned pairs)
    const padNotes = chord.slice(1);
    const voiceGain = recipe.padGain / Math.max(1, padNotes.length) * 0.42;
    padNotes.forEach((midi, ni) => {
      const freq = midiToFreq(midi);
      for (const detune of [-7, 7]) {
        const osc = offline.createOscillator();
        osc.type = ni % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = offline.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(voiceGain, start + beat * 1.1);
        g.gain.setValueAtTime(voiceGain, end - beat * 0.9);
        g.gain.linearRampToValueAtTime(0.0001, Math.min(totalDur, end + 0.04));
        const pan = offline.createStereoPanner();
        pan.pan.value = detune < 0 ? -0.38 : 0.38;
        osc.connect(g);
        g.connect(pan);
        pan.connect(padFilter);
        osc.start(start);
        osc.stop(Math.min(totalDur, end + 0.06));
      }
    });

    // Deep Sub Bass
    const rootFreq = midiToFreq(chord[0] - 12);
    const bassSteps = recipe.drums === 'pulse' || recipe.drums === 'deep' ? [0, 3, 4, 6] : [0, 4];
    bassSteps.forEach((bStep, bi) => {
      const bt = start + bStep * beat;
      const nextStep = bassSteps[bi + 1] ?? 8;
      const bDur = (nextStep - bStep) * beat;
      const osc = offline.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = rootFreq;
      const harm = offline.createOscillator();
      harm.type = 'triangle';
      harm.frequency.value = rootFreq * 2;
      const hGain = offline.createGain();
      hGain.gain.value = 0.16;
      const bg = offline.createGain();
      bg.gain.setValueAtTime(0.0001, bt);
      bg.gain.linearRampToValueAtTime(recipe.bassGain, bt + 0.025);
      bg.gain.exponentialRampToValueAtTime(Math.max(0.001, recipe.bassGain * 0.55), bt + bDur * 0.85);
      bg.gain.linearRampToValueAtTime(0.0001, Math.min(totalDur, bt + bDur));
      const bf = offline.createBiquadFilter();
      bf.type = 'lowpass';
      bf.frequency.value = 260;
      osc.connect(bf);
      harm.connect(hGain);
      hGain.connect(bf);
      bf.connect(bg);
      bg.connect(sidechain);
      osc.start(bt);
      harm.start(bt);
      osc.stop(Math.min(totalDur, bt + bDur + 0.02));
      harm.stop(Math.min(totalDur, bt + bDur + 0.02));
    });

    // Felt FM Electric Piano chords (gentle strum)
    const keyHits = recipe.drums === 'lofi' ? [0, 2.5, 4, 6.5] : [0, 4];
    keyHits.forEach((kh, hi) => {
      const kt = start + kh * beat;
      const vel = hi % 2 === 0 ? 1.0 : 0.72;
      const keyNotes = chord.slice(1, 5);
      keyNotes.forEach((midi, ni) => {
        const t0 = kt + ni * 0.022;
        if (t0 >= totalDur - 0.05) return;
        const freq = midiToFreq(midi);
        const carrier = offline.createOscillator();
        carrier.type = 'sine';
        carrier.frequency.value = freq;
        const mod = offline.createOscillator();
        mod.type = 'sine';
        mod.frequency.value = freq * 2;
        const modGain = offline.createGain();
        modGain.gain.setValueAtTime(freq * 0.85, t0);
        modGain.gain.exponentialRampToValueAtTime(0.01, t0 + 0.35);
        mod.connect(modGain);
        modGain.connect(carrier.frequency);

        const kg = offline.createGain();
        const peak = (recipe.keysGain / keyNotes.length) * vel * 0.58;
        kg.gain.setValueAtTime(0.0001, t0);
        kg.gain.linearRampToValueAtTime(peak, t0 + 0.014);
        kg.gain.exponentialRampToValueAtTime(0.0008, Math.min(totalDur, t0 + beat * 2.4));

        const pan = offline.createStereoPanner();
        pan.pan.value = -0.25 + (ni / Math.max(1, keyNotes.length - 1)) * 0.5;
        carrier.connect(kg);
        kg.connect(pan);
        pan.connect(master);
        pan.connect(reverb);
        carrier.start(t0);
        mod.start(t0);
        carrier.stop(Math.min(totalDur, t0 + beat * 2.5));
        mod.stop(Math.min(totalDur, t0 + beat * 2.5));
      });
    });
  });

  // 2. Delicate Stereo Arp / Pluck Motif
  if (recipe.arpGain > 0 && recipe.arp.length > 0) {
    const stepDur = recipe.drums === 'pulse' || recipe.drums === 'deep' ? beat * 0.5 : beat;
    const totalSteps = Math.floor(totalDur / stepDur);
    for (let s = 0; s < totalSteps; s++) {
      // Leave tasteful space so the motif breathes
      if (recipe.drums !== 'pulse' && s % 4 === 3) continue;
      const t0 = s * stepDur;
      const note = recipe.arp[s % recipe.arp.length];
      const osc = offline.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(note);
      const af = offline.createBiquadFilter();
      af.type = 'lowpass';
      af.frequency.setValueAtTime(recipe.cutoff * 1.45, t0);
      af.frequency.exponentialRampToValueAtTime(420, t0 + stepDur * 0.85);
      const ag = offline.createGain();
      const accent = s % 2 === 0 ? 1 : 0.65;
      ag.gain.setValueAtTime(0.0001, t0);
      ag.gain.linearRampToValueAtTime(recipe.arpGain * accent * 0.5, t0 + 0.008);
      ag.gain.exponentialRampToValueAtTime(0.0005, Math.min(totalDur, t0 + stepDur * 1.1));
      const pan = offline.createStereoPanner();
      pan.pan.value = Math.sin(s * 0.9) * 0.55;
      osc.connect(af);
      af.connect(ag);
      ag.connect(pan);
      pan.connect(master);
      pan.connect(delayL);
      pan.connect(reverb);
      osc.start(t0);
      osc.stop(Math.min(totalDur, t0 + stepDur * 1.2));
    }
  }

  // 3. Soft Tasteful Percussion + Sidechain
  const triggerKick = (t: number, punch = 0.62) => {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    const kg = offline.createGain();
    kg.gain.setValueAtTime(0.0001, t);
    kg.gain.linearRampToValueAtTime(punch, t + 0.005);
    kg.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
    osc.connect(kg);
    kg.connect(master);
    osc.start(t);
    osc.stop(t + 0.36);

    // Subtle ducking
    const duck = recipe.drums === 'pulse' || recipe.drums === 'deep' ? 0.58 : 0.82;
    sidechain.gain.setValueAtTime(1.0, Math.max(0, t - 0.005));
    sidechain.gain.linearRampToValueAtTime(duck, t + 0.015);
    sidechain.gain.exponentialRampToValueAtTime(1.0, Math.min(totalDur, t + beat * 0.55));
  };

  const triggerHat = (t: number, vol = 0.09, open = false) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6500 : 8200;
    const hg = offline.createGain();
    hg.gain.setValueAtTime(0.0001, t);
    hg.gain.linearRampToValueAtTime(vol, t + 0.003);
    hg.gain.exponentialRampToValueAtTime(0.0005, t + (open ? 0.14 : 0.045));
    const pan = offline.createStereoPanner();
    pan.pan.value = open ? 0.22 : -0.14;
    src.connect(hp);
    hp.connect(hg);
    hg.connect(pan);
    pan.connect(master);
    src.start(t);
    src.stop(t + (open ? 0.16 : 0.06));
  };

  const triggerSnare = (t: number, vol = 0.18) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650;
    bp.Q.value = 0.9;
    const sg = offline.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(vol, t + 0.004);
    sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);
    src.connect(bp);
    bp.connect(sg);
    sg.connect(master);
    sg.connect(reverb);
    src.start(t);
    src.stop(t + 0.2);
  };

  if (recipe.drums !== 'none') {
    const totalBars = chordCount * 2;
    for (let b = 0; b < totalBars; b++) {
      const bt = b * bar;
      if (recipe.drums === 'pulse' || recipe.drums === 'deep') {
        for (let q = 0; q < 4; q++) {
          triggerKick(bt + q * beat, recipe.drums === 'deep' ? 0.68 : 0.62);
          triggerHat(bt + (q + 0.5) * beat, 0.09, q % 2 === 1);
          triggerHat(bt + (q + 0.25) * beat, 0.035, false);
        }
        triggerSnare(bt + beat * 1, 0.18);
        triggerSnare(bt + beat * 3, 0.19);
      } else if (recipe.drums === 'lofi') {
        const swing = beat * 0.06;
        triggerKick(bt + 0, 0.52);
        triggerKick(bt + beat * 2.5 + swing, 0.42);
        triggerSnare(bt + beat * 1, 0.15);
        triggerSnare(bt + beat * 3, 0.16);
        for (let e = 0; e < 8; e++) {
          const offset = e % 2 === 1 ? swing : 0;
          triggerHat(bt + e * beat * 0.5 + offset, e % 2 === 0 ? 0.055 : 0.032, false);
        }
      } else if (recipe.drums === 'minimal') {
        triggerKick(bt + 0, 0.46);
        if (b % 2 === 1) triggerKick(bt + beat * 2.5, 0.34);
        triggerHat(bt + beat * 1.5, 0.04, false);
        triggerHat(bt + beat * 3.5, 0.05, true);
        triggerSnare(bt + beat * 2, 0.09);
      }
    }
  }

  const rendered = await offline.startRendering();
  // Smooth tiny 6ms loop boundary fade to guarantee zero click on wrap
  const fadeSamples = Math.min(256, Math.floor(rendered.length / 8));
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < fadeSamples; i++) {
      const f = i / fadeSamples;
      data[i] *= f;
      data[data.length - 1 - i] *= f;
    }
  }

  return cacheLoop(trackId, rendered);
}

function cacheLoop(trackId: string, rendered: AudioBuffer): AudioBuffer {
  if (bufferCache.size >= MAX_CACHED_BUFFERS) {
    const oldest = bufferCache.keys().next().value;
    if (oldest) bufferCache.delete(oldest);
  }
  bufferCache.set(trackId, rendered);
  return rendered;
}
