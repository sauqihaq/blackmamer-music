export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export type PlatformKind = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'web';

export function getPlatformKind(): PlatformKind {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (!isTauri()) return 'web';
  if (ua.includes('android')) return 'android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'ios';
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  return 'linux';
}

export async function windowMinimize(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().minimize();
  } catch {
    // ignore outside desktop
  }
}

export async function windowToggleMaximize(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().toggleMaximize();
  } catch {
    // ignore
  }
}

export async function windowClose(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().close();
  } catch {
    // ignore
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauri()) {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
      return;
    } catch {
      // fall through
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export type TrayCommand = 'toggle' | 'next' | 'prev';

export async function listenDesktopEvents(
  onCommand: (cmd: TrayCommand) => void
): Promise<() => void> {
  if (!isTauri()) return () => {};
  const kind = getPlatformKind();
  if (kind === 'android' || kind === 'ios') return () => {};

  const unlisteners: Array<() => void> = [];
  try {
    const { listen } = await import('@tauri-apps/api/event');
    unlisteners.push(await listen('tray-toggle', () => onCommand('toggle')));
    unlisteners.push(await listen('tray-next', () => onCommand('next')));
    unlisteners.push(await listen('tray-prev', () => onCommand('prev')));
  } catch {
    // ignore
  }

  try {
    const { register, unregisterAll } = await import('@tauri-apps/plugin-global-shortcut');
    await register('MediaPlayPause', (e) => {
      if (e.state === 'Pressed') onCommand('toggle');
    });
    await register('MediaTrackNext', (e) => {
      if (e.state === 'Pressed') onCommand('next');
    });
    await register('MediaTrackPrevious', (e) => {
      if (e.state === 'Pressed') onCommand('prev');
    });
    unlisteners.push(() => {
      void unregisterAll();
    });
  } catch {
    // Shortcut already bound by another media app
  }

  return () => {
    unlisteners.forEach((fn) => fn());
  };
}

export interface NativeScannedFile {
  path: string;
  name: string;
}

/**
 * Invokes the Tauri Rust `scan_music_folder` command (Audion-style local folder
 * indexing) and maps each file path to a safe asset:// URL via convertFileSrc.
 */
export async function scanNativeMusicFolder(
  customDir?: string
): Promise<Array<{ url: string; name: string; path: string }>> {
  if (!isTauri()) return [];
  try {
    const { convertFileSrc, invoke } = await import('@tauri-apps/api/core');
    const files = await invoke<NativeScannedFile[]>('scan_music_folder', {
      folder: customDir || null,
    });
    return files.map((f) => ({
      path: f.path,
      name: f.name,
      url: convertFileSrc(f.path),
    }));
  } catch {
    return [];
  }
}

/**
 * Listens for native Tauri v2 deep links (blackmamer://open?...) across
 * Windows (.exe), macOS, Linux, Android (.apk), and iOS (.ipa), including the
 * initial URL when the app was cold-started from a shared link.
 */
export async function listenDeepLinks(
  onUrl: (url: string) => void
): Promise<() => void> {
  if (!isTauri()) return () => {};
  let disposed = false;
  let unlisten: (() => void) | null = null;
  let lastHandled = '';
  let lastHandledAt = 0;

  const dispatch = (urls: string[] | null | undefined) => {
    if (disposed || !Array.isArray(urls)) return;
    for (const raw of urls) {
      if (typeof raw !== 'string') continue;
      const clean = raw.trim();
      if (!clean) continue;
      const now = Date.now();
      if (clean === lastHandled && now - lastHandledAt < 1500) continue;
      lastHandled = clean;
      lastHandledAt = now;
      onUrl(clean);
      break;
    }
  };

  try {
    const { getCurrent, onOpenUrl } = await import('@tauri-apps/plugin-deep-link');
    const initial = await getCurrent();
    dispatch(initial);
    unlisten = await onOpenUrl((urls) => dispatch(urls));
  } catch {
    // Ignore outside Tauri or if plugin unavailable
  }

  return () => {
    disposed = true;
    unlisten?.();
  };
}
