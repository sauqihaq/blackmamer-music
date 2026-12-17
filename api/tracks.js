/**
 * Vercel Serverless Function — Official SoundCloud OAuth 2.1 Search Proxy
 *
 * Endpoint: GET /api/tracks?q=<query>&limit=12
 *
 * Add these Environment Variables in Vercel Dashboard -> Project -> Settings:
 *   SOUNDCLOUD_CLIENT_ID
 *   SOUNDCLOUD_CLIENT_SECRET
 *   VITE_SOUNDCLOUD_PROXY_URL = https://<your-project>.vercel.app/api
 *
 * Works across Web/PWA, Windows (.exe), Android (.apk), and iOS (.ipa) from
 * one free Vercel deployment (no separate Cloudflare Worker required).
 */

let cachedToken = null;
let tokenExpiresAt = 0;

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

async function getAccessToken() {
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) {
    return cachedToken;
  }
  const clientId = process.env.SOUNDCLOUD_CLIENT_ID;
  const clientSecret = process.env.SOUNDCLOUD_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Missing SOUNDCLOUD_CLIENT_ID or SOUNDCLOUD_CLIENT_SECRET in Vercel env.');
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenRes = await fetch('https://secure.soundcloud.com/oauth/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json; charset=utf-8',
    },
    body: 'grant_type=client_credentials',
  });
  if (!tokenRes.ok) {
    const detail = await tokenRes.text().catch(() => '');
    throw new Error(`SoundCloud OAuth failed (${tokenRes.status}): ${detail.slice(0, 120)}`);
  }
  const data = await tokenRes.json();
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
  return cachedToken;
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

  const q = String(req.query.q || '').trim();
  const limit = Math.min(20, Math.max(1, Number(req.query.limit || 12) || 12));
  if (!q) {
    res.status(200).json([]);
    return;
  }

  try {
    const token = await getAccessToken();
    const scRes = await fetch(
      `https://api.soundcloud.com/tracks?q=${encodeURIComponent(q)}&limit=${limit}&access=playable`,
      {
        headers: {
          Authorization: `OAuth ${token}`,
          Accept: 'application/json; charset=utf-8',
        },
      }
    );
    const body = await scRes.text();
    res.status(scRes.status).setHeader('Content-Type', 'application/json; charset=utf-8').send(body);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Proxy error' });
  }
}
