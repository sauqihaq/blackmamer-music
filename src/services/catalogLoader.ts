import type { RemoteCatalogPayload } from '../types/music';

/**
 * Fetches an optional remote catalog.json so you can publish new direct-stream
 * or SoundCloud tracks without requiring users to reinstall the app.
 */
export async function fetchRemoteCatalog(url: string): Promise<RemoteCatalogPayload | null> {
  const target = url.trim();
  if (!target) return null;
  try {
    const res = await fetch(target, { cache: 'no-cache' });
    if (!res.ok) return null;
    const data = (await res.json()) as RemoteCatalogPayload;
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}
