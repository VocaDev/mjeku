// Choosing a photo of a person from the phone: cropped to a square, small, and still only on this device.
import * as ImagePicker from 'expo-image-picker';

import type { PhotoUpload } from '@/data/api';
import { smallPhoto } from './smallPhoto';

/** `null`: closed without choosing. `unreadable`: not a picture this device can open. */
export async function pickPhoto(): Promise<PhotoUpload | 'unreadable' | null> {
  try {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8, exif: false,
    });
    return picked.canceled ? null : await smallPhoto(picked.assets[0].uri);
  } catch {
    return 'unreadable';
  }
}
