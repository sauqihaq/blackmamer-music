/**
 * Vercel Serverless Function — Official YouTube Data API v3 & oEmbed Proxy
 *
 * Endpoints:
 *   GET /api/youtube?url=<youtube-url>   -> Official oEmbed lookup (100% free, NO API key needed)
 *   GET /api/youtube?q=<query>&limit=8   -> Official YouTube Data API v3 search (free 10k units/day)
 *
 * Environment Variables in Vercel Dashboard -> Project -> Settings:
 *   YOUTUBE_API_KEY         (optional — only needed for live keyword search)
 *   VITE_YOUTUBE_PROXY_URL  = https://<your-project>.vercel.app/api
 *
 * Playback always uses YouTube's official IFrame Player API in a visible player
 * (>= 200x200 px) in compliance with YouTube's Terms of Service.
 */

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const searchCache = new Map();

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function extractVideoId(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    let id = null;
    if (host === 'youtu.be') {
      id = u.pathname.split('/').filter(Boolean)[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (u.pathname === '/watch') {
        id = u.searchParams.get('v');
      } else {
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live')) {
          id = parts[1];
        }
      }
    }
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

function parseIsoDuration(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(String(iso || ''));
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

function cacheSet(key, data) {
  if (searchCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = searchCache.keys().next().value;
    if (oldest !== undefined) searchCache.delete(oldest);
  }
  searchCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // Mode 1: Resolve single public YouTube URL via official oEmbed (no API key required)
  const rawUrl = String(req.query.url || '').trim();
  if (rawUrl) {
    const videoId = extractVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({ error: 'Link YouTube tidak valid.' });
      return;
    }
    const permalinkUrl = `https://www.youtube.com/watch?v=${videoId}`;
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(permalinkUrl)}`
      );
      if (oembedRes.status === 401 || oembedRes.status === 403) {
        res.status(403).json({ error: 'Video ini tidak mengizinkan pemutaran embed oleh pemiliknya.' });
        return;
      }
      if (!oembedRes.ok) {
        res.status(404).json({ error: 'Video YouTube tidak ditemukan atau bersifat privat.' });
        return;
      }
      const data = await oembedRes.json();
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      res.status(200).json({
        id: `yt-${videoId}`,
        videoId,
        title: String(data.title || 'YouTube Track').trim(),
        artist: String(data.author_name || 'YouTube').trim(),
        cover: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        duration: 0,
        permalinkUrl,
      });
    } catch {
      res.status(502).json({ error: 'Gagal menghubungi YouTube oEmbed.' });
    }
    return;
  }

  // Mode 2: Official YouTube Data API v3 search
  const q = String(req.query.q || '').trim();
  const limit = Math.min(12, Math.max(1, Number(req.query.limit || 8) || 8));
  if (!q) {
    res.status(200).json([]);
    return;
  }

  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
  if (!apiKey) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({
      code: 'NOT_CONFIGURED',
      error: 'Missing YOUTUBE_API_KEY in Vercel env.',
    });
    return;
  }

  const cacheKey = `${q.toLowerCase()}::${limit}`;
  const hit = searchCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    res.setHeader('X-Cache', 'HIT');
    res.status(200).json(hit.data);
    return;
  }

  try {
    const searchParams = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      maxResults: String(limit),
      regionCode: 'ID',
      q,
      key: apiKey,
    });
    const searchRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`, {
      headers: { Accept: 'application/json' },
    });
    if (!searchRes.ok) {
      const errBody = await searchRes.json().catch(() => null);
      const reason = errBody?.error?.errors?.[0]?.reason || '';
      if (searchRes.status === 403 && reason === 'quotaExceeded') {
        res.setHeader('Cache-Control', 'no-store');
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error: 'Kuota harian gratis YouTube API (10.000 unit/hari) habis. Reset besok, atau tempel link YouTube langsung.',
        });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.status(searchRes.status === 400 || searchRes.status === 403 ? 403 : 502).json({
        error: reason ? `YouTube API error: ${reason}` : `YouTube API returned HTTP ${searchRes.status}`,
      });
      return;
    }

    const searchData = await searchRes.json();
    const rawItems = Array.isArray(searchData.items) ? searchData.items : [];
    const videoIds = rawItems
      .map((item) => item?.id?.videoId)
      .filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id));

    if (videoIds.length === 0) {
      cacheSet(cacheKey, []);
      res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
      res.status(200).json([]);
      return;
    }

    // Lightweight 1-unit videos.list batch for exact duration & embeddable confirmation
    const detailMap = new Map();
    const detailParams = new URLSearchParams({
      part: 'contentDetails,status',
      id: videoIds.join(','),
      key: apiKey,
    });
    const detailRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${detailParams.toString()}`, {
      headers: { Accept: 'application/json' },
    }).catch(() => null);
    if (detailRes && detailRes.ok) {
      const detailData = await detailRes.json().catch(() => null);
      const list = Array.isArray(detailData?.items) ? detailData.items : [];
      for (const d of list) {
        if (d?.id) {
          detailMap.set(d.id, {
            duration: parseIsoDuration(d.contentDetails?.duration),
            embeddable: d.status?.embeddable !== false,
          });
        }
      }
    }

    const results = rawItems
      .map((item) => {
        const videoId = item?.id?.videoId;
        if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
        const info = detailMap.get(videoId);
        if (info && !info.embeddable) return null;
        const snip = item.snippet || {};
        return {
          id: `yt-${videoId}`,
          videoId,
          title: decodeHtml(snip.title || 'YouTube Track').trim(),
          artist: decodeHtml(snip.channelTitle || 'YouTube').trim(),
          duration: info?.duration || 0,
          cover:
            snip.thumbnails?.high?.url ||
            snip.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          permalinkUrl: `https://www.youtube.com/watch?v=${videoId}`,
        };
      })
      .filter(Boolean);

    cacheSet(cacheKey, results);
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    res.setHeader('X-Cache', 'MISS');
    res.status(200).json(results);
  } catch {
    res.status(502).json({ error: 'Gagal menghubungi YouTube API.' });
  }
}
