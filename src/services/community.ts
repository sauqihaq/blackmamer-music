import { useEffect, useState } from 'react';
import type { SoundCloudSearchResult } from '../types/music';
import { isTauri } from './platform';

const endpoint = isTauri() ? 'https://blackmamer-music.vercel.app/api/community' : '/api/community';

export async function shareSoundCloudTrack(raw: string): Promise<'saved' | 'local' | 'failed'> {
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.port || [...url.searchParams.keys()].some(k => /secret|token/i.test(k))) return 'local';
    const short = url.hostname === 'on.soundcloud.com';
    if (!(short ? /^\/[\w-]+\/?$/ : /^\/[\w-]+\/[\w-]+\/?$/).test(url.pathname)) return 'local';
    const res = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url.origin + url.pathname }), signal: AbortSignal.timeout(18000),
      keepalive: true,
    });
    if (res.status === 422) return 'local';
    if (res.ok && (await res.json()).id) return 'saved';
  } catch { /* Local playback stays available when offline. */ }
  return 'failed';
}

export function useCommunitySearch(query: string) {
  const term = query.trim();
  const [result, setResult] = useState<{ term: string; items: SoundCloudSearchResult[]; error?: boolean }>();
  useEffect(() => {
    if (term.length < 2 || /https?:\/\//i.test(term)) {
      setResult(undefined);
      return;
    }
    const ac = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(endpoint + '?q=' + encodeURIComponent(term), { signal: ac.signal, cache: 'no-store' });
        if (!res.ok) throw new Error();
        const items = await res.json();
        if (!Array.isArray(items)) throw new Error();
        if (!ac.signal.aborted) setResult({ term, items });
      } catch {
        if (!ac.signal.aborted) setResult({ term, items: [], error: true });
      }
    }, 300);
    return () => { clearTimeout(timer); ac.abort(); };
  }, [term]);
  return result?.term === term ? result : undefined;
}
