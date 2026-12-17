/**
 * Official SoundCloud OAuth 2.1 Search Proxy (Cloudflare Worker)
 *
 * Uses SoundCloud's documented Client Credentials flow so your client_secret
 * stays safely on the server and is never shipped inside the desktop/web app.
 *
 * Setup:
 * 1. Register an app at https://soundcloud.com/you/apps to get Client ID & Secret.
 * 2. Create a Cloudflare Worker and add Secrets:
 *      - SOUNDCLOUD_CLIENT_ID
 *      - SOUNDCLOUD_CLIENT_SECRET
 * 3. Deploy this file and paste the Worker URL into Blackmamer Music ->
 *    Settings -> SoundCloud Official API -> Search Proxy URL.
 */

let cachedToken = null;
let tokenExpiresAt = 0;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

async function getAccessToken(env) {
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) {
    return cachedToken;
  }
  const basic = btoa(`${env.SOUNDCLOUD_CLIENT_ID}:${env.SOUNDCLOUD_CLIENT_SECRET}`);
  const res = await fetch('https://secure.soundcloud.com/oauth/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json; charset=utf-8',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    throw new Error(`SoundCloud OAuth failed: ${res.status}`);
  }
  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  return cachedToken;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    if (url.pathname === '/tracks') {
      const q = (url.searchParams.get('q') || '').trim();
      const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit') || 12)));
      if (!q) {
        return new Response('[]', { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
      }
      try {
        const token = await getAccessToken(env);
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
        return new Response(body, {
          status: scRes.status,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }
    return new Response(JSON.stringify({ status: 'ok', service: 'blackmamer-soundcloud-proxy' }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  },
};
