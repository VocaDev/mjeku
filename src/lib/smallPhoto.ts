// Makes a chosen photo small enough to send. On the phone `expo-image` reads it at the small size and writes it out again;
// the browser version is smallPhoto.web.ts. The picture is already square: the picker crops it (see pickPhoto.ts).
// What is written beside the picture, like the location, is taken out in src/data/photo-file.ts.
import { Image } from 'expo-image';

import type { PhotoUpload } from '@/data/api';

/** The largest place it is shown is 96 points, so 320 pixels are enough on every screen. */
export const PHOTO_SIDE = 320;

export async function smallPhoto(uri: string): Promise<PhotoUpload> {
  const image = await Image.loadAsync({ uri }, { maxWidth: PHOTO_SIDE, maxHeight: PHOTO_SIDE });
  // The picture can only be written to the image cache, under a name of our own, and read from there.
  const key = `mjeku-photo-${Date.now()}`;
  try {
    await Image.writeToCacheAsync(image, key);
  } finally {
    image.release();
  }
  const path = await Image.getCachePathAsync(key);
  if (!path) throw new Error('The small photo was not written.');
  const file = path.startsWith('file:') ? path : `file://${path}`;
  return { data: await (await fetch(file)).arrayBuffer(), uri: file };
}
