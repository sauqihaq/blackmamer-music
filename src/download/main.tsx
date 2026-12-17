import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  Info,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../data/defaultCatalog';
import { detectPlatform, devices, downloadLink, platforms, type Platform, webPlayer } from './platforms';
import { useDemo } from './Demo';
import record from './record.webp';
import './style.css';

const preferred = detectPlatform();
const preview = !devices.some((id) => downloadLink(id));
const guideStart = preferred ?? 'android';
const questions = [
  [
    'Versi mana yang cocok untuk perangkatku?',
    'Pilih APK untuk Android ARM64, EXE untuk Windows x64, atau IPA untuk iPhone. Di macOS, Linux, dan perangkat lain, kamu bisa langsung memakai Web Player.',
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
    'Kenapa file IPA tidak bisa langsung dipasang?',
    platforms.ios.note +
      ' Gunakan Web Player kalau kamu belum punya sertifikat Apple untuk menandatangani aplikasi.',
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
      {id === 'ios' && (
        <path d="M21.5 1.3c.2 2.2-.7 4.1-1.8 5.4-1.2 1.4-3.2 2.5-5.1 2.3-.3-1.9.7-4 1.9-5.3 1.3-1.4 3.4-2.3 5-2.4Zm6.3 21.6c-.6 1.9-1.4 3.3-2.5 4.9-1.4 2-2.8 3.3-4.6 3.2-1.8 0-2.4-1.1-4.9-1.1-2.4 0-3.3 1.1-4.9 1.1-1.8.1-3.1-1.4-4.5-3.3C2.7 22.4 2 15.6 4.9 12.1A7.6 7.6 0 0 1 11 9c1.9 0 3.6 1.2 5 1.2 1.3 0 3.5-1.5 5.8-1.4a7.2 7.2 0 0 1 5.9 3.2c-5 2.9-4.3 9.1.1 10.9Z" />
      )}
    </svg>
  );
}

function WebLink() {
  return (
    <a className="pill outline web" href={webPlayer}>
      Web Player <ArrowUpRight size={17} />
    </a>
  );
}

type Sheet = { id: Platform; guide: boolean };
function PackageDialog({
  sheet,
  close,
  select,
}: {
  sheet: Sheet;
  close: () => void;
  select: (id: Platform) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { id, guide } = sheet;
  const info = platforms[id];
  const link = downloadLink(id);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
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
              <button key={device} aria-pressed={id === device} onClick={() => select(device)}>
                {platforms[device].name}
              </button>
            ))}
          </div>
        )}
        <div className="spec">
          <OS id={id} />
          <div>
            <b>{info.requirements}</b>
            <small>
              v{APP_VERSION} &nbsp;·&nbsp; {info.format} &nbsp;·&nbsp; {info.size}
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
        {link ? (
          <a className="pill primary action" download={info.file} href={link}>
            <Download size={18} />
            Download {info.format} · {info.size}
          </a>
        ) : (
          <div className="release-info">
            <p>File {info.format} belum dirilis untuk publik. Kamu bisa mendengarkan musik lewat browser.</p>
            <WebLink />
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
  const show = (id: Platform, guide = false) => {
    setSheet({ id, guide });
    setMenu(false);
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
              Versi {APP_VERSION} <i /> {preview ? 'Pratinjau sebelum rilis' : 'Edisi uji coba'}
            </div>
            <h1>
              Blackmamer
              <br />
              <em>Music</em>
            </h1>
            <p>Putar YouTube, SoundCloud, dan koleksi lokalmu dalam satu aplikasi dengan equalizer 5 band.</p>
            <div className="actions">
              {preferred ? (
                <button className="pill primary" onClick={() => show(preferred)}>
                  {downloadLink(preferred) ? (
                    <>
                      <Download size={20} />
                      Download untuk
                    </>
                  ) : (
                    <>
                      <Info size={19} />
                      Lihat versi
                    </>
                  )}{' '}
                  {platforms[preferred].name}
                </button>
              ) : (
                <a className="pill primary" href="#platform">
                  <Download size={20} />
                  Pilih platform
                </a>
              )}
              {preferred ? (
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
              return (
                <article className={id === preferred ? 'recommended' : ''} key={id}>
                  <div className="card-top">
                    <OS id={id} />
                    <span className="extension">.{data.format.toLowerCase()}</span>
                  </div>
                  <h3>
                    {data.name}
                    {id === preferred && (
                      <small>
                        <Check size={12} />
                        Perangkatmu
                      </small>
                    )}
                  </h3>
                  <p>
                    {data.requirements} <span>·</span> {data.size}
                  </p>
                  <button className="card-download" onClick={() => show(id)}>
                    {downloadLink(id) ? (
                      <>
                        Download {data.format} <Download size={17} />
                      </>
                    ) : (
                      <>
                        Detail {data.format} <ArrowUpRight size={17} />
                      </>
                    )}
                  </button>
                </article>
              );
            })}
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
      {sheet && <PackageDialog sheet={sheet} select={(id) => show(id, true)} close={() => setSheet(null)} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
