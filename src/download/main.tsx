import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Info,
  Menu,
  Plus,
  Smartphone,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../data/defaultCatalog';
import {
  ALTSTORE_ADD_URL,
  binaryDevices,
  detectPlatform,
  devices,
  fetchAvailableDownloads,
  isIosDevice,
  needsCatalogLookup,
  platforms,
  portable,
  PWA_URL,
  resolveDownload,
  SIDESTORE_ADD_URL,
  SOURCE_JSON_URL,
  type DownloadCatalog,
  type Platform,
  webPlayer,
} from './platforms';
import { useDemo } from './Demo';
import record from './record.webp';
import './style.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const preferred = detectPlatform();
const onIos = isIosDevice();
const guideStart: Platform = preferred ?? 'android';

const questions: ReadonlyArray<[string, string]> = [
  [
    'Versi mana yang cocok untuk perangkatku?',
    'Pilih APK untuk Android ARM64 dan EXE untuk Windows x64. Untuk iPhone/iPad ada 2 pilihan gratis: PWA (paling simpel, langsung dari Safari, tanpa expired) atau IPA (sideload via Sideloadly / AltStore / SideStore). Di macOS, Linux, dan perangkat lain, kamu bisa langsung memakai Web Player / PWA.',
  ],
  [
    'Apa bedanya iPhone PWA dan iPhone IPA?',
    'PWA dipasang langsung dari Safari lewat "Add to Home Screen": 100% gratis, tanpa PC, tidak pernah kedaluwarsa, dan selalu auto-update. IPA adalah file aplikasi iOS unsigned yang dipasang lewat Sideloadly, AltStore, atau SideStore memakai Apple ID biasa (mendukung link blackmamer:// pada build terbaru, tetapi perlu refresh tiap 7 hari dan dibatasi 3 app aktif).',
  ],
  [
    'Apakah Blackmamer Music bisa dipakai tanpa internet?',
    'Kamu bisa memutar file musik lokal tanpa internet. Pencarian lagu, streaming YouTube dan SoundCloud, serta katalog bersama memerlukan koneksi internet.',
  ],
  [
    'Bagaimana cara memakai equalizer?',
    'Putar lagu, buka layar Now Playing, lalu ketuk ikon penggeser. Di desktop, pilih Equalizer di bilah pemutar. Dukungan untuk YouTube dan SoundCloud tergantung pemutar perangkat dan jenis sumber audio. Cek indikator aktif di panel EQ.',
  ],
  [
    'Bagaimana cara menemukan lagu SoundCloud dari pengguna lain?',
    'Buka Search, pilih SoundCloud, lalu ketik judul lagu atau nama artis. Bagian SoundCloud bersama menampilkan lagu dari tautan publik yang pernah ditambahkan pengguna lain.',
  ],
  [
    'Kenapa file IPA tidak bisa langsung dipasang dari Safari?',
    'Karena IPA ini belum ditandatangani (unsigned) dan tidak masuk App Store berbayar. Kamu perlu menandatanganinya sendiri secara gratis memakai Apple ID biasa lewat Sideloadly, AltStore, atau SideStore — atau pilih cara PWA agar langsung jalan tanpa PC dan tanpa perlu refresh 7 hari.',
  ],
  [
    'Bagaimana agar link share lagu langsung membuka aplikasi?',
    'Pasang build terbaru Android (APK), Windows (EXE), atau iPhone (IPA) yang sudah mendukung tautan blackmamer://. Jika aplikasi belum terpasang, link otomatis mengarahkan ke halaman download ini.',
  ],
];

function Logo() {
  return (
    <a className="logo" href="#download" aria-label="Blackmamer Music, kembali ke atas">
      <svg viewBox="0 0 43 36" fill="none" aria-hidden="true">
        <path
          transform="translate(6 0) skewX(-16)"
          d="M3 14v9M11 7v22M25 4v27M33 13v10"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="6"
        />
        <circle cx="19" cy="18" r="2.7" fill="currentColor" />
      </svg>
      Blackmamer<span>Music</span>
    </a>
  );
}

function OS({ id }: { id: Platform }) {
  return (
    <svg className={'os ' + id} viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      {id === 'windows' && (
        <path d="M2 2h13.2v13.2H2zM16.8 2H30v13.2H16.8zM2 16.8h13.2V30H2zM16.8 16.8H30V30H16.8z" />
      )}
      {id === 'android' && (
        <>
          <path d="M1 24a15 15 0 0 1 30 0Z" />
          <path
            d="m9 12-3.6-6M23 12l3.6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <circle cx="9" cy="17.5" r="1.42" fill="#101410" />
          <circle cx="23" cy="17.5" r="1.42" fill="#101410" />
        </>
      )}
      {id === 'pwa' && (
        <>
          <rect x="4" y="4" width="24" height="24" rx="7" fill="none" stroke="currentColor" strokeWidth="2.4" />
          <path
            d="M16 10.5v11M10.5 16h11"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </>
      )}
      {id === 'ios' && (
        <path d="M21.5 1.3c.2 2.2-.7 4.1-1.8 5.4-1.2 1.4-3.2 2.5-5.1 2.3-.3-1.9.7-4 1.9-5.3 1.3-1.4 3.4-2.3 5-2.4Zm6.3 21.6c-.6 1.9-1.4 3.3-2.5 4.9-1.4 2-2.8 3.3-4.6 3.2-1.8 0-2.4-1.1-4.9-1.1-2.4 0-3.3 1.1-4.9 1.1-1.8.1-3.1-1.4-4.5-3.3C2.7 22.4 2 15.6 4.9 12.1A7.6 7.6 0 0 1 11 9c1.9 0 3.6 1.2 5 1.2 1.3 0 3.5-1.5 5.8-1.4a7.2 7.2 0 0 1 5.9 3.2c-5 2.9-4.3 9.1.1 10.9Z" />
      )}
    </svg>
  );
}

function WebLink({ label = 'Web Player', className = 'pill outline web' }: { label?: string; className?: string }) {
  return (
    <a className={className} href={webPlayer}>
      {label} <ArrowUpRight size={17} />
    </a>
  );
}

type Sheet = { id: Platform; guide: boolean };
function PackageDialog({
  sheet,
  catalog,
  checking,
  installPrompt,
  onInstallPwa,
  close,
  select,
}: {
  sheet: Sheet;
  catalog: DownloadCatalog;
  checking: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  onInstallPwa: () => void;
  close: () => void;
  select: (id: Platform, guide: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState<'pwa' | 'source' | null>(null);
  const { id, guide } = sheet;
  const info = platforms[id];
  const resolved = resolveDownload(id, catalog);
  const sizeText = resolved?.sizeLabel ?? info.size;
  const isIphoneChoice = id === 'pwa' || id === 'ios';
  const displayVersion = !info.isPwa && catalog.version ? catalog.version : APP_VERSION;

  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => {
    setCopied(null);
  }, [id]);

  const copyLink = async (kind: 'pwa' | 'source', text: string, fallbackPrompt: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied((prev) => (prev === kind ? null : prev)), 2200);
    } catch {
      window.prompt(fallbackPrompt, text);
    }
  };

  return (
    <dialog
      aria-labelledby="dialog-title"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheet">
        <button className="close" aria-label="Tutup" onClick={close}>
          <X size={20} />
        </button>
        <h2 id="dialog-title">{guide ? 'Panduan instalasi' : 'Blackmamer untuk ' + info.name}</h2>
        {guide && (
          <div className="tabs">
            {devices.map((device) => (
              <button key={device} aria-pressed={id === device} onClick={() => select(device, true)}>
                {platforms[device].tabLabel}
              </button>
            ))}
          </div>
        )}
        {!guide && isIphoneChoice && (
          <div className="tabs iphone-tabs" role="group" aria-label="Pilih metode instalasi iPhone">
            <button aria-pressed={id === 'pwa'} onClick={() => select('pwa', false)}>
              Cara 1: PWA
            </button>
            <button aria-pressed={id === 'ios'} onClick={() => select('ios', false)}>
              Cara 2: File IPA
            </button>
          </div>
        )}
        <div className="spec">
          <OS id={id} />
          <div>
            <b>{info.requirements}</b>
            <small>
              v{displayVersion} &nbsp;·&nbsp; {info.format} &nbsp;·&nbsp; {sizeText}
            </small>
          </div>
        </div>
        <p className="notice">
          <Info size={17} />
          {info.note}
        </p>
        <ol>
          {info.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {info.isPwa ? (
          <div className="action-stack">
            {installPrompt ? (
              <button className="pill primary action" onClick={onInstallPwa}>
                <Download size={18} />
                Pasang PWA Sekarang
              </button>
            ) : (
              <a className="pill primary action" href={webPlayer}>
                Buka Web Player &amp; Pasang PWA <ArrowUpRight size={18} />
              </a>
            )}
            <div className="action-row">
              <button
                className="pill outline action-sub"
                onClick={() => void copyLink('pwa', PWA_URL, 'Salin link ini lalu buka di Safari:')}
              >
                {copied === 'pwa' ? (
                  <>
                    <Check size={16} /> Link tersalin
                  </>
                ) : (
                  <>
                    <Copy size={16} /> Salin link untuk Safari
                  </>
                )}
              </button>
              <button className="pill outline action-sub" onClick={() => select('ios', guide)}>
                Pilih cara IPA
              </button>
            </div>
          </div>
        ) : resolved ? (
          <div className="action-stack">
            <a
              className="pill primary action"
              download={resolved.file}
              href={resolved.url}
              rel={resolved.url.startsWith('https://') ? 'noopener noreferrer' : undefined}
            >
              <Download size={18} />
              Download {info.format} · {sizeText}
            </a>
            {id === 'ios' && !portable && (
              <>
                <div className="action-row">
                  <a className="pill outline action-sub" href={SIDESTORE_ADD_URL}>
                    Tambah ke SideStore <ArrowUpRight size={15} />
                  </a>
                  <a className="pill outline action-sub" href={ALTSTORE_ADD_URL}>
                    Tambah ke AltStore <ArrowUpRight size={15} />
                  </a>
                </div>
                <button
                  className="pill outline action-sub"
                  onClick={() =>
                    void copyLink(
                      'source',
                      SOURCE_JSON_URL,
                      'Salin URL source ini lalu tempel di SideStore / AltStore:',
                    )
                  }
                >
                  {copied === 'source' ? (
                    <>
                      <Check size={15} /> Link source tersalin
                    </>
                  ) : (
                    <>
                      <Copy size={15} /> Salin link Source (apps.json)
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="release-info">
            <p>
              {checking
                ? `Memeriksa ketersediaan file ${info.format}...`
                : `File ${info.format} sedang disiapkan dan belum tersedia untuk diunduh saat ini. ${
                    id === 'ios'
                      ? 'Sambil menunggu, kamu bisa langsung memasang lewat PWA tanpa PC.'
                      : 'Sambil menunggu, kamu bisa langsung mendengarkan lewat Web Player / PWA.'
                  }`}
            </p>
            <div className="release-actions">
              {id === 'ios' ? (
                <button className="pill primary action" onClick={() => select('pwa', guide)}>
                  Pakai iPhone PWA <ArrowUpRight size={17} />
                </button>
              ) : (
                <WebLink className="pill primary action" label="Buka Web Player" />
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

function App() {
  const demo = useDemo();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [menu, setMenu] = useState(false);
  const [active, setActive] = useState('download');
  const [catalog, setCatalog] = useState<DownloadCatalog>({ files: {} });
  const [checking, setChecking] = useState(() => needsCatalogLookup());
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const show = (id: Platform, guide = false) => {
    setSheet({ id, guide });
    setMenu(false);
  };

  useEffect(() => {
    if (!needsCatalogLookup()) return;
    let alive = true;
    fetchAvailableDownloads().then((data) => {
      if (!alive) return;
      setCatalog(data);
      setChecking(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstallPrompt(null);
  };

  useEffect(() => {
    const update = () => {
      const passed = (id: string) =>
        document.getElementById(id)!.getBoundingClientRect().top <= window.innerHeight * 0.37;
      const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
      setActive(end || passed('faq') ? 'faq' : passed('fitur') ? 'fitur' : 'download');
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('keydown', key);
    };
  }, []);

  const hasAnyBinary = binaryDevices.some((id) => Boolean(resolveDownload(id, catalog)));
  const preferredResolved = preferred ? resolveDownload(preferred, catalog) : undefined;
  const heroVersion = catalog.version ?? APP_VERSION;

  const anchor = (id: string, label: string) => (
    <a href={'#' + id} aria-current={active === id ? 'location' : undefined} onClick={() => setMenu(false)}>
      {label}
    </a>
  );

  return (
    <>
      <header>
        <div className="wrap bar">
          <Logo />
          <nav aria-label="Navigasi utama" id="navigation" className={menu ? 'open' : ''}>
            {anchor('download', 'Download')}
            {anchor('fitur', 'Fitur')}
            <button onClick={() => show(guideStart, true)}>Panduan</button>
            {anchor('faq', 'FAQ')}
          </nav>
          <WebLink />
          <button
            className="menu"
            aria-controls="navigation"
            aria-expanded={menu}
            aria-label={menu ? 'Tutup menu' : 'Buka menu'}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      {menu && <button className="backdrop" onClick={() => setMenu(false)} aria-label="Tutup navigasi" />}
      <main id="download">
        <section className="hero wrap">
          <div className="copy">
            <div className="version">
              <span />
              Versi {heroVersion} <i /> {hasAnyBinary ? 'Tersedia untuk diunduh' : 'PWA aktif · Installer menyusul'}
            </div>
            <h1>
              Blackmamer
              <br />
              <em>Music</em>
            </h1>
            <p>
              Putar YouTube, SoundCloud, dan koleksi lokalmu dalam satu aplikasi — tersedia untuk Android, Windows, dan
              iPhone (PWA &amp; IPA).
            </p>
            <div className="actions">
              {preferred ? (
                <button className="pill primary" onClick={() => show(preferred)}>
                  {preferred === 'pwa' ? (
                    <>
                      <Smartphone size={19} />
                      Pasang iPhone (PWA)
                    </>
                  ) : preferredResolved ? (
                    <>
                      <Download size={20} />
                      Download untuk {platforms[preferred].name}
                    </>
                  ) : (
                    <>
                      <Info size={19} />
                      Lihat versi {platforms[preferred].name}
                    </>
                  )}
                </button>
              ) : (
                <a className="pill primary" href="#platform">
                  <Download size={20} />
                  Pilih platform
                </a>
              )}
              {onIos ? (
                <button className="other" onClick={() => show('ios')}>
                  Atau pakai file IPA <ArrowUpRight size={17} />
                </button>
              ) : preferred ? (
                <a className="other" href="#platform">
                  Platform lain <ChevronDown size={17} />
                </a>
              ) : (
                <button className="other" onClick={() => show(guideStart, true)}>
                  Panduan <BookOpen size={17} />
                </button>
              )}
            </div>
          </div>
          <div className="art">
            <img src={record} width="1536" height="1024" alt="" />
            {demo.player}
          </div>
        </section>
        <section className="wrap platforms" id="platform">
          <div className="section-title">
            <h2>Pilih platform</h2>
            <button onClick={() => show(guideStart, true)}>
              <BookOpen size={17} />
              Panduan instalasi
              <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="cards">
            {devices.map((id) => {
              const data = platforms[id];
              const resolved = resolveDownload(id, catalog);
              const sizeText = resolved?.sizeLabel ?? data.size;
              const isRecommended = id === preferred || (!preferred && id === 'pwa');
              const tagText = id === preferred ? 'Perangkatmu' : data.highlight;
              return (
                <article className={isRecommended ? 'recommended' : ''} key={id}>
                  <div className="card-top">
                    <OS id={id} />
                    <span className={'extension' + (data.isPwa ? ' live' : '')}>{data.badge}</span>
                  </div>
                  <h3>
                    {data.name}
                    {tagText && (
                      <small>
                        <Check size={12} />
                        {tagText}
                      </small>
                    )}
                  </h3>
                  <p>
                    {data.requirements} <span>·</span> {sizeText}
                  </p>
                  <button className="card-download" onClick={() => show(id)}>
                    {data.isPwa ? (
                      <>
                        Pasang PWA <ArrowUpRight size={17} />
                      </>
                    ) : resolved ? (
                      <>
                        Download {data.format} <Download size={17} />
                      </>
                    ) : (
                      <>
                        Lihat Panduan <ArrowUpRight size={17} />
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>
          <div className="iphone-bar">
            <p>
              <strong>Pengguna iPhone?</strong> Kamu bisa pilih 2 cara gratis: <b>PWA</b> (paling mudah, tanpa PC, tanpa
              expired) atau <b>IPA</b> (sideload via Sideloadly / AltStore / SideStore, refresh 7 hari).
            </p>
            <div className="iphone-bar-actions">
              <button className="pill outline mini" onClick={() => show('pwa')}>
                Tutorial PWA
              </button>
              <button className="pill outline mini" onClick={() => show('ios')}>
                Tutorial IPA
              </button>
            </div>
          </div>
        </section>
        {demo.panel}
        <section className="wrap faq" id="faq">
          <div>
            <span className="eyebrow">FAQ</span>
            <h2>Pertanyaan umum</h2>
          </div>
          <div>
            {questions.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={20} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="wrap">
        <Logo />
        <span>© 2026 Blackmamer Studio</span>
        <a className="up" href="#download">
          Ke atas <ArrowUp size={16} />
        </a>
      </footer>
      {sheet && (
        <PackageDialog
          sheet={sheet}
          catalog={catalog}
          checking={checking}
          installPrompt={installPrompt}
          onInstallPwa={handleInstallPwa}
          select={(id, guide) => show(id, guide)}
          close={() => setSheet(null)}
        />
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
