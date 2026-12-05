// Distances and sorting by distance. Pure functions, no React and no native modules, so a plain
// script can test them. The permission and the phone's position live in useLocation.ts.
//
// Today the app computes the distance itself. With Supabase the backend returns it
// (PostGIS `nearby_pharmacies()`, see docs/NEVOJAT-E-APLIKACIONIT.md) and `distanceKm` disappears.
import { CITY_CENTER, coordsOf, type Coords } from '../data/geo';

export type { Coords };
export { CITY_CENTER };

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Straight-line distance between two points in km (haversine). */
export function haversineKm(a: Coords, b: Coords): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Something with an id in geo.ts and the fixed demo distance as a fallback (a pharmacy or a doctor). */
export type Place = { id: string; km: number };

/** Distance from `from` to a place. A place without coordinates keeps its demo `km`. */
export function distanceKm(from: Coords, place: Place): number {
  const at = coordsOf(place.id);
  return at ? haversineKm(from, at) : place.km;
}

/** A copy of the items, nearest first. `place` says where the item's id and demo km are. */
export function sortByDistance<T>(items: readonly T[], from: Coords, place: (item: T) => Place): T[] {
  return items
    .map((item) => ({ item, d: distanceKm(from, place(item)) }))
    .sort((a, b) => a.d - b.d)
    .map((x) => x.item);
}
