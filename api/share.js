/**
 * Vercel Serverless Function — Shareable Track Links (Open Graph) & Cover Proxy
 *
 * Endpoints:
 *   GET /s?y=<youtubeId>                  -> Rich OG preview + redirect to SPA
 *   GET /s?sc=<artist>/<track>            -> Rich OG preview + redirect to SPA
 *   GET /s?au=<audiusId>                  -> Rich OG preview + redirect to SPA
 *   GET /s?t=<title>&a=<artist>[&c=... ]  -> Rich OG preview + redirect to SPA
 *   GET /api/share?img=<https-cover-url>  -> Allowlisted CORS-safe cover proxy for Canvas PNG export
 */

export const PUBLIC_ORIGIN = 'https://blackmamer-music.vercel.app';
export const DOWNLOAD_URL = `${PUBLIC_ORIGIN}/download`;
export const APP_SCHEME = 'blackmamer';
export const ANDROID_PACKAGE = 'com.blackmamer.music';
const FALLBACK_IMAGE = `${PUBLIC_ORIGIN}/icons/icon-512.png`;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const ALLOWED_COVER_HOSTS = [
  /^(?:i\d?|img)\.ytimg\.com$/i,
  /^img\.youtube\.com$/i,
  /^i\d+\.sndcdn\.com$/i,
  /^is\d+-ssl\.mzstatic\.com$/i,
  /^(?:e-)?cdns?-images\.dzcdn\.net$/i,
  /^lh\d+\.googleusercontent\.com$/i,
  /^yt\d+\.ggpht\.com$/i,
  /^blackmamer-music\.vercel\.app$/i,
];

export function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isAllowedCoverUrl(raw) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2048) return false;
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
  return ALLOWED_COVER_HOSTS.some((re) => re.test(u.hostname));
}

export function canonicalSoundCloudPath(raw) {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().replace(/^\/+|\/+$/g, '');
  if (!/^[a-zA-Z0-9_-]{1,100}\/[a-zA-Z0-9_-]{1,255}$/.test(clean)) return null;
  const [, slug] = clean.split('/');
  if (/^sets$/i.test(slug)) return null;
  return clean.toLowerCase();
}

function cleanText(raw, max) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function buildTargetUrls(params, canonicalUrl) {
  const qs = params.toString();
  const suffix = qs ? `?${qs}` : '';
  return {
    canonicalUrl,
    hasTrack: Boolean(qs),
    redirectPath: qs ? `/?${qs}` : '/',
    appUrl: qs ? `${APP_SCHEME}://open${suffix}` : `${APP_SCHEME}://open`,
    intentUrl: `intent://open${suffix}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(DOWNLOAD_URL)};end`,
    downloadUrl: DOWNLOAD_URL,
  };
}

export async function resolveShareTarget(query, request = fetch) {
  const y = cleanText(query?.y, 16);
  const sc = canonicalSoundCloudPath(query?.sc);
  const au = cleanText(query?.au, 40);
  const fallbackTitle = cleanText(query?.t, 160);
  const fallbackArtist = cleanText(query?.a, 120);
  const rawCover = cleanText(query?.c, 2048);
  const safeId = /^[a-zA-Z0-9_:-]{1,64}$/.test(String(query?.id || '')) ? String(query.id) : '';

  if (/^[a-zA-Z0-9_-]{11}$/.test(y)) {
    const cover = `https://i.ytimg.com/vi/${y}/hqdefault.jpg`;
    let title = fallbackTitle || 'YouTube Track';
    let artist = fallbackArtist || 'YouTube';
    try {
      const res = await request(
        `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${y}`)}`,
        { redirect: 'error', signal: AbortSignal.timeout(4000) }
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.title) title = cleanText(data.title, 160);
        if (data?.author_name) artist = cleanText(data.author_name, 120);
      }
    } catch {
      // Keep fallback metadata if oEmbed is unreachable
    }
    const redirectParams = new URLSearchParams({ share: '1', y });
    if (fallbackTitle) redirectParams.set('t', fallbackTitle);
    if (fallbackArtist) redirectParams.set('a', fallbackArtist);
    return {
      title,
      artist,
      cover,
      ...buildTargetUrls(redirectParams, `${PUBLIC_ORIGIN}/s?y=${encodeURIComponent(y)}`),
    };
  }

  if (sc) {
    const scUrl = `https://soundcloud.com/${sc}`;
    let title = fallbackTitle || sc.split('/')[1].replace(/[-_]+/g, ' ');
    let artist = fallbackArtist || sc.split('/')[0].replace(/[-_]+/g, ' ');
    let cover = FALLBACK_IMAGE;
    try {
      const res = await request(
        `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(scUrl)}`,
        { redirect: 'error', signal: AbortSignal.timeout(4000) }
      );
      if (res.ok) {
        const data = await res.json();
        const isTrack = /api\.soundcloud\.com%2Ftracks%2F(\d+)(?:&|")/i.test(data?.html || '');
        if (isTrack && data?.title && data?.author_name) {
          const author = cleanText(data.author_name, 120);
          const rawTitle = cleanText(data.title, 180);
          const suffix = ` by ${author}`;
          title = (rawTitle.endsWith(suffix) ? rawTitle.slice(0, -suffix.length) : rawTitle).slice(0, 160);
          artist = author;
          const thumb = String(data.thumbnail_url || '').replace('-large.', '-t500x500.');
          if (isAllowedCoverUrl(thumb)) cover = thumb;
        }
      }
    } catch {
      // Keep fallback metadata
    }
    const redirectParams = new URLSearchParams({ share: '1', sc });
    return {
      title,
      artist,
      cover,
      ...buildTargetUrls(redirectParams, `${PUBLIC_ORIGIN}/s?sc=${encodeURIComponent(sc).replace(/%2F/gi, '/')}`),
    };
  }

  if (/^[a-zA-Z0-9]{1,32}$/.test(au)) {
    let title = fallbackTitle || 'Audius Track';
    let artist = fallbackArtist || 'Audius';
    let cover = isAllowedCoverUrl(rawCover) ? rawCover : FALLBACK_IMAGE;
    try {
      const res = await request(
        `https://api.audius.co/v1/tracks/${encodeURIComponent(au)}?app_name=BlackmamerMusic`,
        {
          headers: { Accept: 'application/json', 'User-Agent': 'BlackmamerMusic/1.0' },
          redirect: 'error',
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const payload = await res.json();
        const d = payload?.data;
        if (d?.title) title = cleanText(d.title, 160);
        if (d?.user?.name || d?.user?.handle) artist = cleanText(d.user.name || d.user.handle, 120);
        const art = d?.artwork?.['480x480'] || d?.artwork?.['1000x1000'] || '';
        if (isAllowedCoverUrl(art)) cover = art;
      }
    } catch {
      // Keep fallback metadata
    }
    const redirectParams = new URLSearchParams({ share: '1', au });
    return {
      title,
      artist,
      cover,
      ...buildTargetUrls(redirectParams, `${PUBLIC_ORIGIN}/s?au=${encodeURIComponent(au)}`),
    };
  }

  if (fallbackTitle) {
    const artist = fallbackArtist || 'Blackmamer Music';
    const cover = isAllowedCoverUrl(rawCover) ? rawCover : FALLBACK_IMAGE;
    const canonParams = new URLSearchParams({ t: fallbackTitle, a: artist });
    if (cover !== FALLBACK_IMAGE) canonParams.set('c', cover);
    if (safeId) canonParams.set('id', safeId);
    const redirectParams = new URLSearchParams({ share: '1', t: fallbackTitle, a: artist });
    if (cover !== FALLBACK_IMAGE) redirectParams.set('c', cover);
    if (safeId) redirectParams.set('id', safeId);
    return {
      title: fallbackTitle,
      artist,
      cover,
      ...buildTargetUrls(redirectParams, `${PUBLIC_ORIGIN}/s?${canonParams.toString()}`),
    };
  }

  return {
    title: 'Blackmamer Music',
    artist: '',
    cover: FALLBACK_IMAGE,
    hasTrack: false,
    canonicalUrl: PUBLIC_ORIGIN,
    redirectPath: '/',
    appUrl: `${APP_SCHEME}://open`,
    intentUrl: `intent://open#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(DOWNLOAD_URL)};end`,
    downloadUrl: DOWNLOAD_URL,
  };
}

function safeJsonForScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export function buildOgHtml(meta) {
  const fullTitle = meta.artist ? `${meta.title} — ${meta.artist} | Blackmamer Music` : 'Blackmamer Music';
  const description = meta.artist
    ? `Dengarkan "${meta.title}" oleh ${meta.artist} di Blackmamer Music.`
    : 'Lightweight spatial glass music player across Web, Windows, Android, and iOS.';
  const safeWebPath = typeof meta.redirectPath === 'string' && meta.redirectPath.startsWith('/') ? meta.redirectPath : '/';
  const safeAppUrl = typeof meta.appUrl === 'string' && meta.appUrl.startsWith(`${APP_SCHEME}://`) ? meta.appUrl : `${APP_SCHEME}://open`;
  const safeIntentUrl = typeof meta.intentUrl === 'string' && meta.intentUrl.startsWith('intent://') ? meta.intentUrl : safeAppUrl;
  const safeDownloadUrl = typeof meta.downloadUrl === 'string' && meta.downloadUrl.startsWith(PUBLIC_ORIGIN) ? meta.downloadUrl : DOWNLOAD_URL;
  const shouldOpenApp = Boolean(meta.hasTrack);
  const isYtLetterbox = /ytimg\.com\/vi\/[^/]+\/(?:hqdefault|sddefault)\.jpg/i.test(meta.cover || '');

  const launchScript = shouldOpenApp
    ? `(function(){
      var appUrl=${safeJsonForScript(safeAppUrl)};
      var intentUrl=${safeJsonForScript(safeIntentUrl)};
      var downloadUrl=${safeJsonForScript(safeDownloadUrl)};
      var ua=navigator.userAgent||'';
      var isAndroid=/Android/i.test(ua);
      var isFirefox=/Firefox|FxiOS/i.test(ua);
      var isIOS=/iPhone|iPad|iPod/i.test(ua);
      var left=false;
      var timer=0;
      function markLeft(){left=true;if(timer)clearTimeout(timer);}
      document.addEventListener('visibilitychange',function(){if(document.hidden)markLeft();});
      window.addEventListener('pagehide',markLeft);
      window.addEventListener('blur',markLeft);
      var openBtn=document.getElementById('open-app');
      if(openBtn&&isAndroid&&!isFirefox)openBtn.href=intentUrl;
      var target=(isAndroid&&!isFirefox)?intentUrl:appUrl;
      timer=setTimeout(function(){
        if(!left&&!document.hidden){
          var st=document.getElementById('status');
          if(st)st.textContent='Aplikasi belum terdeteksi — mengalihkan ke halaman download...';
          window.location.replace(downloadUrl);
        }
      },isAndroid?2200:(isIOS?1800:1600));
      try{window.location.href=target;}catch(_e){}
    })();`
    : `window.location.replace(${safeJsonForScript(safeWebPath)});`;

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="theme-color" content="#050608" />
  <meta property="og:type" content="${meta.artist ? 'music.song' : 'website'}" />
  <meta property="og:site_name" content="Blackmamer Music" />
  <meta property="og:title" content="${escapeHtml(meta.artist ? `${meta.title} — ${meta.artist}` : meta.title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(meta.cover)}" />
  <meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(meta.artist ? `${meta.title} — ${meta.artist}` : meta.title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(meta.cover)}" />
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#050608;color:#fff;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;text-align:center;padding:24px;overflow:hidden}
    .bg{position:fixed;inset:0;background:radial-gradient(circle at 50% 25%,rgba(255,255,255,.14),transparent 58%),url('/brand/vinyl-bg-blur.webp') center/cover no-repeat;filter:brightness(.55) saturate(1.1);transform:scale(1.06);z-index:0}
    .card{position:relative;z-index:1;width:100%;max-width:348px;padding:22px;border-radius:28px;background:linear-gradient(135deg,rgba(255,255,255,.18),rgba(14,16,22,.56) 45%,rgba(8,10,14,.72));border:1px solid rgba(255,255,255,.32);box-shadow:0 24px 64px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.4);backdrop-filter:blur(22px)}
    .art{width:236px;height:236px;margin:0 auto;border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.26);background:#0c0e14;box-shadow:0 14px 34px rgba(0,0,0,.48)}
    .art img{width:100%;height:100%;object-fit:cover;display:block${isYtLetterbox ? ';transform:scale(1.35)' : ''}}
    h1{font-size:18px;font-weight:700;margin:16px 0 4px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .artist{font-size:13px;color:rgba(255,255,255,.72);margin:0}
    #status{font-size:11.5px;color:rgba(255,255,255,.7);margin:14px 0 14px}
    .actions{display:flex;flex-direction:column;gap:9px}
    .btn{display:inline-flex;align-items:center;justify-content:center;height:42px;padding:0 20px;border-radius:999px;font-weight:700;font-size:13px;text-decoration:none;transition:transform .12s ease,opacity .12s ease}
    .btn:active{transform:scale(.97)}
    .btn-primary{background:#fff;color:#08090c;box-shadow:0 8px 20px rgba(0,0,0,.35)}
    .btn-glass{background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.28)}
    .btn-link{color:rgba(255,255,255,.7);font-size:12px;font-weight:600;text-decoration:underline;margin-top:4px}
    .brand{display:inline-flex;align-items:center;gap:7px;margin-top:16px;padding-top:12px;border-top:1px solid rgba(255,255,255,.14);width:100%;justify-content:center;font-size:11.5px;font-weight:600;color:rgba(255,255,255,.8)}
    .brand img{width:20px;height:20px;border-radius:6px;border:1px solid rgba(255,255,255,.3)}
  </style>
</head>
<body>
  <div class="bg" aria-hidden="true"></div>
  <main class="card">
    <div class="art"><img src="${escapeHtml(meta.cover)}" alt="${escapeHtml(meta.title)}" /></div>
    <h1>${escapeHtml(meta.title)}</h1>
    <p class="artist">${escapeHtml(meta.artist || 'Blackmamer Music')}</p>
    <p id="status">${shouldOpenApp ? 'Membuka aplikasi Blackmamer Music…' : 'Mengalihkan…'}</p>
    <div class="actions">
      <a id="open-app" class="btn btn-primary" href="${escapeHtml(safeAppUrl)}">Buka di Aplikasi</a>
      <a class="btn btn-glass" href="${escapeHtml(safeDownloadUrl)}">Download Aplikasi</a>
      <a class="btn-link" href="${escapeHtml(safeWebPath)}">atau dengarkan di Web Player</a>
    </div>
    <div class="brand">
      <img src="/brand/blackmamer-mark.webp" alt="" />
      <span>Blackmamer Music</span>
    </div>
  </main>
  <script>${launchScript}</script>
</body>
</html>`;
}

export async function proxyCoverImage(rawUrl, res, request = fetch) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (!isAllowedCoverUrl(rawUrl)) {
    res.status(400).json({ error: 'Cover host not allowed' });
    return;
  }

  try {
    const upstream = await request(rawUrl.trim(), {
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'image/webp,image/png,image/jpeg,image/*,*/*;q=0.8' },
    });
    if (!upstream.ok) {
      res.status(404).end();
      return;
    }
    const contentType = upstream.headers.get('content-type') || '';
    if (!/^image\/(jpeg|jpg|png|webp|gif|avif)\b/i.test(contentType)) {
      res.status(415).end();
      return;
    }
    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES) {
      res.status(413).end();
      return;
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) {
      res.status(413).end();
      return;
    }
    res.setHeader('Content-Type', contentType.split(';')[0]);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    res.status(200).send(buf);
  } catch {
    res.status(502).end();
  }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).end();
    return;
  }

  const img = req.query?.img;
  if (typeof img === 'string' && img.trim()) {
    await proxyCoverImage(img, res);
    return;
  }

  const meta = await resolveShareTarget(req.query || {});
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(buildOgHtml(meta));
}
