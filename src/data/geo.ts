// Demo coordinates for the demo pharmacies and doctors, keyed by their id in demo.ts.
// They are places in Mitrovica (the city all demo addresses are in), placed near the street or
// neighbourhood of each demo address. Approximate on purpose: the people and businesses are invented.
//
// Supabase supplies the coordinates of confirmed providers as they are read.

export type Coords = { latitude: number; longitude: number };

/** Centre of Mitrovica (south bank, near the Ibar bridge). Where the app looks when the phone's position is unknown. */
export const CITY_CENTER: Coords = { latitude: 42.8914, longitude: 20.866 };

export const PHARMACY_COORDS: Record<string, Coords> = {
  ph1: { latitude: 42.8885, longitude: 20.8655 }, // Rr. Mbretëresha Teutë
  ph2: { latitude: 42.8921, longitude: 20.8765 }, // Rr. Adem Jashari
  ph3: { latitude: 42.8893, longitude: 20.8505 }, // Sheshi Minatori
  ph4: { latitude: 42.8735, longitude: 20.8705 }, // Tavnik
  ph5: { latitude: 42.921, longitude: 20.8585 }, // Kroi i Vitakut
};

export const DOCTOR_COORDS: Record<string, Coords> = {
  d1: { latitude: 42.896, longitude: 20.864 }, // Rr. Ismail Qemali
  d2: { latitude: 42.883, longitude: 20.87 }, // Rr. Fehmi Lladrovci
  d3: { latitude: 42.88, longitude: 20.878 }, // Rr. Skënderbeu
  d4: { latitude: 42.902, longitude: 20.84 }, // Rr. Ilir Konushevci
  d5: { latitude: 42.919, longitude: 20.87 }, // Rr. Shemsi Ahmeti
};

/** Points the pending demo registrations sent at signup. The admin confirms them before approving. */
export const SUGGESTED_COORDS: Record<string, Coords> = {
  ph6: { latitude: 42.8911, longitude: 20.8412 },
  ph7: { latitude: 42.8922, longitude: 20.8653 },
  ph8: { latitude: 42.8241, longitude: 20.9676 },
  d6: { latitude: 42.8851, longitude: 20.8598 },
  d7: { latitude: 42.8792, longitude: 20.8744 },
};

const liveCoords = new Map<string, Coords | undefined>();

export function clearLiveCoords() {
  liveCoords.clear();
}

export function rememberCoords(id: string, coords: Coords) {
  liveCoords.set(id, { ...coords });
}

/** An explicitly unlocated place must not pick up a seeded location. */
export function forgetCoords(id: string) {
  liveCoords.set(id, undefined);
}

/** Coordinates of a pharmacy or doctor when available. */
export function coordsOf(id: string): Coords | undefined {
  if (liveCoords.has(id) || process.env.EXPO_PUBLIC_DATA_SOURCE === 'supabase') return liveCoords.get(id);
  return PHARMACY_COORDS[id] ?? DOCTOR_COORDS[id];
}
