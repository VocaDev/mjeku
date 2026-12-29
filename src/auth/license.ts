// Picking the licence of a pharmacy or doctor: a photo from the phone, or a PDF or image file.
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import { mimeOfName, validLicenseFile, type LicenseUpload } from '@/data/api';

export type PickedLicense = LicenseUpload & { uri: string };

export type LicenseProblem = 'too-big' | 'wrong-type' | 'unreadable';

export const LICENSE_PROBLEMS: Record<LicenseProblem, string> = {
  'too-big': 'Skedari është mbi 5 MB. Zgjidh një më të vogël.',
  'wrong-type': 'Zgjidh një PDF, ose një foto JPG apo PNG.',
  unreadable: 'Skedari nuk u lexua. Zgjidh një tjetër.',
};

/** `null`: the person closed the picker without choosing. */
export type PickResult = { ok: true; file: PickedLicense } | { ok: false; reason: LicenseProblem } | null;

const TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const MAX_BYTES = 5 * 1024 * 1024;

type Asset = { uri: string; name?: string | null; mimeType?: string | null; size?: number | null };

async function choose(from: 'photos' | 'files'): Promise<Asset | null> {
  if (from === 'photos') {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (picked.canceled) return null;
    const [asset] = picked.assets;
    return { uri: asset.uri, name: asset.fileName, mimeType: asset.mimeType, size: asset.fileSize };
  }
  const picked = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true });
  return picked.canceled ? null : picked.assets[0];
}

export async function pickLicense(from: 'photos' | 'files'): Promise<PickResult> {
  try {
    const asset = await choose(from);
    if (!asset) return null;
    const mimeType = asset.mimeType || mimeOfName(asset.name ?? asset.uri);
    if (!TYPES.includes(mimeType)) return { ok: false, reason: 'wrong-type' };
    if (asset.size && asset.size > MAX_BYTES) return { ok: false, reason: 'too-big' };
    const data = await (await fetch(asset.uri)).arrayBuffer();
    if (data.byteLength > MAX_BYTES) return { ok: false, reason: 'too-big' };
    const extension = mimeType === 'application/pdf' ? 'pdf' : mimeType === 'image/png' ? 'png' : 'jpg';
    const file = { name: asset.name || `licenca.${extension}`, mimeType, data, uri: asset.uri };
    return validLicenseFile(file) ? { ok: true, file } : { ok: false, reason: 'unreadable' };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
