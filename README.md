# Blackmamer Music

Aplikasi music streaming lintas platform yang ringan, berukuran kecil, dan bergaya **Clear Optical Liquid-Glass** di atas background vinyl **Blackmamer Studio** — berjalan dari **satu codebase** untuk **Website / PWA**, **Windows Desktop (`.exe`)**, **Android (`.apk`)**, dan **iOS (`.ipa`)**.

## Fitur Utama

- **Desain Liquid-Glass & Tombol Modern**
  - Background vinyl asli Blackmamer Studio (`public/brand/vinyl-bg.webp`, ~120 KB total seluruh aset brand).
  - Panel kaca transparan jernih (*blur* optik, refleksi diagonal, pantulan tepi ganda *top-left* + *bottom-right*) + efek *3D tilt* & *cursor spotlight hover*.
  - Sidebar kapsul yang bisa di-*collapse* (tab aktif putih menyala dengan lekukan *concave* saat *expanded*, dan *icon rail* bulat *glossy* saat *collapsed*).
  - **Lite Glass Mode** di *Settings* untuk PC/HP spek rendah (mematikan `backdrop-filter` dan memakai backdrop pre-blur 6 KB).
- **Sumber Lagu & Lirik (Arsitektur Modular ala Audion)**
  - **Audius Open API v1 (Aktif Otomatis):** Lagu asli penuh (*trending*, filter genre, dan pencarian live di `Search` & `Ctrl+K`) langsung jalan tanpa API key, kompatibel penuh dengan EQ 5-band, Crossfade, dan Visualizer FFT.
  - **LRCLIB Synced Lyrics (`lrclib.net`):** Otomatis mengambil lirik `.lrc` tersinkronisasi untuk setiap lagu nyata yang diputar dan menyimpannya di cache lokal.
  - **Local Folder Scanner + Parser ID3v2:** Import seluruh folder musik sekaligus (membaca judul, artis, album, genre, dan cover album tertanam `.mp3`), plus command Rust `scan_music_folder` untuk memindai folder `Music` otomatis di Tauri Desktop/Mobile.
  - **Subsonic / OpenSubsonic / Navidrome:** Sambungkan server musik pribadi Anda di **Settings → Subsonic / Navidrome Server**.
  - **Integrasi SoundCloud Resmi:**
    - **Tanpa API Key:** Tempel link lagu atau playlist SoundCloud publik mana saja (di tombol *Add SoundCloud* atau langsung di `Ctrl+K`) — diputar via oEmbed & HTML5 Widget API resmi SoundCloud.
    - **Pencarian Live (Opsional):** Deploy `docs/soundcloud-proxy-worker.js` di Cloudflare Workers dengan *Client ID* & *Client Secret* resmi dari [soundcloud.com/you/apps](https://soundcloud.com/you/apps), lalu tempel URL Worker ke **Settings → SoundCloud Official API**.
  - **Audio Engine Ringan:** 5-band Parametric EQ interaktif, Crossfade dual-deck (`0–12s`), real-time FFT Visualizer, dan 10 lagu instrumental offline sebagai *fallback* (otomatis disembunyikan saat lagu asli termuat; bisa diaktifkan lagi di *Settings*).
- **Windows Desktop (`.exe`) & Mobile**
  - Custom frameless titlebar (`data-tauri-drag-region`), tombol Minimize/Maximize/Close, serta integrasi **Windows 11 Mica / Windows 10 Acrylic**.
  - **System Tray** di taskbar Windows (`Show/Hide`, `Play/Pause`, `Previous`, `Next`, `Quit`). Menutup jendela (`×`) akan menyembunyikan ke tray agar musik tetap jalan; klik `Quit` di tray untuk keluar.
  - **Global Media Keys** (`MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`), `Space`, dan `Ctrl+K`.
  - **Mobile:** Layout *safe-area edge-to-edge*, *mini-player* yang bisa di-*swipe* kiri/kanan untuk ganti lagu, *bottom tab bar* kapsul, dan **Media Session API** untuk kontrol lock-screen.
- **Ringan & Ukuran File Kecil**
  - Memakai **Tauri v2** (WebView bawaan OS, bukan Electron/Chromium), sehingga installer Windows `.exe` hanya sekitar **4–8 MB**.
  - Optimasi Cargo release (`opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"`).
  - *Code-splitting* (`React.lazy`), `<LazyMotion>`, dan pemisahan hook `usePlaybackTime()` agar UI tidak *re-render* terus-menerus saat lagu berjalan.
- **Auto-Update Otomatis Semua Platform**
  - **Windows `.exe`:** Menggunakan **`tauri-plugin-updater`** bertanda tangan Ed25519 (otomatis cek `latest.json` saat dibuka, download di background, dan restart 1 klik).
  - **Website / PWA:** **Service Worker** (`public/sw.js`) otomatis mendeteksi deploy baru & memunculkan banner *Refresh*.
  - **Android `.apk` & iOS `.ipa`:** Mengecek `version.json` secara otomatis — Android diarahkan mengunduh `.apk` terbaru, sedangkan iOS diarahkan ke TestFlight / App Store (karena kebijakan Apple melarang instalasi `.ipa` di luar App Store/TestFlight).
  - **Update Lagu Tanpa Install Ulang:** Edit `public/catalog.json` (atau host di URL kustom di *Settings*) untuk menambahkan lagu *direct stream* `.mp3`/`.m4a` atau link SoundCloud baru secara instan ke semua pengguna.

---

## Menguji equalizer YouTube dan SoundCloud

Di aplikasi Tauri, putar lagu lalu buka **Equalizer & Crossfade**. Pilih **Bass** atau **Vocal**. Status **EQ YouTube aktif** atau **EQ SoundCloud aktif** menunjukkan bahwa lima filter sudah terhubung ke pemutar. Matikan EQ untuk mengembalikan semua penguatan ke 0 dB.

Dukungan ini masih eksperimental. Hasilnya bergantung pada versi WebView dan cara pemutar menyediakan audio. Sumber yang dilindungi atau tidak kompatibel dilewatkan tanpa penguatan. Ekstensi Chrome hanya dibutuhkan untuk memproses suara tab di Chrome desktop. Uji tiap platform sebelum rilis dan tinjau [kebijakan pemutar YouTube](https://developers.google.com/youtube/terms/developer-policies), terutama ketentuan tentang perubahan audio dan visibilitas pemutar.

Jalankan `node --test tests/embedded-eq.test.js` untuk memeriksa pembatasan asal pesan, penggunaan ulang jalur audio, dan pengembalian filter ke 0 dB. Pengujian ini memakai simulasi Web Audio. Untuk uji perangkat, pastikan lagu tetap berjalan saat mengganti preset dan mematikan EQ.

## Cara Menjalankan & Build

### 1. Website / PWA (Static Deploy)
```bash
npm install
npm run dev      # Jalankan lokal di http://localhost:1420
npm run build    # Hasil siap deploy ada di folder dist/
```
Deploy isi folder `dist/` ke **Vercel** (direkomendasikan — sekaligus menjalankan proxy resmi SoundCloud di `/api/tracks`), Netlify, Cloudflare Pages, atau GitHub Pages.

#### Deploy ke Vercel (Gratis + Proxy SoundCloud bawaan)
1. Push project ini ke repository GitHub, lalu import di [vercel.com](https://vercel.com).
2. Di **Vercel Project → Settings → Environment Variables**, tambahkan:
   - `SOUNDCLOUD_CLIENT_ID` *(dari soundcloud.com/you/apps)*
   - `SOUNDCLOUD_CLIENT_SECRET` *(rahasia — hanya tersimpan di server Vercel)*
   - `VITE_SOUNDCLOUD_PROXY_URL` → `https://<nama-project>.vercel.app/api`
3. Klik **Deploy**. Website PWA langsung aktif **dan** URL `https://<nama-project>.vercel.app/api` bisa dipakai bersamaan oleh `.exe`, `.apk`, dan `.ipa`!

### 2. Windows Desktop (`.exe` / Installer)
Prasyarat di Windows:
- **Node.js 20+**
- **Rust & Cargo** — install via [rustup.rs](https://rustup.rs/) atau `winget install Rustlang.Rustup`
- **Visual Studio C++ Build Tools** (workload *Desktop development with C++*)

Perintah:
```bash
npm run tauri:dev    # Preview desktop live
npm run tauri:build  # Compile installer .exe (NSIS) & .msi
```
Hasil build ada di `src-tauri/target/release/bundle/nsis/Blackmamer Music_1.0.0_x64-setup.exe`.

*(Jika PowerShell memblokir `npm.ps1`, gunakan `npm.cmd` / `npx.cmd`.)*

### 3. Android (`.apk`)
Prasyarat: Android Studio (SDK + NDK), JDK 17+, dan `ANDROID_HOME` + `NDK_HOME` sudah diset.
```bash
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
npm run tauri:android:init
npm run icons:regen
npm run tauri:android:build
```
Hasil `.apk` ada di `src-tauri/gen/android/app/build/outputs/apk/`.

### 4. iOS (`.ipa`) — Wajib macOS + Xcode
```bash
rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
npm run tauri:ios:init
npm run icons:regen
npm run tauri:ios:build
```
Lalu archive & export `.ipa` melalui Xcode ke **TestFlight / App Store Connect**.

---

## Cara Mengaktifkan Auto-Update (GitHub Releases)

1. Buat *signing key* Ed25519 sekali saja:
   ```bash
   npx tauri signer generate -w ~/.tauri/blackmamer.key
   ```
2. Salin isi **public key** (`~/.tauri/blackmamer.key.pub`) ke `src-tauri/tauri.conf.json` pada bagian `plugins.updater.pubkey`.
3. Ganti `YOUR_GITHUB_USER` pada:
   - `src-tauri/tauri.conf.json` (`plugins.updater.endpoints`)
   - `public/version.json`
   - `.env` (salin dari `.env.example`)
4. Di repository GitHub Anda (**Settings → Secrets and variables → Actions**), tambahkan:
   - `TAURI_SIGNING_PRIVATE_KEY` → isi file `~/.tauri/blackmamer.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` → password key Anda
5. **Setiap kali mau merilis update:**
   - Naikkan versi di `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src/data/defaultCatalog.ts` (`APP_VERSION`), dan `public/sw.js` (`CACHE_NAME`).
   - Commit & push tag baru:
     ```bash
     git tag v1.0.1
     git push origin v1.0.1
     ```
   - GitHub Actions (`.github/workflows/release.yml`) otomatis mem-build `.exe` bertanda tangan, membuat `latest.json`, `version.json`, dan `.apk`, lalu mempublikasikannya ke GitHub Releases!
