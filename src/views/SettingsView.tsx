import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Download,
  Gauge,
  Keyboard,
  MessageSquareQuote,
  PlaySquare,
  Radio,
  RefreshCw,
  Server,
} from 'lucide-react';
import { GlassToggle, WhitePillButton } from '../components/GlassButton';
import { usePlayer } from '../context/PlayerContext';
import { APP_VERSION } from '../data/defaultCatalog';
import { pingSubsonic } from '../providers/subsonic';
import { getPlatformKind } from '../services/platform';
import { applyUpdate, checkForUpdates, subscribeUpdateStatus } from '../services/updater';
import type { UpdateStatus } from '../types/music';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    refreshRemoteCatalog,
    refreshAudius,
    refreshSubsonic,
    showToast,
  } = usePlayer();
  const [upd, setUpd] = useState<UpdateStatus>({ state: 'idle' });
  const [syncingCat, setSyncingCat] = useState(false);
  const [testingSub, setTestingSub] = useState(false);
  const [subStatus, setSubStatus] = useState('');

  useEffect(() => subscribeUpdateStatus(setUpd), []);
  const platform = getPlatformKind();

  const handleSyncCatalog = async () => {
    setSyncingCat(true);
    const count = await refreshRemoteCatalog();
    setSyncingCat(false);
    showToast(count > 0 ? `Synced ${count} tracks from custom catalog` : 'Catalog checked (0 extra tracks)');
  };

  const handleTestSubsonic = async () => {
    if (!settings.subsonic.url.trim() || !settings.subsonic.username.trim()) {
      setSubStatus('Enter server URL and username first.');
      return;
    }
    setTestingSub(true);
    setSubStatus('');
    try {
      const info = await pingSubsonic(settings.subsonic);
      updateSettings({ subsonic: { ...settings.subsonic, enabled: true } });
      const count = await refreshSubsonic();
      setSubStatus(`Connected (${info}) — loaded ${count} tracks.`);
      showToast(`Connected to ${info}`);
    } catch (err) {
      setSubStatus(err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setTestingSub(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-10">
      <div className="flex items-center gap-3">
        <img
          src="/brand/blackmamer-mark.webp"
          alt="Blackmamer Music"
          className="h-10 w-10 rounded-xl border border-white/30"
        />
        <div>
          <h1 className="text-glass-shadow text-2xl font-bold text-white">Settings</h1>
          <p className="text-xs text-white/75">
            Blackmamer Music v{APP_VERSION} • Platform: <span className="capitalize">{platform}</span>
          </p>
        </div>
      </div>

      {/* Music Sources & Providers (Audion-style modular architecture) */}
      <section className="glass-panel space-y-4 rounded-[24px] p-5">
        <div className="flex items-center gap-2.5">
          <Radio size={18} className="text-white" />
          <h2 className="text-sm font-bold text-white">Music Sources &amp; Lyrics</h2>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-white">Audius Open Catalog (Full Tracks)</p>
            <p className="text-[11px] text-white/70">
              Streams real trending &amp; searchable full-length songs via Audius&apos;s official public API v1 (no API key required, works with EQ &amp; visualizer).
            </p>
          </div>
          <GlassToggle
            checked={settings.audius.enabled}
            onChange={(v) => {
              updateSettings({ audius: { ...settings.audius, enabled: v } });
              if (v) window.setTimeout(() => void refreshAudius(), 80);
            }}
            label="Toggle Audius catalog"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <MessageSquareQuote size={13} /> Automatic Synced Lyrics (LRCLIB)
            </p>
            <p className="text-[11px] text-white/70">
              Automatically fetches real time-stamped `.lrc` lyrics from lrclib.net (same open lyrics service used by Audion) and caches them locally.
            </p>
          </div>
          <GlassToggle
            checked={settings.autoLyrics}
            onChange={(v) => updateSettings({ autoLyrics: v })}
            label="Toggle LRCLIB synced lyrics"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-white">Show Built-In Offline Demo Tracks</p>
            <p className="text-[11px] text-white/70">
              Hidden automatically whenever real songs (Audius, Local, SoundCloud, or Server) are loaded.
            </p>
          </div>
          <GlassToggle
            checked={settings.showDemoTracks}
            onChange={(v) => updateSettings({ showDemoTracks: v })}
            label="Show offline demo tracks"
          />
        </div>

        <div className="space-y-1.5 border-t border-white/15 pt-3">
          <label className="block text-xs font-semibold text-white">
            Custom JSON Provider / Remote Catalog URL
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={settings.catalogUrl}
              onChange={(e) => updateSettings({ catalogUrl: e.target.value })}
              placeholder="/catalog.json or https://yourdomain.com/catalog.json"
              className="flex-1 rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
            />
            <button
              type="button"
              onClick={() => void handleSyncCatalog()}
              disabled={syncingCat}
              className="glass-card cursor-pointer rounded-2xl px-4 py-2 text-xs font-semibold text-white"
            >
              {syncingCat ? 'Syncing...' : 'Sync'}
            </button>
          </div>
        </div>
      </section>

      {/* Subsonic / OpenSubsonic / Navidrome Self-Hosted Server */}
      <section className="glass-panel space-y-3 rounded-[24px] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Server size={18} className="text-white" />
            <h2 className="text-sm font-bold text-white">Subsonic / Navidrome Server</h2>
          </div>
          <GlassToggle
            checked={settings.subsonic.enabled}
            onChange={(v) => updateSettings({ subsonic: { ...settings.subsonic, enabled: v } })}
            label="Enable Subsonic server"
          />
        </div>
        <p className="text-[11px] text-white/75">
          Stream your own personal music library hosted on Navidrome, Airsonic, Gonic, or any OpenSubsonic-compatible server (same standard protocol used by Audion).
        </p>
        <input
          type="url"
          value={settings.subsonic.url}
          onChange={(e) => updateSettings({ subsonic: { ...settings.subsonic, url: e.target.value } })}
          placeholder="https://music.yourdomain.com"
          className="w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={settings.subsonic.username}
            onChange={(e) =>
              updateSettings({ subsonic: { ...settings.subsonic, username: e.target.value } })
            }
            placeholder="Username"
            className="w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
          />
          <input
            type="password"
            value={settings.subsonic.password}
            onChange={(e) =>
              updateSettings({ subsonic: { ...settings.subsonic, password: e.target.value } })
            }
            placeholder="Password (hashed via salted MD5 token)"
            className="w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-white/80">{subStatus}</span>
          <WhitePillButton compact disabled={testingSub} onClick={() => void handleTestSubsonic()}>
            {testingSub ? 'Connecting...' : 'Test & Sync Server'}
          </WhitePillButton>
        </div>
      </section>

      {/* Official YouTube API (Free Tier) */}
      <section className="glass-panel space-y-3 rounded-[24px] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <PlaySquare size={18} className="text-red-400" />
            <h2 className="text-sm font-bold text-white">YouTube Official (Gratis)</h2>
          </div>
          <GlassToggle
            checked={settings.youtube.enabled}
            onChange={(v) => updateSettings({ youtube: { ...settings.youtube, enabled: v } })}
            label="Toggle YouTube search"
          />
        </div>
        <p className="text-[11px] leading-relaxed text-white/75">
          Menempel link YouTube apa saja sudah <strong>100% gratis tanpa API key</strong>. Untuk fitur ketik &amp; cari langsung di tab Search, tambahkan <code>YOUTUBE_API_KEY</code> (kuota gratis Google Cloud: 10.000 unit/hari) di Vercel Environment Variables — atau tempel API key sendiri di bawah untuk penggunaan lokal. Pemutaran selalu menampilkan kotak video resmi kecil (min. 200×200 px) sesuai aturan YouTube.
        </p>
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/15 bg-black/20 px-3.5 py-2.5">
          <div>
            <p className="text-xs font-semibold text-white">Otomatis putar full YouTube saat klik chart</p>
            <p className="text-[10.5px] text-white/70">
              Lagu 30s di Home/Search otomatis dicocokkan ke video YouTube resmi dan disimpan di cache browser (hemat kuota).
            </p>
          </div>
          <GlassToggle
            checked={settings.youtube.autoFull}
            onChange={(v) => updateSettings({ youtube: { ...settings.youtube, autoFull: v } })}
            label="Toggle auto-full YouTube"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={settings.youtube.proxyUrl}
            onChange={(e) =>
              updateSettings({ youtube: { ...settings.youtube, proxyUrl: e.target.value } })
            }
            placeholder="Proxy URL (https://blackmamer-music.vercel.app/api)"
            className="w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
          />
          <input
            type="password"
            value={settings.youtube.apiKey}
            onChange={(e) =>
              updateSettings({ youtube: { ...settings.youtube, apiKey: e.target.value } })
            }
            placeholder="YouTube Data API v3 Key (opsional, lokal)"
            className="w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
          />
        </div>
      </section>

      {/* SoundCloud (Free Paste Link + Optional Artist Pro API) */}
      <section className="glass-panel space-y-3 rounded-[24px] p-5">
        <div className="flex items-center gap-2.5">
          <Cloud size={18} className="text-orange-300" />
          <h2 className="text-sm font-bold text-white">SoundCloud (Gratis via Paste Link)</h2>
        </div>
        <p className="text-[11px] leading-relaxed text-white/75">
          Menempel link lagu atau playlist SoundCloud sudah <strong>100% gratis tanpa API key</strong> lewat pemutar resmi oEmbed &amp; HTML5 Widget SoundCloud.
        </p>
        <details className="rounded-2xl border border-white/15 bg-black/20 px-3.5 py-2.5">
          <summary className="cursor-pointer text-[11px] font-semibold text-white/80 hover:text-white">
            Pengaturan API lanjutan (opsional — butuh SoundCloud Artist Pro)
          </summary>
          <p className="mt-2 text-[10.5px] leading-relaxed text-white/65">
            SoundCloud mewajibkan langganan Artist Pro untuk mendaftar API key baru. Jika kamu sudah punya <code>SOUNDCLOUD_CLIENT_ID</code> &amp; <code>SOUNDCLOUD_CLIENT_SECRET</code>, pasang di Vercel lalu isi proxy di bawah (atau gunakan token sendiri).
          </p>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={settings.soundcloud.proxyUrl}
              onChange={(e) =>
                updateSettings({ soundcloud: { ...settings.soundcloud, proxyUrl: e.target.value } })
              }
              placeholder="Search Proxy URL (opsional)"
              className="w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
            />
            <input
              type="text"
              value={settings.soundcloud.clientId}
              onChange={(e) =>
                updateSettings({ soundcloud: { ...settings.soundcloud, clientId: e.target.value } })
              }
              placeholder="Official Client ID (opsional)"
              className="w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
            />
          </div>
          <input
            type="password"
            value={settings.soundcloud.accessToken}
            onChange={(e) =>
              updateSettings({
                soundcloud: { ...settings.soundcloud, accessToken: e.target.value },
              })
            }
            placeholder="OAuth 2.1 Access Token (opsional, disimpan lokal)"
            className="mt-2.5 w-full rounded-2xl border border-white/20 bg-black/30 px-3.5 py-2 text-xs text-white outline-none focus:border-white/55"
          />
        </details>
      </section>

      {/* Auto-Updates */}
      <section className="glass-panel space-y-4 rounded-[24px] p-5">
        <div className="flex items-center gap-2.5">
          <Download size={18} className="text-white" />
          <h2 className="text-sm font-bold text-white">Automatic Updates</h2>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-white">Auto-check on launch</p>
            <p className="text-[11px] text-white/70">
              Windows `.exe` updates in-place via signed Tauri Updater; Web/PWA refreshes via Service Worker; Android/iOS notify from your release `version.json`.
            </p>
          </div>
          <GlassToggle
            checked={settings.autoCheckUpdates}
            onChange={(v) => updateSettings({ autoCheckUpdates: v })}
            label="Auto-check updates"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/25 px-4 py-3">
          <p className="text-xs text-white/85">
            {upd.state === 'idle' && `Current version: v${APP_VERSION}`}
            {upd.state === 'checking' && 'Checking for updates...'}
            {upd.state === 'up-to-date' && `You are up to date (v${upd.version}).`}
            {upd.state === 'available' && `Update v${upd.version} is available!`}
            {upd.state === 'downloading' && `Downloading v${upd.version}... ${upd.progress}%`}
            {upd.state === 'ready' && `v${upd.version} ready to apply.`}
            {upd.state === 'error' && upd.message}
          </p>
          <div className="flex items-center gap-2">
            {(upd.state === 'available' || upd.state === 'ready') && (
              <WhitePillButton compact onClick={() => void applyUpdate()}>
                {upd.state === 'ready' ? 'Restart / Refresh' : 'Install Update'}
              </WhitePillButton>
            )}
            <button
              type="button"
              onClick={() => void checkForUpdates(false)}
              disabled={upd.state === 'checking'}
              className="glass-card inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white"
            >
              <RefreshCw size={12} className={upd.state === 'checking' ? 'animate-spin' : ''} />
              Check Now
            </button>
          </div>
        </div>
      </section>

      {/* Performance & Glass */}
      <section className="glass-panel space-y-4 rounded-[24px] p-5">
        <div className="flex items-center gap-2.5">
          <Gauge size={18} className="text-white" />
          <h2 className="text-sm font-bold text-white">Appearance &amp; Performance</h2>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-white">Lite Glass Mode (Ultra-Low GPU)</p>
            <p className="text-[11px] text-white/70">
              Replaces real-time backdrop blur with a tiny pre-blurred vinyl backdrop for older PCs and budget phones.
            </p>
          </div>
          <GlassToggle
            checked={settings.liteGlass}
            onChange={(v) => updateSettings({ liteGlass: v })}
            label="Lite Glass Mode"
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="font-semibold text-white">Background Dimness</span>
            <span className="text-white/75 tabular-nums">{Math.round(settings.bgDim * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.55}
            step={0.01}
            value={settings.bgDim}
            onChange={(e) => updateSettings({ bgDim: Number(e.target.value) })}
            style={{ '--pct': `${((settings.bgDim - 0.05) / 0.5) * 100}%` } as React.CSSProperties}
            className="glass-range w-full"
          />
        </div>
      </section>

      {/* Keyboard Shortcuts */}
      <section className="glass-panel rounded-[24px] p-5">
        <div className="mb-3 flex items-center gap-2.5">
          <Keyboard size={18} className="text-white" />
          <h2 className="text-sm font-bold text-white">Keyboard &amp; Media Shortcuts</h2>
        </div>
        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          {[
            ['Space', 'Play / Pause'],
            ['Ctrl + K', 'Live Search & SoundCloud Paste'],
            ['Media Play/Pause', 'Global Toggle (Windows .exe)'],
            ['Media Next / Prev', 'Global Track Skip (Windows .exe)'],
            ['Esc', 'Close modals / popovers'],
            ['Swipe Mini-Player', 'Next / Previous Track (Mobile)'],
          ].map(([k, desc]) => (
            <div key={k} className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-2">
              <span className="text-white/80">{desc}</span>
              <kbd className="rounded-lg border border-white/25 bg-white/10 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                {k}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
