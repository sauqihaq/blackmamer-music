import { APP_VERSION } from '../data/defaultCatalog';
import type { RemoteVersionManifest, UpdateStatus } from '../types/music';
import { compareSemver } from '../utils/format';
import { getPlatformKind, isTauri, openExternalUrl } from './platform';

type UpdateListener = (status: UpdateStatus) => void;

const listeners = new Set<UpdateListener>();
let currentStatus: UpdateStatus = { state: 'idle' };
let pendingTauriUpdate: {
  version: string;
  body?: string;
  downloadAndInstall: (cb?: (ev: { event: string; data?: { contentLength?: number; chunkLength?: number } }) => void) => Promise<void>;
} | null = null;
let waitingSwRegistration: ServiceWorkerRegistration | null = null;

function setStatus(next: UpdateStatus): void {
  currentStatus = next;
  listeners.forEach((fn) => fn(next));
}

export function getUpdateStatus(): UpdateStatus {
  return currentStatus;
}

export function subscribeUpdateStatus(fn: UpdateListener): () => void {
  listeners.add(fn);
  fn(currentStatus);
  return () => listeners.delete(fn);
}

/**
 * Called from main.tsx to attach the auto-updating PWA Service Worker.
 */
export function registerPwaAutoUpdater(): void {
  if (isTauri() || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        waitingSwRegistration = reg;
        if (reg.waiting) {
          setStatus({
            state: 'ready',
            version: 'latest',
            kind: 'pwa',
          });
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              setStatus({
                state: 'ready',
                version: 'latest',
                kind: 'pwa',
              });
            }
          });
        });
      })
      .catch(() => {
        // Ignore in dev or insecure context
      });
  });
}

const DEFAULT_NATIVE_MANIFEST = 'https://blackmamer-music.vercel.app/downloads/version.json';
const RESUME_CHECK_INTERVAL_MS = 30 * 60 * 1000;
let lastCheckedAt = 0;

function getManifestUrl(): string {
  const envUrl = import.meta.env.VITE_UPDATE_MANIFEST_URL as string | undefined;
  if (envUrl && !envUrl.includes('YOUR_GITHUB_USER')) return envUrl;
  return isTauri() ? DEFAULT_NATIVE_MANIFEST : '/version.json';
}

function appendQueryParam(url: string, key: string, value: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    if (!parsed.searchParams.has(key)) parsed.searchParams.set(key, value);
    return /^https?:\/\//i.test(url) ? parsed.toString() : `${parsed.pathname}${parsed.search}`;
  } catch {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
  }
}

export function checkForUpdatesIfStale(): void {
  if (Date.now() - lastCheckedAt < RESUME_CHECK_INTERVAL_MS) return;
  void checkForUpdates(true);
}

export async function checkForUpdates(silent = false): Promise<UpdateStatus> {
  lastCheckedAt = Date.now();
  if (!silent) setStatus({ state: 'checking' });

  const kind = getPlatformKind();

  // 1. Desktop Tauri v2 (Windows .exe / macOS / Linux) — signed in-place auto-updater
  if (isTauri() && (kind === 'windows' || kind === 'macos' || kind === 'linux')) {
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check();
      if (update) {
        pendingTauriUpdate = update;
        const status: UpdateStatus = {
          state: 'available',
          version: update.version,
          notes: update.body ?? undefined,
          kind: 'tauri',
        };
        setStatus(status);
        return status;
      }
      const ok: UpdateStatus = { state: 'up-to-date', version: APP_VERSION };
      if (!silent) setStatus(ok);
      else setStatus({ state: 'idle' });
      return ok;
    } catch (err) {
      if (silent) {
        setStatus({ state: 'idle' });
        return { state: 'idle' };
      }
      const msg = err instanceof Error ? err.message : 'Updater endpoint not configured yet.';
      const fail: UpdateStatus = { state: 'error', message: msg };
      setStatus(fail);
      return fail;
    }
  }

  // 2. Web / PWA — ask Service Worker to check + compare version.json
  if (kind === 'web' && waitingSwRegistration) {
    try {
      await waitingSwRegistration.update();
    } catch {
      // ignore
    }
  }

  // 3. Remote version.json check (Web/PWA, Android .apk, iOS .ipa)
  const manifestUrl = getManifestUrl();
  if (!manifestUrl) {
    const res: UpdateStatus = silent
      ? { state: 'idle' }
      : { state: 'error', message: 'Set VITE_UPDATE_MANIFEST_URL in .env to enable mobile update checks.' };
    setStatus(res);
    return res;
  }

  try {
    const freshUrl = appendQueryParam(manifestUrl, 't', String(Math.floor(Date.now() / 60000)));
    const res = await fetch(freshUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as RemoteVersionManifest;
    if (data.version && compareSemver(data.version, APP_VERSION) > 0) {
      const rawUrl =
        kind === 'android'
          ? data.downloads?.android
          : kind === 'ios'
          ? data.downloads?.ios
          : data.downloads?.windows;
      const downloadUrl = rawUrl && kind === 'android' ? appendQueryParam(rawUrl, 'v', data.version) : rawUrl;

      const status: UpdateStatus = {
        state: 'available',
        version: data.version,
        notes: data.notes,
        kind: kind === 'web' ? 'pwa' : 'download',
        downloadUrl,
      };
      setStatus(status);
      return status;
    }
    const ok: UpdateStatus = { state: 'up-to-date', version: APP_VERSION };
    setStatus(silent ? { state: 'idle' } : ok);
    return ok;
  } catch (err) {
    if (silent) {
      setStatus({ state: 'idle' });
      return { state: 'idle' };
    }
    const fail: UpdateStatus = {
      state: 'error',
      message: err instanceof Error ? err.message : 'Failed to check updates.',
    };
    setStatus(fail);
    return fail;
  }
}

export async function applyUpdate(): Promise<void> {
  if (currentStatus.state === 'available' && currentStatus.kind === 'tauri' && pendingTauriUpdate) {
    const ver = pendingTauriUpdate.version;
    let total = 0;
    let downloaded = 0;
    setStatus({ state: 'downloading', version: ver, progress: 0 });
    try {
      await pendingTauriUpdate.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          total = event.data?.contentLength || 0;
        } else if (event.event === 'Progress') {
          downloaded += event.data?.chunkLength || 0;
          const pct = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 50;
          setStatus({ state: 'downloading', version: ver, progress: pct });
        } else if (event.event === 'Finished') {
          setStatus({ state: 'ready', version: ver, kind: 'tauri' });
        }
      });
      setStatus({ state: 'ready', version: ver, kind: 'tauri' });
    } catch (err) {
      setStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Update install failed.',
      });
    }
    return;
  }

  if (currentStatus.state === 'ready' && currentStatus.kind === 'tauri') {
    try {
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch {
      // ignore
    }
    return;
  }

  if (currentStatus.state === 'available' && currentStatus.kind === 'download' && currentStatus.downloadUrl) {
    await openExternalUrl(currentStatus.downloadUrl);
    return;
  }

  // Web/PWA refresh
  if (waitingSwRegistration?.waiting) {
    waitingSwRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
  window.location.reload();
}

export function dismissUpdate(): void {
  setStatus({ state: 'idle' });
}
