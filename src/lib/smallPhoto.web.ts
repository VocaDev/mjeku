// Browser version of smallPhoto.ts: the middle square, drawn small on a canvas. The browser's file picker has no crop step.
import type { PhotoUpload } from '@/data/api';

export const PHOTO_SIDE = 320;

export async function smallPhoto(uri: string): Promise<PhotoUpload> {
  const image = document.createElement('img');
  image.src = uri;
  await image.decode();
  const square = Math.min(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(square, PHOTO_SIDE);
  const pen = canvas.getContext('2d');
  if (!square || !pen) throw new Error('The photo was not read.');
  pen.imageSmoothingQuality = 'high';
  // Under a picture with see-through parts, which JPEG would turn black.
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, (image.naturalWidth - square) / 2, (image.naturalHeight - square) / 2, square, square, 0, 0, canvas.width, canvas.height);
  const file = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!file) throw new Error('The photo was not written.');
  return { data: await file.arrayBuffer(), uri: URL.createObjectURL(file) };
}
