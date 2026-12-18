import type { Track } from '../types/music';

// Keep remix, live, cover, speed and other version labels in the comparison.
function clean(text: string) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/\b(?:official\s+)?(?:(?:music|lyric|lyrics)\s+video|official\s+video|audio|visuali[sz]er|lyrics?|video\s+clip)\b/gi, ' ')
    .replace(/\b(?:official|hd|4k|1080p|720p)\b/gi, ' ')
    .replace(/\b(?:ft|featuring)\b/g, 'feat')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function songIdentity(track: Pick<Track, 'title' | 'artist'>) {
  const parts = track.title.split(/\s+[-–—|]\s+/);
  const artist = clean(parts.length === 2 ? parts[0] : track.artist.replace(/(?:VEVO| - Topic)$/i, ''));
  const title = clean(parts.length === 2 ? parts[1] : track.title);
  return { artist, title };
}

export function fullAudio(track: Track) {
  if (track.isPreview || track.source === 'chart' || track.source === 'youtube' || track.source === 'synth') return false;
  if (track.source === 'soundcloud') return Boolean(track.soundcloudUrl && !track.soundcloudUrl.includes('/sets/'));
  return Boolean(track.audioUrl);
}

export function matchAudio(song: Track, candidates: Track[]) {
  if (song.youtubeId) {
    const chosen = candidates.find(t => t.audioFor?.includes(song.youtubeId!) && fullAudio(t));
    if (chosen) return chosen;
  }
  const ref = songIdentity(song);
  if (!ref.title || !ref.artist || /^(youtube|unknown artist|various artists|local file)$/.test(ref.artist)) return;
  const same = (a: string, b: string) => a.replaceAll(' ', '') === b.replaceAll(' ', '');
  return candidates.find(t => {
    if (!fullAudio(t) || (t.duration > 0 && t.duration <= 30)) return false;
    const test = songIdentity(t);
    if (!same(test.artist, ref.artist) || !same(test.title, ref.title)) return false;
    // Some imported files only have a placeholder duration until first play.
    if (song.duration > 30 && t.duration > 30 && t.source !== 'local' && t.source !== 'soundcloud'
        && Math.abs(t.duration - song.duration) > 10) return false;
    return true;
  });
}
