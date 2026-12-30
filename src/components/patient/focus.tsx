// "Tani" for a patient: the one thing to do now. The home shows it as its block, "Të miat" as its first band.
import { router } from 'expo-router';

import { visitorLine } from '@/components/doctors/day';
import { distanceLabel, NowBlock, shortPharmacy, ticketState } from '@/components/ui';
import { startOfDay, type AppointmentDetail, type PatientRequest, type ReservationDetail } from '@/data/api';
import { hhmm, timeLeft } from '@/lib/format';
import { distanceKm, sortByDistance, type Coords } from '@/lib/location';
import { call, directions } from '@/lib/native';

import { pharmacyLine, pharmacyNow } from './words';

export type Focus =
  | { kind: 'ready'; reservation: ReservationDetail }
  | { kind: 'reply'; request: PatientRequest }
  | { kind: 'visit'; visit: AppointmentDetail };

export const openTicket = (id: string) => router.push({ pathname: '/patient/reservation/[id]', params: { id } });
export const openMedicinePage = (id: string) => router.push({ pathname: '/patient/medicine/[id]', params: { id } });

/** Reservations that still wait for something, also from the pharmacy. A confirmed one that ran out is not among them. */
export const openReservations = (reservations: ReservationDetail[], now: number) => reservations.filter((r) => {
  const state = ticketState(r, now);
  return state === 'waiting' || state === 'ready' || state === 'last';
});

/** A medicine to pick up, then an answer to a question, then today's appointment. At most one, and often none. */
export function findFocus(open: ReservationDetail[], requests: PatientRequest[], visits: AppointmentDetail[], now: number): Focus | undefined {
  const [ready] = open.filter((r) => r.status === 'confirmed').sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity));
  if (ready) return { kind: 'ready', reservation: ready };
  // Once it is reserved, the answer has done its job.
  const request = requests.find((q) => q.status === 'open' && q.haveIt.length > 0 && !open.some((r) => r.medId === q.medId));
  if (request) return { kind: 'reply', request };
  const today = startOfDay(now);
  const [visit] = visits
    .filter((a) => a.status === 'booked' && startOfDay(a.start) === today && a.start + (a.minutes ?? 30) * 60_000 > now)
    .sort((a, b) => a.start - b.start);
  return visit ? { kind: 'visit', visit } : undefined;
}

export function FocusBlock({ focus, coords, now }: { focus: Focus; coords: Coords; now: number }) {
  if (focus.kind === 'ready') {
    const { id, medicine, pharmacy, expiresAt } = focus.reservation;
    const last = ticketState(focus.reservation, now) === 'last';
    return (
      <NowBlock title="Bari yt është gati" form={medicine.form}
        lines={[
          `${medicine.name} ${medicine.strength}`,
          `${pharmacy.name}, ${distanceLabel(distanceKm(coords, pharmacy))}`,
          expiresAt ? `Merre deri në ${hhmm(expiresAt)}${last ? `, edhe ${timeLeft(expiresAt - now)}` : ''}` : null,
        ]}
        action={{ label: 'Trego kodin', onPress: () => openTicket(id) }} />
    );
  }
  if (focus.kind === 'reply') {
    const { medicine, haveIt } = focus.request;
    // The nearest one that is open now: a closed one takes no reservations.
    const near = sortByDistance(haveIt, coords, (pharmacy) => pharmacy);
    const opened = near.find((pharmacy) => pharmacyNow(pharmacy, now).open);
    const nearest = opened ?? near[0];
    return (
      <NowBlock title={haveIt.length === 1 ? `${nearest.name} e\u00a0ka` : `${haveIt.length} barnatore e\u00a0kanë`} form={medicine.form}
        lines={[
          `${medicine.name} ${medicine.strength}`,
          `${haveIt.length === 1 ? '' : `Më e afërta: ${nearest.name}, `}${pharmacyLine(nearest, coords, now)}`,
        ]}
        action={opened ? {
          label: `Rezervo te ${shortPharmacy(nearest.name)}`,
          onPress: () => router.push({ pathname: '/patient/reserve', params: { medId: medicine.id, pharmacyId: nearest.id } }),
        } : { label: 'Shiko barnatoret', onPress: () => openMedicinePage(medicine.id) }} />
    );
  }
  const { start, doctor } = focus.visit;
  const visitor = visitorLine(focus.visit);
  return (
    <NowBlock title={start <= now ? (visitor ? 'Termini është tani' : 'Termini yt është tani') : `Termini në ${hhmm(start)}`}
      lines={[visitor, `${doctor.name}, ${doctor.specialty.toLowerCase()}`, `${doctor.clinic}, ${distanceLabel(distanceKm(coords, doctor))}`]}
      action={{ label: 'Rruga', icon: { ios: 'arrow.triangle.turn.up.right.diamond', md: 'directions' }, onPress: () => directions(doctor.clinic, doctor.address) }}
      secondary={{ label: 'Telefono', icon: { ios: 'phone', md: 'call' }, onPress: () => call(doctor.phone) }} />
  );
}
