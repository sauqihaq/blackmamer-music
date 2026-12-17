import type { Track } from '../types/music';
import { isTauri } from './platform';

export const PUBLIC_APP_ORIGIN = 'https://blackmamer-music.vercel.app';
const API_ORIGIN = isTauri() ? PUBLIC_APP_ORIGIN : '';

export type ShareThemeId = 'glow' | 'frost' | 'blur' | 'vinyl' | 'noir';
export type ShareFormat = 'story' | 'square';
export type RgbTuple = [number, number, number];

export interface ShareThemeOption {
  id: ShareThemeId;
  label: string;
}

export const SHARE_THEMES: ShareThemeOption[] = [
  { id: 'glow', label: 'Glow' },
  { id: 'frost', label: 'Silver' },
  { id: 'blur', label: 'Blur' },
  { id: 'vinyl', label: 'Vinyl' },
  { id: 'noir', label: 'Noir' },
];

export interface IncomingSharePayload {
  kind: 'youtube' | 'soundcloud' | 'audius' | 'search';
  y?: string;
  sc?: string;
  au?: string;
  title?: string;
  artist?: string;
  cover?: string;
  id?: string;
}

const SHARE_COVER_HOSTS = [
  /^(?:i\d?|img)\.ytimg\.com$/i,
  /^img\.youtube\.com$/i,
  /^i\d+\.sndcdn\.com$/i,
  /^is\d+-ssl\.mzstatic\.com$/i,
  /^(?:e-)?cdns?-images\.dzcdn\.net$/i,
  /^lh\d+\.googleusercontent\.com$/i,
  /^yt\d+\.ggpht\.com$/i,
  /^blackmamer-music\.vercel\.app$/i,
];

function isPublicCoverUrl(raw: string | undefined): boolean {
  if (!raw || raw.length > 1200) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    return SHARE_COVER_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

export function isYouTubeLetterboxThumb(url: string | undefined): boolean {
  if (!url) return false;
  return /ytimg\.com\/vi\/[^/]+\/(?:hqdefault|sddefault)\.jpg/i.test(url);
}

/**
 * Builds a clean, short share URL with Open Graph preview via /s (api/share.js).
 * Returns null for local files or private Subsonic/private SoundCloud links.
 */
export function buildShareUrl(track: Track): string | null {
  if (track.source === 'local' || track.source === 'subsonic') {
    return null;
  }

  if (track.source === 'youtube' && track.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(track.youtubeId)) {
    return `${PUBLIC_APP_ORIGIN}/s?y=${encodeURIComponent(track.youtubeId)}`;
  }

  if (track.source === 'soundcloud' && track.soundcloudUrl) {
    try {
      const u = new URL(track.soundcloudUrl);
      if (u.username || u.password || u.port) return null;
      if ([...u.searchParams.keys()].some((k) => /secret|token/i.test(k))) return null;
      const host = u.hostname.toLowerCase();
      if (host === 'soundcloud.com' || host === 'www.soundcloud.com' || host === 'm.soundcloud.com') {
        const clean = u.pathname.replace(/^\/+|\/+$/g, '');
        if (/^[a-zA-Z0-9_-]{1,100}\/[a-zA-Z0-9_-]{1,255}$/.test(clean) && !/\/sets$/i.test(clean)) {
          return `${PUBLIC_APP_ORIGIN}/s?sc=${clean.toLowerCase()}`;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  if (track.source === 'audius' && track.id.startsWith('aud-')) {
    const rawId = track.id.slice(4);
    if (/^[a-zA-Z0-9]{1,32}$/.test(rawId)) {
      return `${PUBLIC_APP_ORIGIN}/s?au=${encodeURIComponent(rawId)}`;
    }
  }

  const params = new URLSearchParams({
    t: track.title.slice(0, 140),
    a: track.artist.slice(0, 100),
  });
  if (isPublicCoverUrl(track.cover)) {
    params.set('c', track.cover);
  }
  if (/^[a-zA-Z0-9_:-]{1,64}$/.test(track.id)) {
    params.set('id', track.id);
  }
  return `${PUBLIC_APP_ORIGIN}/s?${params.toString()}`;
}

export function buildShareCaption(track: Track, shareUrl: string | null): string {
  const base = `Lagi dengerin "${track.title}" — ${track.artist} di Blackmamer Music`;
  return shareUrl ? `${base}\n${shareUrl}` : base;
}

function parseShareParams(params: URLSearchParams): IncomingSharePayload | null {
  const y = (params.get('y') || '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(y)) {
    return {
      kind: 'youtube',
      y,
      title: (params.get('t') || '').trim() || undefined,
      artist: (params.get('a') || '').trim() || undefined,
    };
  }

  const sc = (params.get('sc') || '').trim().replace(/^\/+|\/+$/g, '').toLowerCase();
  if (/^[a-z0-9_-]{1,100}\/[a-z0-9_-]{1,255}$/.test(sc) && !/\/sets$/.test(sc)) {
    return { kind: 'soundcloud', sc };
  }

  const au = (params.get('au') || '').trim();
  if (/^[a-zA-Z0-9]{1,32}$/.test(au)) {
    return { kind: 'audius', au };
  }

  const title = (params.get('t') || '').trim().slice(0, 160);
  if (title) {
    const cover = (params.get('c') || '').trim();
    return {
      kind: 'search',
      title,
      artist: (params.get('a') || '').trim().slice(0, 120) || undefined,
      cover: isPublicCoverUrl(cover) ? cover : undefined,
      id: (params.get('id') || '').trim().slice(0, 64) || undefined,
    };
  }

  return null;
}

export function parseIncomingShare(search: string): IncomingSharePayload | null {
  if (!search || !search.includes('share=1')) return null;
  const params = new URLSearchParams(search);
  if (params.get('share') !== '1') return null;
  return parseShareParams(params);
}

/**
 * Parses a native Tauri deep link (blackmamer://open?...) or HTTPS share URL
 * (https://blackmamer-music.vercel.app/s?...) into a validated share payload.
 */
export function parseIncomingShareUrl(rawUrl: string): IncomingSharePayload | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol === 'blackmamer:') {
      return parseShareParams(u.searchParams);
    }
    if (u.protocol === 'https:' && u.hostname === 'blackmamer-music.vercel.app') {
      if (u.pathname === '/s') return parseShareParams(u.searchParams);
      if (u.searchParams.get('share') === '1') return parseShareParams(u.searchParams);
    }
  } catch {
    return null;
  }
  return null;
}

function loadImgOnce(src: string, crossOrigin?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if (crossOrigin) img.crossOrigin = crossOrigin;
    const timer = window.setTimeout(() => resolve(null), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

/**
 * Loads an image safely for untainted HTML5 Canvas drawing.
 * Falls back to our allowlisted /api/share?img= CORS proxy when needed.
 */
export async function loadCanvasImage(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  if (src.startsWith('/') || src.startsWith('blob:') || src.startsWith('data:')) {
    return loadImgOnce(src);
  }
  const direct = await loadImgOnce(src, 'anonymous');
  if (direct) return direct;
  if (isPublicCoverUrl(src)) {
    return loadImgOnce(`${API_ORIGIN}/api/share?img=${encodeURIComponent(src)}`, 'anonymous');
  }
  return null;
}

/**
 * Extracts a clean, refined dominant accent color from the album art
 * (avoiding muddy blacks or washed-out whites) for the Auto Glow theme.
 */
export function extractAccentColor(img: HTMLImageElement | null, sourceUrl?: string): RgbTuple {
  const fallback: RgbTuple = [168, 182, 202];
  if (!img) return fallback;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;
    drawCroppedCover(ctx, img, 0, 0, 24, 24, sourceUrl);
    const { data } = ctx.getImageData(0, 0, 24, 24);

    let bestScore = -1;
    let best: RgbTuple = fallback;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const sat = max === 0 ? 0 : (max - min) / max;

      if (lum > 0.12 && lum < 0.88) {
        sumR += r;
        sumG += g;
        sumB += b;
        count += 1;
      }

      const lumWeight = 1 - Math.abs(lum - 0.54) * 1.45;
      const score = sat * 1.35 + Math.max(0, lumWeight) * 0.65;
      if (sat > 0.22 && lum > 0.18 && lum < 0.85 && score > bestScore) {
        bestScore = score;
        best = [r, g, b];
      }
    }

    if (bestScore < 0 && count > 0) {
      best = [Math.round(sumR / count), Math.round(sumG / count), Math.round(sumB / count)];
    }

    // Lift very dark accents gently so the top glass glow stays luminous and elegant
    const l = (0.299 * best[0] + 0.587 * best[1] + 0.114 * best[2]) / 255;
    if (l < 0.34) {
      const boost = 0.34 / Math.max(0.08, l);
      return [
        Math.min(220, Math.round(best[0] * boost + 24)),
        Math.min(220, Math.round(best[1] * boost + 24)),
        Math.min(220, Math.round(best[2] * boost + 24)),
      ];
    }
    return best;
  } catch {
    return fallback;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCroppedCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  sourceUrl?: string
): void {
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  // Trim baked-in 4:3 black bars on YouTube hqdefault/sddefault thumbnails
  if (isYouTubeLetterboxThumb(sourceUrl) && Math.abs(sw / sh - 4 / 3) < 0.08) {
    const bar = Math.round(sh * 0.125);
    sy += bar;
    sh -= bar * 2;
  }

  const srcRatio = sw / sh;
  const dstRatio = dw / dh;
  if (srcRatio > dstRatio) {
    const nextW = sh * dstRatio;
    sx += (sw - nextW) / 2;
    sw = nextW;
  } else {
    const nextH = sw / dstRatio;
    sy += (sh - nextH) / 2;
    sh = nextH;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Untitled Track'];
  const lines: string[] = [];
  let current = '';

  const clipWord = (w: string) => {
    let out = w;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  };

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(ctx.measureText(rest).width <= maxWidth ? rest : clipWord(rest));
        return lines;
      }
      current = ctx.measureText(word).width <= maxWidth ? word : clipWord(word);
    } else {
      lines.push(clipWord(word));
      if (lines.length === maxLines) return lines;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: ShareThemeId,
  accent: RgbTuple,
  coverImg: HTMLImageElement | null,
  vinylImg: HTMLImageElement | null,
  coverUrl?: string
): void {
  const [r, g, b] = accent;

  if (theme === 'glow') {
    const grad = ctx.createLinearGradient(0, 0, w * 0.25, h);
    grad.addColorStop(0, `rgb(${Math.min(245, Math.round(r * 0.92 + 16))}, ${Math.min(245, Math.round(g * 0.92 + 16))}, ${Math.min(245, Math.round(b * 0.92 + 16))})`);
    grad.addColorStop(0.42, `rgb(${Math.round(r * 0.44)}, ${Math.round(g * 0.44)}, ${Math.round(b * 0.44)})`);
    grad.addColorStop(0.84, `rgb(${Math.round(r * 0.1)}, ${Math.round(g * 0.1)}, ${Math.round(b * 0.12)})`);
    grad.addColorStop(1, '#06070a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const orb = ctx.createRadialGradient(w * 0.5, h * 0.24, 40, w * 0.5, h * 0.28, w * 0.92);
    orb.addColorStop(0, `rgba(${Math.min(255, r + 60)}, ${Math.min(255, g + 60)}, ${Math.min(255, b + 60)}, 0.45)`);
    orb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, w, h);
  } else if (theme === 'frost') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#2a2f3a');
    grad.addColorStop(0.32, '#14171e');
    grad.addColorStop(0.7, '#090b10');
    grad.addColorStop(1, '#1c212b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const sheen1 = ctx.createRadialGradient(w * 0.18, h * 0.16, 20, w * 0.2, h * 0.18, w * 0.85);
    sheen1.addColorStop(0, 'rgba(232, 238, 248, 0.36)');
    sheen1.addColorStop(0.5, 'rgba(180, 192, 212, 0.10)');
    sheen1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sheen1;
    ctx.fillRect(0, 0, w, h);

    const sheen2 = ctx.createRadialGradient(w * 0.85, h * 0.82, 10, w * 0.85, h * 0.82, w * 0.72);
    sheen2.addColorStop(0, 'rgba(210, 220, 235, 0.22)');
    sheen2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sheen2;
    ctx.fillRect(0, 0, w, h);
  } else if (theme === 'blur' && coverImg) {
    ctx.fillStyle = '#07080c';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.filter = 'blur(82px) saturate(155%) brightness(0.82)';
    drawCroppedCover(ctx, coverImg, -140, -140, w + 280, h + 280, coverUrl);
    ctx.restore();
    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, 'rgba(8, 10, 14, 0.18)');
    veil.addColorStop(0.55, 'rgba(8, 10, 14, 0.32)');
    veil.addColorStop(1, 'rgba(5, 6, 9, 0.72)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
  } else if (theme === 'vinyl' && vinylImg) {
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.filter = 'blur(18px) saturate(120%) brightness(0.84)';
    drawCroppedCover(ctx, vinylImg, -60, -60, w + 120, h + 120);
    ctx.restore();
    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, 'rgba(5, 6, 9, 0.38)');
    veil.addColorStop(0.5, 'rgba(5, 6, 9, 0.28)');
    veil.addColorStop(1, 'rgba(5, 6, 9, 0.68)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Noir minimal obsidian
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#14171f');
    grad.addColorStop(0.45, '#090a0e');
    grad.addColorStop(1, '#040507');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const halo = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.42, w * 0.75);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
  }
}

export interface RenderShareCardOptions {
  theme: ShareThemeId;
  format: ShareFormat;
  accent: RgbTuple;
  showLink: boolean;
  coverImg: HTMLImageElement | null;
}

const FONT_STACK = "'Inter', 'Segoe UI Variable', 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif";

/**
 * Renders a crisp 1080x1920 (Story) or 1080x1080 (Square) liquid-glass PNG card
 * ready to post to Instagram Stories, WhatsApp Status, X, or Discord.
 */
export async function renderShareCardBlob(
  track: Track,
  opts: RenderShareCardOptions
): Promise<Blob> {
  const isStory = opts.format === 'story';
  const W = 1080;
  const H = isStory ? 1920 : 1080;

  const [markImg, vinylImg] = await Promise.all([
    loadCanvasImage('/brand/blackmamer-mark.webp'),
    opts.theme === 'vinyl' ? loadCanvasImage('/brand/vinyl-bg-blur.webp') : Promise.resolve(null),
  ]);

  // 1. Render background onto an offscreen canvas so we can blur it directly inside the glass card
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = W;
  bgCanvas.height = H;
  const bgCtx = bgCanvas.getContext('2d')!;
  drawBackdrop(bgCtx, W, H, opts.theme, opts.accent, opts.coverImg, vinylImg, track.cover);

  // 2. Compose final high-res canvas
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bgCanvas, 0, 0);

  // Layout metrics
  const cardW = isStory ? 790 : 668;
  const pad = isStory ? 48 : 36;
  const artSize = cardW - pad * 2;
  const cardR = isStory ? 54 : 44;
  const artR = isStory ? 34 : 26;

  const titleSize = isStory ? 44 : 36;
  const titleLineH = isStory ? 56 : 45;
  const artistSize = isStory ? 30 : 25;
  ctx.font = `700 ${titleSize}px ${FONT_STACK}`;
  const titleLines = wrapLines(ctx, track.title, artSize, 2);

  const gapArtToTitle = isStory ? 44 : 32;
  const gapTitleToArtist = isStory ? 12 : 8;
  const gapArtistToRule = isStory ? 38 : 28;
  const footerH = isStory ? 54 : 44;
  const gapRuleToFooter = isStory ? 28 : 20;

  const cardH =
    pad +
    artSize +
    gapArtToTitle +
    titleLines.length * titleLineH +
    gapTitleToArtist +
    artistSize +
    gapArtistToRule +
    1 +
    gapRuleToFooter +
    footerH +
    pad;

  const cardX = Math.round((W - cardW) / 2);
  const cardY = Math.round((H - cardH) / 2) - (isStory && opts.showLink ? 36 : 0);

  // 3. Soft floating shadow behind the glass card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.54)';
  ctx.shadowBlur = 92;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 38;
  ctx.fillStyle = 'rgba(8, 10, 14, 0.48)';
  ctx.fill();
  ctx.restore();

  // 4. Frosted optical glass card fill (clipped blurred backdrop + diagonal specular sheen)
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.clip();

  ctx.save();
  ctx.filter = 'blur(44px) saturate(145%) brightness(1.06)';
  ctx.drawImage(bgCanvas, 0, 0);
  ctx.restore();

  const tint = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  tint.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  tint.addColorStop(0.28, 'rgba(24, 28, 36, 0.34)');
  tint.addColorStop(0.72, 'rgba(10, 12, 16, 0.48)');
  tint.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
  ctx.fillStyle = tint;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Subtle top specular highlight band
  const topGloss = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH * 0.36);
  topGloss.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  topGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGloss;
  ctx.fillRect(cardX, cardY, cardW, cardH * 0.36);
  ctx.restore();

  // 5. Dual refractive 1px-style specular rim border
  ctx.save();
  drawRoundedRect(ctx, cardX + 1, cardY + 1, cardW - 2, cardH - 2, cardR - 1);
  const rim = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  rim.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  rim.addColorStop(0.35, 'rgba(255, 255, 255, 0.22)');
  rim.addColorStop(0.7, 'rgba(255, 255, 255, 0.14)');
  rim.addColorStop(1, 'rgba(255, 255, 255, 0.44)');
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  // 6. Square album cover art with drop shadow & subtle rim
  const artX = cardX + pad;
  const artY = cardY + pad;

  ctx.save();
  drawRoundedRect(ctx, artX, artY, artSize, artSize, artR);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = '#0d1016';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, artX, artY, artSize, artSize, artR);
  ctx.clip();
  if (opts.coverImg) {
    drawCroppedCover(ctx, opts.coverImg, artX, artY, artSize, artSize, track.cover);
  } else {
    const ph = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
    ph.addColorStop(0, '#272c36');
    ph.addColorStop(1, '#0c0e13');
    ctx.fillStyle = ph;
    ctx.fillRect(artX, artY, artSize, artSize);
    if (markImg) {
      const ms = artSize * 0.42;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(markImg, artX + (artSize - ms) / 2, artY + (artSize - ms) / 2, ms, ms);
    }
  }
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, artX + 0.75, artY + 0.75, artSize - 1.5, artSize - 1.5, artR - 0.75);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // 7. Track Title & Artist
  let cursorY = artY + artSize + gapArtToTitle;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${titleSize}px ${FONT_STACK}`;
  for (const line of titleLines) {
    ctx.fillText(line, artX, cursorY);
    cursorY += titleLineH;
  }

  cursorY += gapTitleToArtist;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = `500 ${artistSize}px ${FONT_STACK}`;
  const artistLine = wrapLines(ctx, track.artist || 'Blackmamer Music', artSize, 1)[0];
  ctx.fillText(artistLine, artX, cursorY);

  // 8. Hairline divider
  cursorY += artistSize + gapArtistToRule;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(artX, cursorY, artSize, 1.2);

  // 9. Brand footer row
  const footY = cursorY + gapRuleToFooter;
  const badgeSize = footerH;
  if (markImg) {
    ctx.save();
    drawRoundedRect(ctx, artX, footY, badgeSize, badgeSize, Math.round(badgeSize * 0.28));
    ctx.clip();
    ctx.fillStyle = '#06070a';
    ctx.fillRect(artX, footY, badgeSize, badgeSize);
    drawCroppedCover(ctx, markImg, artX, footY, badgeSize, badgeSize);
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, artX + 0.5, footY + 0.5, badgeSize - 1, badgeSize - 1, Math.round(badgeSize * 0.28));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  ctx.textBaseline = 'middle';
  const brandX = artX + (markImg ? badgeSize + 18 : 0);
  const footMidY = footY + badgeSize / 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = `600 ${isStory ? 26 : 22}px ${FONT_STACK}`;
  ctx.fillText('Blackmamer Music', brandX, footMidY + 1);

  // Minimal equalizer glyph + NOW PLAYING on right
  const rightLabel = 'NOW PLAYING';
  ctx.font = `600 ${isStory ? 18 : 15}px ${FONT_STACK}`;
  const labelW = ctx.measureText(rightLabel).width;
  const labelX = artX + artSize - labelW;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillText(rightLabel, labelX, footMidY + 1);

  const barHeights = isStory ? [14, 24, 18] : [11, 19, 14];
  const barW = isStory ? 4 : 3.2;
  const barGap = isStory ? 5 : 4;
  const barsStartX = labelX - 18 - (barHeights.length * barW + (barHeights.length - 1) * barGap);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
  barHeights.forEach((bh, i) => {
    const bx = barsStartX + i * (barW + barGap);
    drawRoundedRect(ctx, bx, footMidY - bh / 2, barW, bh, barW / 2);
    ctx.fill();
  });

  // 10. Optional frosted domain pill under the Story card
  if (isStory && opts.showLink) {
    const pillText = 'blackmamer-music.vercel.app';
    ctx.font = `500 24px ${FONT_STACK}`;
    const tw = ctx.measureText(pillText).width;
    const pillW = tw + 64;
    const pillH = 60;
    const pillX = Math.round((W - pillW) / 2);
    const pillY = cardY + cardH + 56;

    ctx.save();
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, W / 2, pillY + pillH / 2 + 1);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal membuat gambar PNG.'));
      },
      'image/png',
      0.95
    );
  });
}

export function slugifyFilename(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `blackmamer-${clean || 'track'}.png`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
