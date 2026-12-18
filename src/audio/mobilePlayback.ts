import type { Track } from '../types/music';

type SessionPort = {
  postMessage: (data: string) => void;
  onmessage: ((message: MessageEvent<string>) => void) | null;
};

export function isMobilePlayback() {
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

// A real finite audio resource lets the OS carry playback and track completion
// while Web Audio timers are throttled. Reuse the same PCM Blob for every bar.
export function mobileSong(loop: AudioBuffer, seconds: number): Blob {
  const frames = Math.round(loop.sampleRate * seconds);
  if (!loop.length || !Number.isSafeInteger(frames) || frames <= 0 || seconds > 900) {
    throw new Error('Invalid built-in song length');
  }
  const header = new DataView(new ArrayBuffer(44));
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) header.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  header.setUint32(4, 36 + frames * 4, true);
  text(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 2, true);
  header.setUint32(24, loop.sampleRate, true);
  header.setUint32(28, loop.sampleRate * 4, true);
  header.setUint16(32, 4, true);
  header.setUint16(34, 16, true);
  text(36, 'data');
  header.setUint32(40, frames * 4, true);
  const pcm = new Int16Array(loop.length * 2);
  for (let ch = 0; ch < 2; ch++) {
    const samples = loop.getChannelData(Math.min(ch, loop.numberOfChannels - 1));
    for (let i = 0; i < loop.length; i++) {
      pcm[i * 2 + ch] = Math.round(32767 * Math.max(-1, Math.min(1, samples[i])));
    }
  }
  const part = new Blob([pcm]);
  const pieces: BlobPart[] = [header];
  for (let n = 0; n < frames; n += loop.length) {
    pieces.push(n + loop.length <= frames ? part : part.slice(0, (frames - n) * 4));
  }
  return new Blob(pieces, { type: 'audio/wav' });
}

// The Android shell exposes this port only on the app's local origin.
export class AndroidPlayback {
  private port?: SessionPort;
  private last = '';

  constructor(handle: (action: string, position?: number) => void) {
    const port = (window as Window & { BlackmamerPlayback?: SessionPort }).BlackmamerPlayback;
    if (!port || window !== window.top) return;
    this.port = port;
    port.onmessage = event => {
      const [action, value] = event.data.split(':');
      if (action === 'seekto' && !Number.isFinite(Number(value))) return;
      handle(action, Number(value));
    };
  }

  get connected() {
    return Boolean(this.port);
  }

  sync(track: Track | null, playing: boolean, position: number, duration: number) {
    if (!this.port) return;
    if (!track || track.source === 'youtube') {
      this.stop();
      return;
    }
    if (!playing && !this.last) return;
    const data = JSON.stringify({
      title: track.title.slice(0, 200), artist: track.artist.slice(0, 200),
      playing, position: Math.round(position * 1000), duration: Math.round(duration * 1000),
    });
    if (data === this.last) return;
    this.last = data;
    this.port.postMessage(data);
  }

  stop() {
    if (this.last) this.port?.postMessage('stop');
    this.last = '';
  }

  dispose() {
    this.stop();
    if (this.port) this.port.onmessage = null;
  }
}
