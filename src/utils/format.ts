import type { LyricLine } from '../types/music';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function isValidSoundCloudUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase();
    return (
      host === 'soundcloud.com' ||
      host === 'www.soundcloud.com' ||
      host === 'm.soundcloud.com' ||
      host === 'on.soundcloud.com'
    );
  } catch {
    return false;
  }
}

export function getActiveLyricIndex(lyrics: LyricLine[] | undefined, currentTime: number): number {
  if (!lyrics || lyrics.length === 0) return -1;
  let active = 0;
  for (let i = 0; i < lyrics.length; i++) {
    if (lyrics[i].time <= currentTime + 0.15) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function parseTitleFromSoundCloudUrl(url: string): { title: string; artist: string } {
  try {
    const u = new URL(url.trim());
    const parts = u.pathname.split('/').filter(Boolean);
    const clean = (s: string) =>
      decodeURIComponent(s)
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      return {
        artist: clean(parts[0]),
        title: last === 'sets' ? `${clean(parts[0])} Set` : clean(last),
      };
    }
    if (parts.length === 1) {
      return { artist: clean(parts[0]), title: `${clean(parts[0])} (SoundCloud)` };
    }
  } catch {
    // ignore
  }
  return { artist: 'SoundCloud', title: 'SoundCloud Track' };
}
