// Small texts and rules that repeat on the patient's screens.
import { openStatus, opensLabel } from '@/components/hours';
import { distanceLabel } from '@/components/ui';
import type { Pharmacy } from '@/data/api';
import { distanceKm, type Coords } from '@/lib/location';

/** "asnjë barnatore s'e ka tani", "1 barnatore e ka", "5 barnatore e kanë" */
export const pharmaciesHaveIt = (n: number) =>
  n === 0 ? "asnjë barnatore s'e ka tani" : n === 1 ? '1 barnatore e ka' : `${n} barnatore e kanë`;

/**
 * Whether a pharmacy takes reservations now, and its hours in words. On duty it is open at any hour. Hours the app can't
 * read say nothing about being closed, like in the database.
 */
export function pharmacyNow(pharmacy: Pick<Pharmacy, 'hours' | 'onDuty'>, now: number): { open: boolean; hours: string; opens?: string } {
  const at = new Date(now);
  const status = openStatus(pharmacy.hours, at, pharmacy.onDuty);
  if (status.open || !status.known) return { open: true, hours: status.label === '24 orë' ? 'hapur 24 orë' : status.label };
  const opens = opensLabel(pharmacy.hours, at) ?? 'E mbyllur tani';
  return { open: false, hours: opens.charAt(0).toLowerCase() + opens.slice(1), opens };
}

/** "350 m, hapur deri 22:00" */
export const pharmacyLine = (pharmacy: Pharmacy, coords: Coords, now: number) =>
  [distanceLabel(distanceKm(coords, pharmacy)), pharmacyNow(pharmacy, now).hours].filter(Boolean).join(', ');
