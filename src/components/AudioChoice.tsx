import { useRef, useState } from 'react';
import { Cloud, Headphones, Music2, X } from 'lucide-react';
import { isValidSoundCloudUrl } from '../utils/format';
import { usePlayer } from '../context/PlayerContext';

export function AudioChoice({ videoId, title }: { videoId: string; title: string }) {
  const { addSoundCloudUrl, importLocalFiles } = usePlayer();
  const dialog = useRef<HTMLDialogElement>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return <>
    <button type="button" onClick={() => dialog.current?.showModal()}
      className="glass-card inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold text-white">
      <Headphones size={16}/> Audio layar mati
    </button>
    <dialog ref={dialog} aria-label="Audio layar mati"
      className="m-auto w-[min(92vw,390px)] rounded-3xl border border-white/15 bg-[#131b1c] p-5 text-white shadow-2xl backdrop:bg-black/65">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Audio layar mati</h2>
        <button type="button" aria-label="Tutup" className="rounded-full bg-white/10 p-2" onClick={() => dialog.current?.close()}><X size={16}/></button>
      </div>
      <p className="line-clamp-2 text-sm font-semibold">{title}</p>
      <p className="mb-4 mt-2 text-sm leading-5 text-white/75">
        Video ini perlu layar aktif. Pilih rekaman lagu yang sama untuk memutarnya saat layar mati.
      </p>
      <label className="relative flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full bg-white px-3 py-3 text-sm font-bold text-black focus-within:ring-2">
        <Music2 size={16}/> Pilih file audio
        <input type="file" aria-label="Pilih file audio" accept="audio/*" disabled={busy} className="absolute inset-0 w-full cursor-pointer opacity-0"
          onChange={event => {
            const files = event.target.files;
            if (!files?.length) return;
            importLocalFiles(files, videoId);
            dialog.current?.close();
          }}/>
      </label>
      <div className="my-4 border-t border-white/15"/>
      <form onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        if (!isValidSoundCloudUrl(link.trim())) return setError('Masukkan link lagu SoundCloud yang valid.');
        setBusy(true);
        setError('');
        try {
          await addSoundCloudUrl(link.trim(), true, videoId);
          dialog.current?.close();
        } catch {
          setError('Lagu gagal dibuka. Cek link dan coba lagi.');
        } finally { setBusy(false); }
      }}>
        <label className="text-xs font-semibold" htmlFor="audio-alternative">Atau pakai link SoundCloud</label>
        <input id="audio-alternative" value={link} type="url" required placeholder="https://soundcloud.com/…"
          className="mt-2 w-full rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-base"
          onChange={event => setLink(event.target.value)}/>
        <p className="my-3 text-xs leading-5 text-white/70">Pilihan ini diingat di perangkat ini. Lagu SoundCloud publik juga bisa dicari pengguna lain.</p>
        {error && <p role="alert" className="mb-2 text-xs text-red-300">{error}</p>}
        <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-full bg-white/10 py-3 text-sm font-semibold disabled:opacity-60">
          <Cloud size={16} className="text-orange-400"/> {busy ? 'Memuat…' : 'Simpan dan putar'}
        </button>
      </form>
    </dialog>
  </>;
}
