export interface ParsedAudioTags {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  coverUrl?: string;
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length < 2) return '';
  const enc = bytes[0];
  const payload = bytes.subarray(1);
  try {
    if (enc === 1 || enc === 2) {
      const hasBom = payload.length >= 2 && payload[0] === 0xfe && payload[1] === 0xff;
      const decoder = new TextDecoder(enc === 2 || hasBom ? 'utf-16be' : 'utf-16le');
      return decoder.decode(payload).replace(/^\uFEFF/, '').replace(/\0+$/g, '').trim();
    }
    if (enc === 3) {
      return new TextDecoder('utf-8').decode(payload).replace(/\0+$/g, '').trim();
    }
    return new TextDecoder('latin1').decode(payload).replace(/\0+$/g, '').trim();
  } catch {
    return '';
  }
}

function parseApic(bytes: Uint8Array): string | undefined {
  if (bytes.length < 16) return undefined;
  const enc = bytes[0];
  let i = 1;
  // MIME string (null terminated)
  const mimeStart = i;
  while (i < bytes.length && bytes[i] !== 0) i++;
  const mime = new TextDecoder('latin1').decode(bytes.subarray(mimeStart, i)) || 'image/jpeg';
  i++; // skip null
  if (i >= bytes.length) return undefined;
  i++; // skip picture type byte
  // Skip description (single null for latin1/utf8, double null for utf16)
  if (enc === 1 || enc === 2) {
    while (i + 1 < bytes.length && !(bytes[i] === 0 && bytes[i + 1] === 0)) i += 2;
    i += 2;
  } else {
    while (i < bytes.length && bytes[i] !== 0) i++;
    i++;
  }
  if (i >= bytes.length) return undefined;
  const imgData = bytes.slice(i);
  if (imgData.byteLength < 64) return undefined;
  return URL.createObjectURL(new Blob([imgData], { type: mime.includes('/') ? mime : 'image/jpeg' }));
}

function readSyncsafe(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

/**
 * Lightweight zero-dependency ID3v2.3 / ID3v2.4 tag reader (title, artist, album,
 * genre, and embedded APIC cover art) — reads only the header slice (max 1.5 MB).
 */
export async function parseAudioTags(file: File): Promise<ParsedAudioTags> {
  const out: ParsedAudioTags = {};
  try {
    const headBuf = await file.slice(0, 10).arrayBuffer();
    if (headBuf.byteLength < 10) return out;
    const hv = new DataView(headBuf);
    if (hv.getUint8(0) !== 0x49 || hv.getUint8(1) !== 0x44 || hv.getUint8(2) !== 0x33) {
      return out; // Not ID3v2
    }
    const version = hv.getUint8(3);
    if (version !== 3 && version !== 4) return out;
    const tagSize = Math.min(readSyncsafe(hv, 6), 1_800_000);
    const bodyBuf = await file.slice(10, 10 + tagSize).arrayBuffer();
    const view = new DataView(bodyBuf);
    const u8 = new Uint8Array(bodyBuf);

    let pos = 0;
    while (pos + 10 < u8.length) {
      if (u8[pos] === 0) break;
      const frameId = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2], u8[pos + 3]);
      const frameSize = version === 4 ? readSyncsafe(view, pos + 4) : view.getUint32(pos + 4, false);
      pos += 10;
      if (frameSize <= 0 || pos + frameSize > u8.length) break;
      const data = u8.subarray(pos, pos + frameSize);
      if (frameId === 'TIT2') out.title = decodeTextFrame(data) || out.title;
      else if (frameId === 'TPE1') out.artist = decodeTextFrame(data) || out.artist;
      else if (frameId === 'TALB') out.album = decodeTextFrame(data) || out.album;
      else if (frameId === 'TCON') out.genre = decodeTextFrame(data).replace(/^\(\d+\)/, '').trim() || out.genre;
      else if (frameId === 'APIC' && !out.coverUrl) out.coverUrl = parseApic(data);
      pos += frameSize;
    }
  } catch {
    // Ignore malformed tags and fall back to filename
  }
  return out;
}
