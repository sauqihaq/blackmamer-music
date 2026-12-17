export const portable = import.meta.env.MODE === 'portable';
export const webPlayer = portable ? 'https://blackmamer-music.vercel.app/' : '/';

// Public downloads stay opt-in. A portable preview uses sibling files, never a public release URL.
export const platforms = {
  android: {
    name: 'Android',
    format: 'APK',
    size: '13,0 MB',
    requirements: 'Android 7.0+ · ARM64',
    file: 'Blackmamer-Music-Android-arm64.apk',
    url: import.meta.env.VITE_DOWNLOAD_APK,
    note: 'APK ini memakai kunci uji. Android bisa menolak pembaruan jika versi lama memakai tanda tangan berbeda.',
    steps: [
      'Cek apakah HP kamu memakai Android 7.0 atau lebih baru dengan prosesor ARM64.',
      'Buka file APK dari folder Download. Periksa nama aplikasi dan izin yang diminta.',
      'Ketuk Instal, lalu buka Blackmamer Music. Jika tanda tangan berbeda, simpan versi lama sampai pembaruan yang sesuai tersedia.',
    ],
  },
  windows: {
    name: 'Windows',
    format: 'EXE',
    size: '17,5 MB',
    requirements: 'Windows 10/11 · x64',
    file: 'Blackmamer-Music-Windows-x64.exe',
    url: import.meta.env.VITE_DOWNLOAD_EXE,
    note: 'Versi portabel ini belum memiliki sertifikat penerbit. Jika Windows memblokirnya, gunakan Web Player.',
    steps: [
      'Pastikan Windows 10 atau 11 versi 64-bit dan Microsoft Edge WebView2 Runtime sudah terpasang.',
      'Simpan file EXE di folder pilihanmu. Versi ini bisa dijalankan langsung tanpa proses instalasi.',
      'Buka Blackmamer Music. Untuk keluar sepenuhnya, pilih Quit dari ikon aplikasi di area notifikasi Windows.',
    ],
  },
  ios: {
    name: 'iOS',
    format: 'IPA',
    size: '2,4 MB',
    requirements: 'iOS 14+ · ARM64',
    file: 'Blackmamer-Music-iOS-unsigned.ipa',
    url: import.meta.env.VITE_DOWNLOAD_IPA,
    note: 'IPA belum ditandatangani dan belum diuji di iPhone. File ini tidak bisa langsung dipasang dari Safari.',
    steps: [
      'Siapkan iPhone dengan iOS 14 atau lebih baru dan komputer untuk proses penandatanganan.',
      'Gunakan sertifikat pengembang Apple dan profil penyediaan yang sesuai untuk menandatangani IPA.',
      'Pasang paket yang sudah ditandatangani melalui alat pengembang Apple. Tanpa sertifikat, gunakan Web Player di Safari.',
    ],
  },
} as const;
export type Platform = keyof typeof platforms;
export const devices = Object.keys(platforms) as Platform[];

export function detectPlatform(): Platform | null {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Windows NT/.test(ua)) return 'windows';
  return null;
}

export function downloadLink(id: Platform): string | undefined {
  const info = platforms[id];
  if (portable) return './' + info.file;
  if (info.url && /^https:\/\//.test(info.url)) return info.url;
}
