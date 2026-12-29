// The rules of the pharmacy's screens, without React, so plain node can test them (tests/pharmacy.test.mjs).
import { ANSWER_MS, type PharmacyRequest, type ReservationDetail } from '@/data/data-contract';
import { hhmm } from '@/lib/format';

export const requestKey = (id: string) => 'pharmacy-request:' + id;
export const reservationKey = (id: string) => 'pharmacy-reservation:' + id;
export const stockKey = (medId: string) => 'pharmacy-stock:' + medId;

const MIN = 60_000;
/** A new reservation with less time than this to answer goes before everything else. */
const ANSWER_SOON_MS = 20 * MIN;
/** A box held for less than this is about to expire. */
export const EXPIRES_SOON_MS = 15 * MIN;

export const byOldest = (a: { createdAt: number }, b: { createdAt: number }) => a.createdAt - b.createdAt;
export const byExpiry = (a: ReservationDetail, b: ReservationDetail) =>
  (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) || byOldest(a, b);
export const byClosed = (a: ReservationDetail, b: ReservationDetail) =>
  (b.closedAt ?? b.createdAt) - (a.closedAt ?? a.createdAt);

/** Until when a new reservation can be answered. Then it closes by itself. */
export const answerBy = (r: { createdAt: number }) => r.createdAt + ANSWER_MS;
export const answerSoon = (r: { createdAt: number }, now: number) => answerBy(r) - now < ANSWER_SOON_MS;

/** "500 mg", "20 tableta" and "Liridon K." stay on one line, also with large text. */
export const together = (text: string) => text.replace(/(\d) (?=\p{L})| (?=\p{Lu}\.)/gu, '$1\u00a0');

/** After a change to the stock whose answer never came: what the person needs before deciding whether to do it again. */
export function stockUnsure(before: number | undefined, now: number | undefined): string {
  const lost = 'Lidhja u ndërpre dhe nuk dihet nëse u ruajt.';
  if (now === undefined) return `${lost} Kontrollo stokun para se ta provosh përsëri.`;
  return `${lost} ${before === undefined ? 'Tani' : `Para kësaj ishin ${before} kuti, tani`} në sistem janë ${now} kuti.`;
}

/** One thing that waits for an answer: a question ("A e keni?") or a new reservation. */
export type Task =
  | { kind: 'question'; key: string; createdAt: number; request: PharmacyRequest }
  | { kind: 'reservation'; key: string; createdAt: number; reservation: ReservationDetail };

/** What waits, the most urgent first: reservations about to close by themselves, then whoever has waited longest. */
export function pharmacyQueue(requests: PharmacyRequest[], reservations: ReservationDetail[], now: number): Task[] {
  const tasks: Task[] = [
    ...requests.filter((r) => !r.myAnswer)
      .map((request) => ({ kind: 'question' as const, key: requestKey(request.id), createdAt: request.createdAt, request })),
    ...reservations.filter((r) => r.status === 'pending' && answerBy(r) > now)
      .map((r) => ({ kind: 'reservation' as const, key: reservationKey(r.id), createdAt: r.createdAt, reservation: r })),
  ];
  const urgent = (task: Task) => (task.kind === 'reservation' && answerSoon(task, now) ? 0 : 1);
  return tasks.sort((a, b) => urgent(a) - urgent(b) || byOldest(a, b));
}

/** Why a reservation can't be handed over, or nothing when it can. */
export function handoverProblem(r: ReservationDetail | null, pharmacyId: string, now: number): string | undefined {
  if (!r) return 'Ky rezervim nuk është te barnatorja jote.';
  if (r.pharmacyId !== pharmacyId) return `Ky rezervim është te ${r.pharmacy.name}.`;
  const at = r.closedAt === undefined ? '' : ` në ${hhmm(r.closedAt)}`;
  switch (r.status) {
    case 'pending': return 'Ky rezervim nuk është konfirmuar ende. Konfirmoje te Rezervimet.';
    case 'picked': return `Ky bar është dorëzuar tashmë${at}.`;
    case 'cancelled': return `Ky rezervim u anulua${at}.`;
    case 'rejected': return `Ky rezervim u refuzua${at}.`;
    case 'unanswered': return 'Ky rezervim u mbyll pa përgjigje. Pacienti duhet ta bëjë përsëri.';
    case 'expired': return `Ky rezervim skadoi${at}. Pacienti duhet ta bëjë përsëri.`;
    case 'confirmed':
      return r.expiresAt !== undefined && r.expiresAt <= now
        ? `Ky rezervim skadoi në ${hhmm(r.expiresAt)}. Pacienti duhet ta bëjë përsëri.` : undefined;
  }
}

// ---------- opening hours ----------

/** Minutes after midnight, or open all day. */
export type OpeningHours = { allDay: boolean; from: number; to: number };

const RANGE = /^([01]\d|2[0-3]):([0-5]\d)–([01]\d|2[0-3]):([0-5]\d)$/;
export const ALL_DAY = '24 orë';

/** Reads the two forms the server understands. Anything else is text it can't use to say "e hapur". */
export function parseHours(text: string): OpeningHours | undefined {
  if (text === ALL_DAY) return { allDay: true, from: 8 * 60, to: 20 * 60 };
  const range = RANGE.exec(text)?.slice(1).map(Number);
  return range && { allDay: false, from: range[0] * 60 + range[1], to: range[2] * 60 + range[3] };
}

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Exactly what `openStatus` and the database read: "08:00–22:00" with an en dash, or "24 orë". */
export const hoursText = ({ allDay, from, to }: OpeningHours) => (allDay ? ALL_DAY : `${clock(from)}–${clock(to)}`);

const DAY = 24 * 60;
/** Half an hour earlier or later, on the half hour, round the clock. */
export function shiftTime(minutes: number, direction: 1 | -1): number {
  const next = direction > 0 ? Math.floor(minutes / 30) * 30 + 30 : Math.ceil(minutes / 30) * 30 - 30;
  return (next + DAY) % DAY;
}

/** At least six digits, with the usual signs around them: "028 000 101", "+383 44 000 000". */
export const validPhone = (text: string) =>
  /^\+?[\d\s()/-]+$/.test(text) && text.replace(/\D/g, '').length >= 6 && text.length <= 40;
