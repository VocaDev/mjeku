// Coordinates as people in Kosovo type them: a decimal comma counts like a point, and only a spot inside Kosovo is
// accepted. No React and no React Native here, so plain node can test it.
import type { Coords } from '@/data/geo';

const KOSOVO = { south: 41.85, north: 43.27, west: 20.01, east: 21.8 };

export const inKosovo = (lat: number, lng: number) =>
  lat >= KOSOVO.south && lat <= KOSOVO.north && lng >= KOSOVO.west && lng <= KOSOVO.east;

/** "42,8914" or "42.8914". */
export function parseCoordinate(text: string): number | undefined {
  const clean = text.trim().replace(',', '.');
  return /^\d{1,3}(\.\d+)?$/.test(clean) ? Number(clean) : undefined;
}

/** Both numbers pasted into one field, as map apps copy them: "42.8914, 20.866" or "42,8914; 20,8660". */
export function parsePair(text: string): [string, string] | undefined {
  const pair = /^\s*(\d{1,3}[.,]\d+)(?:\s*;\s*|\s*,\s*|\s+)(\d{1,3}[.,]\d+)\s*$/.exec(text);
  return pair ? [pair[1], pair[2]] : undefined;
}

export type CoordsCheck =
  | { ok: true; coords: Coords | undefined }
  | { ok: false; latitude?: string; longitude?: string };

/** Both fields empty is fine (the place is added later); otherwise both numbers, inside Kosovo. */
export function checkCoords(latitude: string, longitude: string): CoordsCheck {
  if (!latitude.trim() && !longitude.trim()) return { ok: true, coords: undefined };
  const lat = parseCoordinate(latitude);
  const lng = parseCoordinate(longitude);
  if (lat === undefined || lng === undefined) {
    return {
      ok: false,
      latitude: lat === undefined ? 'Shkruani gjerësinë, p.sh. 42,8914.' : undefined,
      longitude: lng === undefined ? 'Shkruani gjatësinë, p.sh. 20,8660.' : undefined,
    };
  }
  if (!inKosovo(lat, lng)) {
    return { ok: false, longitude: 'Ky vend nuk është në Kosovë. Kontrolloni që numrat të mos jenë ndërruar.' };
  }
  return { ok: true, coords: { latitude: lat, longitude: lng } };
}
