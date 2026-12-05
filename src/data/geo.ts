// Demo coordinates for the demo pharmacies and doctors, keyed by their id in demo.ts.
// They are places in Mitrovica (the city all demo addresses are in), placed near the street or
// neighbourhood of each demo address. Approximate on purpose: the people and businesses are invented.
//
// Kept apart from demo.ts so that file stays untouched. With Supabase every pharmacy and doctor row
// gets a PostGIS `location` column instead (docs/NEVOJAT-E-APLIKACIONIT.md, "Vendndodhja"), and this file goes away.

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

/** Coordinates of a demo pharmacy or doctor, or undefined (a place added later has none yet). */
export function coordsOf(id: string): Coords | undefined {
  return PHARMACY_COORDS[id] ?? DOCTOR_COORDS[id];
}
