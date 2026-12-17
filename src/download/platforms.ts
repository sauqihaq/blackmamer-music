export const portable = import.meta.env.MODE === 'portable';
export const PWA_URL = 'https://blackmamer-music.vercel.app/';
export const webPlayer = portable ? PWA_URL : '/';
export const REPO_SLUG = 'sauqihaq/blackmamer-music';
export const RELEASES_URL = `https://github.com/${REPO_SLUG}/releases`;
const RELEASE_API_URL = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const RELEASE_DOWNLOAD_PREFIX = `https://github.com/${REPO_SLUG}/releases/download/`;

export interface PlatformInfo {
  name: string;
  tabLabel: string;
  format: string;
  badge: string;
  size: string;
  requirements: string;
  file: string;
  url?: string;
  isPwa?: boolean;
  highlight?: string;
  note: string;
  steps: readonly string[];
}

export type Platform = 'android' | 'windows' | 'pwa' | 'ios';
export type BinaryPlatform = 'android' | 'windows' | 'ios';

// Public binary downloads stay opt-in via VITE_DOWNLOAD_* or published GitHub Releases.
// A portable preview uses sibling files and never queries GitHub.
export const platforms: Record<Platform, PlatformInfo> = {
  android: {
    name: 'Android',
    tabLabel: 'Android',
    format: 'APK',
    badge: '.apk',
    size: '13,0 MB',
    requirements: 'Android 7.0+ · ARM64',
    file: 'Blackmamer-Music-Android-arm64.apk',
    url: import.meta.env.VITE_DOWNLOAD_APK,
    note: 'APK ini memakai kunci uji. Android bisa menolak pembaruan jika versi lama memakai tanda tangan berbeda.',
    steps: [
      'Pastikan HP kamu memakai Android 7.0 atau lebih baru dengan prosesor ARM64.',
      'Unduh lalu buka file APK dari folder Download. Jika diminta browser, izinkan pemasangan dari sumber ini (Install unknown apps).',
      'Ketuk Instal, lalu buka Blackmamer Music. Jika gagal memperbarui karena tanda tangan berbeda, hapus versi lama dulu atau tunggu build dengan tanda tangan yang sama.',
    ],
  },
  windows: {
    name: 'Windows',
    tabLabel: 'Windows',
    format: 'EXE',
    badge: '.exe',
    size: '17,5 MB',
    requirements: 'Windows 10/11 · x64',
    file: 'Blackmamer-Music-Windows-x64.exe',
    url: import.meta.env.VITE_DOWNLOAD_EXE,
    note: 'File EXE ini belum memiliki sertifikat penerbit Windows. Pastikan kamu mengunduh hanya dari halaman resmi ini; jika Windows memblokirnya, kamu tetap bisa memakai Web Player / PWA.',
    steps: [
      'Pastikan Windows 10 atau 11 versi 64-bit. Microsoft Edge WebView2 Runtime umumnya sudah terpasang bawaan.',
      'Unduh file EXE lalu jalankan untuk memasang (versi installer) atau membuka aplikasi langsung (versi portabel).',
      'Untuk keluar sepenuhnya, klik kanan ikon Blackmamer Music di area notifikasi (tray) Windows lalu pilih Quit.',
    ],
  },
  pwa: {
    name: 'iPhone · PWA',
    tabLabel: 'iPhone PWA',
    format: 'PWA',
    badge: 'PWA',
    size: 'Gratis · Instan',
    requirements: 'iOS Safari · Semua Browser',
    file: '',
    isPwa: true,
    highlight: 'Rekomendasi',
    note: 'Cara paling praktis untuk iPhone & iPad (100% gratis, tanpa App Store, tanpa PC). Tidak pernah kedaluwarsa dan otomatis ikut versi terbaru. Di Chrome/Edge Android & PC: buka Web Player → menu titik tiga → Instal aplikasi.',
    steps: [
      'Buka Web Player Blackmamer Music memakai browser Safari di iPhone atau iPad (jika membuka dari Instagram/TikTok/WhatsApp, salin link lalu buka di Safari).',
      'Ketuk tombol Bagikan (Share) — ikon kotak dengan panah ke atas di bagian bawah layar Safari.',
      'Geser ke bawah lalu pilih "Tambahkan ke Layar Utama" (Add to Home Screen).',
      'Ketuk "Tambah" (Add) di pojok kanan atas. Ikon Blackmamer Music langsung muncul di layar utama dan terbuka layar penuh seperti aplikasi.',
    ],
  },
  ios: {
    name: 'iPhone · IPA',
    tabLabel: 'iPhone IPA',
    format: 'IPA',
    badge: '.ipa',
    size: '2,4 MB',
    requirements: 'iOS 14+ · ARM64',
    file: 'Blackmamer-Music-iOS-unsigned.ipa',
    url: import.meta.env.VITE_DOWNLOAD_IPA,
    note: 'IPA ini belum ditandatangani (unsigned), jadi tidak bisa dipasang langsung dari Safari. Gratis dipasang memakai Apple ID biasa (maks. 3 app aktif, perlu refresh tiap 7 hari). Mau yang simpel tanpa expired? Pilih iPhone · PWA.',
    steps: [
      'Unduh file Blackmamer-Music-iOS-unsigned.ipa di PC/Mac (atau langsung di iPhone jika sudah memakai SideStore).',
      'Siapkan alat sideload resmi: Sideloadly atau AltStore di Windows/Mac (hubungkan iPhone via kabel USB), atau SideStore jika ingin refresh lewat Wi-Fi tanpa PC setelah pemasangan awal.',
      'Masukkan file .ipa lalu login memakai Apple ID biasa (gratis) untuk menandatangani dan memasang Blackmamer Music ke iPhone.',
      'Setelah terpasang, buka Pengaturan (Settings) → Umum (General) → Manajemen VPN & Perangkat (VPN & Device Management) → pilih email Apple ID kamu → ketuk Percayai (Trust).',
      'Khusus iOS 16 ke atas, aktifkan Mode Pengembang (Developer Mode) di Pengaturan → Privasi & Keamanan (Privacy & Security) jika diminta, lalu restart iPhone.',
      'Lakukan refresh tiap 7 hari sekali (bisa otomatis lewat AltServer/SideStore saat satu Wi-Fi) agar aplikasi tetap bisa dibuka.',
    ],
  },
};

export const devices: readonly Platform[] = ['android', 'windows', 'pwa', 'ios'];
export const binaryDevices: readonly BinaryPlatform[] = ['android', 'windows', 'ios'];

export interface ReleaseAsset {
  name: string;
  url: string;
  sizeLabel?: string;
}

export interface ReleaseInfo {
  tag?: string;
  assets: Partial<Record<BinaryPlatform, ReleaseAsset>>;
}

export function isIosDevice(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function detectPlatform(): Platform | null {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (isIosDevice()) return 'pwa';
  if (/Windows NT/.test(ua)) return 'windows';
  return null;
}

function formatSize(bytes: number): string | undefined {
  if (!Number.isFinite(bytes) || bytes <= 0) return undefined;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return mb.toFixed(1).replace('.', ',') + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

function pickAsset(
  candidates: Array<{ name: string; url: string; size: number }>,
  preferredPatterns: RegExp[],
): ReleaseAsset | undefined {
  for (const pattern of preferredPatterns) {
    const found = candidates.find((item) => pattern.test(item.name));
    if (found) return { name: found.name, url: found.url, sizeLabel: formatSize(found.size) };
  }
  const first = candidates[0];
  return first ? { name: first.name, url: first.url, sizeLabel: formatSize(first.size) } : undefined;
}

export function hasConfiguredUrl(id: Platform): boolean {
  const url = platforms[id].url;
  return Boolean(url && /^https:\/\//.test(url));
}

export function resolveDownload(
  id: Platform,
  release: ReleaseInfo,
): { url: string; file: string; sizeLabel?: string } | undefined {
  const info = platforms[id];
  if (info.isPwa) return { url: webPlayer, file: '' };
  if (portable) return { url: './' + info.file, file: info.file };
  if (info.url && /^https:\/\//.test(info.url)) return { url: info.url, file: info.file };
  const asset = release.assets[id as BinaryPlatform];
  if (asset) return { url: asset.url, file: asset.name, sizeLabel: asset.sizeLabel };
  return undefined;
}

let cachedReleasePromise: Promise<ReleaseInfo> | null = null;

export function needsReleaseLookup(): boolean {
  if (portable) return false;
  return binaryDevices.some((id) => !hasConfiguredUrl(id));
}

export function fetchLatestRelease(): Promise<ReleaseInfo> {
  if (!needsReleaseLookup()) return Promise.resolve({ assets: {} });
  if (cachedReleasePromise) return cachedReleasePromise;
  cachedReleasePromise = (async (): Promise<ReleaseInfo> => {
    try {
      const res = await fetch(RELEASE_API_URL, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) return { assets: {} };
      const data = (await res.json()) as {
        tag_name?: unknown;
        assets?: Array<{ name?: unknown; browser_download_url?: unknown; size?: unknown }>;
      };
      const rawAssets = Array.isArray(data.assets) ? data.assets : [];
      const safe = rawAssets
        .filter(
          (a): a is { name: string; browser_download_url: string; size: number } =>
            typeof a?.name === 'string' &&
            typeof a?.browser_download_url === 'string' &&
            a.browser_download_url.startsWith(RELEASE_DOWNLOAD_PREFIX) &&
            typeof a?.size === 'number',
        )
        .map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size }));

      const apk = pickAsset(
        safe.filter((a) => /\.apk$/i.test(a.name)),
        [/^Blackmamer-Music-Android-arm64\.apk$/i, /arm64/i, /universal/i],
      );
      const exe = pickAsset(
        safe.filter((a) => /\.exe$/i.test(a.name)),
        [/^Blackmamer-Music-Windows-x64\.exe$/i, /setup\.exe$/i],
      );
      const ipa = pickAsset(
        safe.filter((a) => /\.ipa$/i.test(a.name)),
        [/^Blackmamer-Music-iOS-unsigned\.ipa$/i, /unsigned\.ipa$/i],
      );

      const assets: Partial<Record<BinaryPlatform, ReleaseAsset>> = {};
      if (apk) assets.android = apk;
      if (exe) assets.windows = exe;
      if (ipa) assets.ios = ipa;
      return {
        tag: typeof data.tag_name === 'string' ? data.tag_name : undefined,
        assets,
      };
    } catch {
      return { assets: {} };
    }
  })();
  return cachedReleasePromise;
}
