export const portable = import.meta.env.MODE === 'portable';
export const PWA_URL = 'https://blackmamer-music.vercel.app/';
export const webPlayer = portable ? PWA_URL : '/';
export const SOURCE_JSON_URL = 'https://blackmamer-music.vercel.app/downloads/apps.json';
export const SIDESTORE_ADD_URL = `sidestore://source?url=${encodeURIComponent(SOURCE_JSON_URL)}`;
export const ALTSTORE_ADD_URL = `altstore://source?url=${encodeURIComponent(SOURCE_JSON_URL)}`;
const DOWNLOADS_API_URL = '/api/downloads';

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

// Public binary downloads come from VITE_DOWNLOAD_* or the /api/downloads catalog.
// A portable preview uses sibling files and stays offline.
export const platforms: Record<Platform, PlatformInfo> = {
  android: {
    name: 'Android',
    tabLabel: 'Android',
    format: 'APK',
    badge: '.apk',
    size: '6,9 MB',
    requirements: 'Android 7.0+ · ARM64',
    file: 'Blackmamer-Music-Android-arm64.apk',
    url: import.meta.env.VITE_DOWNLOAD_APK,
    note: 'APK bertanda tangan resmi Blackmamer Studio. Mulai v1.0.1, update berikutnya bisa langsung menimpa versi lama tanpa menghapus playlist atau lagu favorit (pengguna v1.0.0 cukup uninstall sekali sebelum pasang v1.0.1).',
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
    size: '2,7 MB',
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
    size: '2,5 MB',
    requirements: 'iOS 14+ · ARM64',
    file: 'Blackmamer-Music-iOS-unsigned.ipa',
    url: import.meta.env.VITE_DOWNLOAD_IPA,
    note: 'IPA ini belum ditandatangani (unsigned), jadi tidak bisa dipasang langsung dari Safari — alat sideload akan menandatanganinya memakai Apple ID kamu sendiri (gratis, maks. 3 app aktif, refresh tiap 7 hari). Mau yang simpel tanpa expired? Pilih iPhone · PWA.',
    steps: [
      'Cara paling praktis (SideStore / AltStore): ketuk "Tambah ke SideStore" atau "Tambah ke AltStore" di bawah (atau salin link apps.json) agar Blackmamer Music otomatis masuk katalog dan mendapat tombol Update tiap versi baru rilis.',
      'Cara manual (Sideloadly / 3uTools): unduh file .ipa di bawah, lalu buka Sideloadly atau 3uTools (Toolbox → IPA Signature) di Windows/Mac, masukkan file .ipa, dan login memakai Apple ID biasa (gratis) untuk sign & pasang ke iPhone.',
      'Setelah terpasang, buka Pengaturan (Settings) → Umum (General) → Manajemen VPN & Perangkat (VPN & Device Management) → pilih email Apple ID kamu → ketuk Percayai (Trust).',
      'Khusus iOS 16 ke atas, aktifkan Mode Pengembang (Developer Mode) di Pengaturan → Privasi & Keamanan (Privacy & Security) jika diminta, lalu restart iPhone.',
      'Lakukan refresh tiap 7 hari sekali (bisa otomatis lewat SideStore/AltServer saat satu Wi-Fi) agar aplikasi tetap bisa dibuka.',
    ],
  },
};

export const devices: readonly Platform[] = ['android', 'windows', 'pwa', 'ios'];
export const binaryDevices: readonly BinaryPlatform[] = ['android', 'windows', 'ios'];

export interface AvailableFile {
  name: string;
  url: string;
  sizeLabel?: string;
}

export interface DownloadCatalog {
  version?: string;
  files: Partial<Record<BinaryPlatform, AvailableFile>>;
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

function isAllowedDownloadUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return url.startsWith('/downloads/') || /^https:\/\//.test(url);
}

export function hasConfiguredUrl(id: Platform): boolean {
  const url = platforms[id].url;
  return Boolean(url && isAllowedDownloadUrl(url));
}

export function resolveDownload(
  id: Platform,
  catalog: DownloadCatalog,
): { url: string; file: string; sizeLabel?: string } | undefined {
  const info = platforms[id];
  if (info.isPwa) return { url: webPlayer, file: '' };
  if (portable) return { url: './' + info.file, file: info.file };
  if (info.url && isAllowedDownloadUrl(info.url)) return { url: info.url, file: info.file };
  const entry = catalog.files[id as BinaryPlatform];
  if (entry) return { url: entry.url, file: entry.name, sizeLabel: entry.sizeLabel };
  return undefined;
}

let cachedCatalogPromise: Promise<DownloadCatalog> | null = null;

export function needsCatalogLookup(): boolean {
  if (portable) return false;
  return binaryDevices.some((id) => !hasConfiguredUrl(id));
}

export function fetchAvailableDownloads(): Promise<DownloadCatalog> {
  if (!needsCatalogLookup()) return Promise.resolve({ files: {} });
  if (cachedCatalogPromise) return cachedCatalogPromise;
  cachedCatalogPromise = (async (): Promise<DownloadCatalog> => {
    try {
      const res = await fetch(DOWNLOADS_API_URL, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return { files: {} };
      const data = (await res.json()) as {
        version?: unknown;
        files?: Record<string, { url?: unknown; name?: unknown; size?: unknown }>;
      };
      const raw = data?.files && typeof data.files === 'object' ? data.files : {};
      const files: Partial<Record<BinaryPlatform, AvailableFile>> = {};
      for (const id of binaryDevices) {
        const item = raw[id];
        if (!item || !isAllowedDownloadUrl(item.url)) continue;
        const name = typeof item.name === 'string' && item.name ? item.name : platforms[id].file;
        const sizeLabel = typeof item.size === 'number' ? formatSize(item.size) : undefined;
        files[id] = { url: item.url, name, sizeLabel };
      }
      const version = typeof data?.version === 'string' && data.version.trim() ? data.version.trim() : undefined;
      return { version, files };
    } catch {
      return { files: {} };
    }
  })();
  return cachedCatalogPromise;
}
