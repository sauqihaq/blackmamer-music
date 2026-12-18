import { matchAudio, songIdentity } from '../audio/audioMatch';
import { searchSoundCloudOfficial } from '../audio/soundcloudWidget';
import { searchAudiusTracks } from '../providers/audius';
import type { AppSettings, SoundCloudSearchResult, Track } from '../types/music';
import { isValidSoundCloudUrl } from '../utils/format';
import { isTauri } from './platform';

function fromCloud(items: SoundCloudSearchResult[]): Track[] {
  return items.filter(t => t.title && t.artist && isValidSoundCloudUrl(t.permalinkUrl)).map(t => ({
    id: t.id, title: t.title, artist: t.artist, cover: t.cover, genre: t.genre || 'SoundCloud',
    album: 'SoundCloud', source: 'soundcloud', soundcloudUrl: t.permalinkUrl, duration: t.duration || 0,
  }));
}

export async function findFullAudio(song: Track, settings: AppSettings, controller: AbortController) {
  const { title, artist } = songIdentity(song);
  if (title.length < 2 || !artist || artist === 'youtube' || !navigator.onLine) return;
  const { signal } = controller;
  const query = (artist + ' ' + title).slice(0, 120);
  const server = isTauri() ? 'https://blackmamer-music.vercel.app' : '';
  const sources: Promise<Track[]>[] = [
    fetch(server + '/api/community?q=' + encodeURIComponent(title.slice(0, 72)), { signal })
      .then(res => res.ok ? res.json() : []).then(fromCloud),
  ];
  if (settings.audius.enabled) sources.push(searchAudiusTracks(query, { signal, limit: 8, apiKey: settings.audius.apiKey }));
  const sc = settings.soundcloud;
  if (sc.proxyUrl || sc.clientId || sc.accessToken) sources.push(searchSoundCloudOfficial(query, sc, signal).then(fromCloud));
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    return await Promise.any(sources.map(async source => {
      const match = matchAudio(song, await source);
      if (!match) throw new Error('No full match');
      return match;
    }));
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
