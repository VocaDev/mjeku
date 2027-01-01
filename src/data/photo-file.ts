// The last check before a photo leaves the phone: what a camera or an editor writes beside the picture is taken out,
// first of all the location (EXIF), then the device, the time, comments, small previews and anything after the end of
// the picture. The picker on Android copies the location into the cropped picture, so cropping alone is not enough.
// Works on the bytes, so it is the same on every device and can be tested without one.

export const MAX_PHOTO_BYTES = 512 * 1024;

export type PhotoFile = { data: ArrayBuffer; mimeType: 'image/jpeg' | 'image/png' };

/** The same picture without anything beside it, or null when this is not a whole JPEG or PNG. */
export function cleanPhoto(data: ArrayBuffer): PhotoFile | null {
  const bytes = new Uint8Array(data);
  const jpeg = cleanJpeg(bytes);
  if (jpeg) return { data: join(jpeg), mimeType: 'image/jpeg' };
  const png = cleanPng(bytes);
  return png ? { data: join(png), mimeType: 'image/png' } : null;
}

function join(parts: Uint8Array[]): ArrayBuffer {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out.buffer;
}

const startsWith = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((letter, i) => bytes[at + i] === letter.charCodeAt(0));

/** Of the extra blocks only these three stay: the picture can't be drawn right without them. */
function drawsPicture(bytes: Uint8Array, marker: number, body: number): boolean {
  if (marker === 0xe0) return startsWith(bytes, body, 'JFIF\0');
  if (marker === 0xe2) return startsWith(bytes, body, 'ICC_PROFILE\0');
  if (marker === 0xee) return startsWith(bytes, body, 'Adobe');
  // The other APPn blocks (EXIF and XMP are APP1) and comments.
  return !(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe;
}

function cleanJpeg(bytes: Uint8Array): Uint8Array[] | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts = [bytes.subarray(0, 2)];
  let at = 2;
  let drawn = false;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    // A block may start with more than one 0xff.
    if (marker === 0xff) {
      at++;
      continue;
    }
    // The end. What follows (a second picture, a short film) is left out.
    if (marker === 0xd9) return drawn ? [...parts, bytes.subarray(at, at + 2)] : null;
    if (at + 3 >= bytes.length) return null;
    const length = (bytes[at + 2] << 8) | bytes[at + 3];
    let end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (marker === 0xda) {
      // The picture itself, up to the next marker: 0xff00 and the restart marks belong to it.
      drawn = true;
      while (end + 1 < bytes.length && (bytes[end] !== 0xff || bytes[end + 1] === 0 || (bytes[end + 1] >= 0xd0 && bytes[end + 1] <= 0xd7))) end++;
    }
    if (drawsPicture(bytes, marker, at + 4)) parts.push(bytes.subarray(at, end));
    at = end;
  }
  return null;
}

const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_KEPT = ['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP'];

function cleanPng(bytes: Uint8Array): Uint8Array[] | null {
  if (!PNG_START.every((byte, i) => bytes[i] === byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [bytes.subarray(0, 8)];
  let at = 8;
  // Each block: its length, its name, the content and a check sum.
  while (at + 12 <= bytes.length) {
    const end = at + 12 + view.getUint32(at);
    if (end > bytes.length) return null;
    const kind = PNG_KEPT.find((name) => startsWith(bytes, at + 4, name));
    if (kind) parts.push(bytes.subarray(at, end));
    if (kind === 'IEND') return parts;
    at = end;
  }
  return null;
}
