import { FenError } from './errors';

const png = [0x89, 0x50, 0x4e, 0x47];
const jpeg = [0xff, 0xd8, 0xff];
const starts = (bytes: Uint8Array, signature: number[]) => signature.every((byte, i) => bytes[i] === byte);

export async function fileKind(file: Blob): Promise<'image/png' | 'image/jpeg' | 'application/pdf' | null> {
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (starts(bytes, png)) return 'image/png';
  if (starts(bytes, jpeg)) return 'image/jpeg';
  return starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) ? 'application/pdf' : null;
}

/** Redraws a picture as a JPEG of at most 1 MB. Location and camera details inside the original are left behind. */
export async function preparePhoto(file: Blob, { edge = 1280, square = false } = {}): Promise<Blob> {
  const kind = await fileKind(file);
  // The app's picker shrinks a photo before its 12 MB check. A browser hands over the original, so the limits here are higher.
  if (file.size > 20 * 1024 * 1024 || (kind !== 'image/png' && kind !== 'image/jpeg')) throw new FenError('PHOTO_INVALID');
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new FenError('PHOTO_INVALID');
  }
  if (image.width * image.height > 50_000_000) {
    image.close();
    throw new FenError('PHOTO_INVALID');
  }
  const side = Math.min(image.width, image.height);
  const [sx, sy, sw, sh] = square
    ? [(image.width - side) / 2, (image.height - side) / 2, side, side]
    : [0, 0, image.width, image.height];
  try {
    for (const [scale, quality] of [[1, 0.8], [1, 0.65], [0.75, 0.65], [0.5, 0.6]] as const) {
      const ratio = Math.min(1, (edge * scale) / Math.max(sw, sh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sw * ratio));
      canvas.height = Math.max(1, Math.round(sh * ratio));
      const context = canvas.getContext('2d');
      if (!context) break;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
      if (blob && blob.size <= 1024 * 1024) return blob;
    }
  } finally {
    image.close();
  }
  throw new FenError('PHOTO_INVALID');
}

export const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new FenError('PHOTO_INVALID'));
    reader.readAsDataURL(blob);
  });
