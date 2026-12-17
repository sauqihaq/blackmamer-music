const DEFAULT_STORE_URL = 'https://v0y38aj3vszzj5zj.public.blob.vercel-storage.com';
const SITE_ORIGIN = 'https://blackmamer-music.vercel.app';
const IPA_FILE = 'Blackmamer-Music-iOS-unsigned.ipa';
const BUNDLE_ID = 'com.blackmamer.music';
const MIN_IOS_VERSION = '14.0';

function isSafeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return !(host === 'localhost' || host.endsWith('.local') || /^(\d+\.){3}\d+$/.test(host) || host.includes(':'));
  } catch {
    return false;
  }
}

function parseContentRangeTotal(header) {
  if (typeof header !== 'string') return 0;
  const match = header.match(/\/(\d+)$/);
  if (!match) return 0;
  const total = Number.parseInt(match[1], 10);
  return Number.isFinite(total) && total > 0 ? total : 0;
}

async function probeIpaSize(upstreamUrl) {
  try {
    const head = await fetch(upstreamUrl, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'Accept-Encoding': 'identity' },
      signal: AbortSignal.timeout(4000),
    });
    if (!head.ok) return null;
    const ct = (head.headers.get('content-type') || '').toLowerCase();
    if (ct.startsWith('text/html')) return null;
    const rawLen = head.headers.get('content-length');
    const len = rawLen ? Number.parseInt(rawLen, 10) : 0;
    if (Number.isFinite(len) && len > 0) return len;

    // Fallback: ask for 1 byte to read exact total from Content-Range when upstream omits Content-Length on HEAD.
    const rangeRes = await fetch(upstreamUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { Range: 'bytes=0-0', 'Accept-Encoding': 'identity' },
      signal: AbortSignal.timeout(4000),
    });
    const status = rangeRes.status;
    const contentRange = rangeRes.headers.get('content-range');
    const fallbackLen = rangeRes.headers.get('content-length');
    await rangeRes.body?.cancel().catch(() => {});
    if (status === 206) {
      const total = parseContentRangeTotal(contentRange);
      if (total > 0) return total;
    }
    const parsedFallback = fallbackLen ? Number.parseInt(fallbackLen, 10) : 0;
    return Number.isFinite(parsedFallback) && parsedFallback > 0 ? parsedFallback : 0;
  } catch {
    return null;
  }
}

async function fetchManifest(storeBase) {
  if (!storeBase) return null;
  try {
    const bucket = Math.floor(Date.now() / 60000);
    const res = await fetch(`${storeBase}/version.json?t=${bucket}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const version =
      typeof data?.version === 'string' && /^\d+\.\d+\.\d+(?:-[\w.]+)?$/.test(data.version.trim())
        ? data.version.trim()
        : undefined;
    if (!version) return null;
    return {
      version,
      pubDate: typeof data?.pubDate === 'string' ? data.pubDate : new Date().toISOString(),
      notes: typeof data?.notes === 'string' && data.notes.trim() ? data.notes.trim() : `Rilis v${version} Blackmamer Music.`,
    };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawStore = (process.env.DOWNLOAD_STORE_URL || DEFAULT_STORE_URL).trim().replace(/\/+$/, '');
  const storeBase = isSafeHttpsUrl(rawStore) ? rawStore : '';
  const overrideIpa = process.env.DOWNLOAD_IPA_URL;
  const upstreamIpa = isSafeHttpsUrl(overrideIpa) ? overrideIpa.trim() : storeBase ? `${storeBase}/${IPA_FILE}` : '';

  const [size, manifest] = await Promise.all([
    upstreamIpa ? probeIpaSize(upstreamIpa) : Promise.resolve(null),
    fetchManifest(storeBase),
  ]);

  const versions = [];
  if (size !== null && size > 0) {
    const version = manifest?.version || '1.0.1';
    const downloadURL = isSafeHttpsUrl(overrideIpa)
      ? overrideIpa.trim()
      : `${SITE_ORIGIN}/downloads/${IPA_FILE}?v=${encodeURIComponent(version)}`;
    versions.push({
      version,
      buildVersion: version,
      date: manifest?.pubDate || '2026-12-17T00:00:00Z',
      localizedDescription:
        manifest?.notes || `Rilis v${version} Blackmamer Music. Perbaikan tampilan, stabilitas, dan dukungan tautan blackmamer://.`,
      downloadURL,
      size,
      minOSVersion: MIN_IOS_VERSION,
    });
  }

  const source = {
    name: 'Blackmamer Music',
    identifier: `${BUNDLE_ID}.source`,
    subtitle: 'Pemutar musik liquid-glass resmi dari Blackmamer Studio.',
    description:
      'Source resmi Blackmamer Music untuk SideStore dan AltStore. Pasang sekali lalu dapatkan notifikasi & update versi terbaru otomatis.',
    iconURL: `${SITE_ORIGIN}/icons/icon-512.png`,
    website: `${SITE_ORIGIN}/download`,
    tintColor: '#65A30D',
    featuredApps: [BUNDLE_ID],
    apps: [
      {
        name: 'Blackmamer Music',
        bundleIdentifier: BUNDLE_ID,
        developerName: 'Blackmamer Studio',
        subtitle: 'Streaming YouTube, SoundCloud & musik lokal.',
        localizedDescription:
          'Blackmamer Music adalah pemutar musik ringan bergaya liquid-glass dengan equalizer 5 band, lirik sinkron, kartu bagikan lagu, dukungan tautan blackmamer://, serta integrasi YouTube dan SoundCloud.',
        iconURL: `${SITE_ORIGIN}/icons/icon-512.png`,
        tintColor: '#65A30D',
        category: 'entertainment',
        screenshots: [],
        versions,
        appPermissions: {
          entitlements: [],
          privacy: {},
        },
      },
    ],
    news: [],
  };

  res.setHeader(
    'Cache-Control',
    versions.length > 0 ? 'public, s-maxage=60, stale-while-revalidate=300' : 'public, s-maxage=15, stale-while-revalidate=60',
  );
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).json(source);
}
