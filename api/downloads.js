const DEFAULT_STORE_URL = 'https://v0y38aj3vszzj5zj.public.blob.vercel-storage.com';

const CATALOG = {
  android: {
    file: 'Blackmamer-Music-Android-arm64.apk',
    envKey: 'DOWNLOAD_APK_URL',
  },
  windows: {
    file: 'Blackmamer-Music-Windows-x64.exe',
    envKey: 'DOWNLOAD_EXE_URL',
  },
  ios: {
    file: 'Blackmamer-Music-iOS-unsigned.ipa',
    envKey: 'DOWNLOAD_IPA_URL',
  },
};

function isSafeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || /^(\d+\.){3}\d+$/.test(host) || host.includes(':')) {
      return false;
    }
    return true;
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

async function probeFile(upstreamUrl, publicUrl, fileName) {
  try {
    const res = await fetch(upstreamUrl, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'Accept-Encoding': 'identity' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.startsWith('text/html')) return null;
    const rawLen = res.headers.get('content-length');
    let size = rawLen ? Number.parseInt(rawLen, 10) : 0;
    if (rawLen && (!Number.isFinite(size) || size <= 0)) return null;
    if (!size) {
      const rangeRes = await fetch(upstreamUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: { Range: 'bytes=0-0', 'Accept-Encoding': 'identity' },
        signal: AbortSignal.timeout(4000),
      });
      const contentRange = rangeRes.headers.get('content-range');
      const status = rangeRes.status;
      await rangeRes.body?.cancel().catch(() => {});
      if (status === 206) {
        size = parseContentRangeTotal(contentRange);
      }
    }
    return {
      url: publicUrl,
      name: fileName,
      size: Number.isFinite(size) && size > 0 ? size : undefined,
    };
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
    const version = typeof data?.version === 'string' && /^[\d]+\.[\d]+\.[\d]+(?:-[\w.]+)?$/.test(data.version.trim())
      ? data.version.trim()
      : undefined;
    if (!version) return null;
    return {
      version,
      pubDate: typeof data?.pubDate === 'string' ? data.pubDate : undefined,
      notes: typeof data?.notes === 'string' ? data.notes : undefined,
    };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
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

  const [entries, manifest] = await Promise.all([
    Promise.all(
      Object.entries(CATALOG).map(async ([platform, meta]) => {
        const override = process.env[meta.envKey];
        if (isSafeHttpsUrl(override)) {
          const found = await probeFile(override.trim(), override.trim(), meta.file);
          return [platform, found];
        }
        if (!storeBase) return [platform, null];
        const upstream = `${storeBase}/${meta.file}`;
        const found = await probeFile(upstream, `/downloads/${meta.file}`, meta.file);
        return [platform, found];
      }),
    ),
    fetchManifest(storeBase),
  ]);

  const files = {};
  const versionSuffix = manifest?.version ? `?v=${encodeURIComponent(manifest.version)}` : '';
  for (const [platform, item] of entries) {
    if (!item) continue;
    const url = versionSuffix && item.url.startsWith('/downloads/') ? `${item.url}${versionSuffix}` : item.url;
    files[platform] = { ...item, url };
  }

  const hasAny = Object.keys(files).length > 0;
  res.setHeader(
    'Cache-Control',
    hasAny ? 'public, s-maxage=60, stale-while-revalidate=300' : 'public, s-maxage=15, stale-while-revalidate=60',
  );
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const payload = { files };
  if (manifest?.version) payload.version = manifest.version;
  if (manifest?.pubDate) payload.pubDate = manifest.pubDate;
  if (manifest?.notes) payload.notes = manifest.notes;
  res.status(200).json(payload);
}
