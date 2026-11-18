// In-memory demo data + rules shared by all roles.
// Everything here is fictional demo data. It resets on reload; Supabase replaces it later.
// Only src/data/api.ts imports this file: screens go through api.ts.

export type Medicine = {
  id: string;
  name: string;
  strength: string;
  form: string;
  rx: boolean;
  aliases: string[];
};

export type Pharmacy = {
  id: string;
  name: string;
  address: string;
  km: number;
  hours: string;
  onDuty: boolean;
  phone: string;
};

export type Doctor = {
  id: string;
  name: string;
  specialty: string;
  clinic: string;
  address: string;
  phone: string;
  km: number;
  price: number;
  rating: number;
};

/**
 * Medicine reservation, as agreed in docs/PROPOZIMI-001.md (section 3):
 * pending -> confirmed (the pharmacy confirms and one box is held for 2 hours) -> picked (handed over with the code).
 * Or: rejected by the pharmacy, cancelled by the patient before handover, or expired after 2 hours without pickup.
 */
export type ReservationStatus = 'pending' | 'confirmed' | 'picked' | 'rejected' | 'cancelled' | 'expired';
export type Reservation = {
  id: string;
  code: string;
  medId: string;
  pharmacyId: string;
  patientId: string;
  patientName: string;
  forWhom: 'self' | 'other';
  status: ReservationStatus;
  createdAt: number;
  /** Set when the pharmacy confirms. The box is held until expiresAt. */
  confirmedAt?: number;
  expiresAt?: number;
  /** When it was picked up, rejected, cancelled or expired. */
  closedAt?: number;
};

export const isOpenReservation = (r: Reservation) => r.status === 'pending' || r.status === 'confirmed';

export type MedRequest = {
  id: string;
  medId: string;
  patientId: string;
  patientName: string;
  km: number;
  createdAt: number;
  /** pharmacyId -> answer */
  answers: Record<string, 'has' | 'no'>;
  status: 'open' | 'closed';
};

export type AppointmentStatus = 'booked' | 'arrived' | 'done' | 'noshow' | 'cancelled';
export type Appointment = {
  id: string;
  doctorId: string;
  patientId: string;
  patientName: string;
  start: number;
  reason: string;
  status: AppointmentStatus;
};

export type State = {
  medicines: Medicine[];
  pharmacies: Pharmacy[];
  doctors: Doctor[];
  /** pharmacyId -> medId -> boxes in stock */
  stock: Record<string, Record<string, number>>;
  reservations: Reservation[];
  requests: MedRequest[];
  appointments: Appointment[];
};

// ---------- seed ----------

const MIN = 60_000;
const HOUR = 60 * MIN;

/** How long a confirmed reservation holds the box. */
export const HOLD_MS = 2 * HOUR;

export function startOfDay(t = Date.now()) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const at = (dayOffset: number, h: number, m = 0) => startOfDay() + dayOffset * 24 * HOUR + h * HOUR + m * MIN;

const medicines: Medicine[] = [
  { id: 'm1', name: 'Paracetamol', strength: '500 mg', form: '20 tableta', rx: false, aliases: ['panadol', 'ethe', 'temperaturë'] },
  { id: 'm2', name: 'Ibuprofen', strength: '400 mg', form: '30 tableta', rx: false, aliases: ['brufen', 'nurofen'] },
  { id: 'm3', name: 'Amoksicilinë', strength: '500 mg', form: '16 kapsula', rx: true, aliases: ['amoxicillin', 'antibiotik'] },
  { id: 'm4', name: 'Augmentin', strength: '1 g', form: '14 tableta', rx: true, aliases: ['amoksiklav', 'antibiotik'] },
  { id: 'm5', name: 'Ventolin', strength: '100 mcg', form: 'inhalator', rx: true, aliases: ['salbutamol', 'astma'] },
  { id: 'm6', name: 'Euthyrox', strength: '50 mcg', form: '100 tableta', rx: true, aliases: ['levotiroksinë', 'tiroide'] },
  { id: 'm7', name: 'Concor', strength: '5 mg', form: '30 tableta', rx: true, aliases: ['bisoprolol', 'tension'] },
  { id: 'm8', name: 'Aspirin', strength: '100 mg', form: '30 tableta', rx: false, aliases: ['acetilsalicilik'] },
  { id: 'm9', name: 'Omeprazol', strength: '20 mg', form: '28 kapsula', rx: false, aliases: ['stomak', 'acid'] },
  { id: 'm10', name: 'Insulinë Lantus', strength: '100 IU/ml', form: 'stilolaps', rx: true, aliases: ['glargin', 'diabet'] },
];

const pharmacies: Pharmacy[] = [
  { id: 'ph1', name: 'Barnatorja Qendra', address: 'Rr. Mbretëresha Teutë 12', km: 0.4, hours: '07:30–22:00', onDuty: true, phone: '028 000 101' },
  { id: 'ph2', name: 'Barnatorja Ibri', address: 'Rr. Adem Jashari 3', km: 0.9, hours: '08:00–20:00', onDuty: false, phone: '028 000 102' },
  { id: 'ph3', name: 'Barnatorja Shëndeti', address: 'Sheshi Minatori 5', km: 1.3, hours: '08:00–21:00', onDuty: false, phone: '028 000 103' },
  { id: 'ph4', name: 'Barnatorja Tavnik', address: 'Rr. Xhevdet Ahmeti 9', km: 2.1, hours: '24 orë', onDuty: true, phone: '028 000 104' },
  { id: 'ph5', name: 'Barnatorja Kroi', address: 'Rr. Bislim Bajgora 20', km: 3.4, hours: '08:00–19:00', onDuty: false, phone: '028 000 105' },
];

const doctors: Doctor[] = [
  { id: 'd1', name: 'Dr. Arta Krasniqi', specialty: 'Mjeke familjare', clinic: 'Ordinanca Krasniqi', address: 'Rr. Ismail Qemali 4', phone: '028 000 201', km: 0.6, price: 15, rating: 4.8 },
  { id: 'd2', name: 'Dr. Blerim Hoxha', specialty: 'Kardiolog', clinic: 'Klinika Zemra', address: 'Rr. Fehmi Lladrovci 7', phone: '028 000 202', km: 1.1, price: 30, rating: 4.7 },
  { id: 'd3', name: 'Dr. Vjosa Berisha', specialty: 'Pediatre', clinic: 'Pediatria Fëmija', address: 'Rr. Skënderbeu 15', phone: '028 000 203', km: 1.8, price: 20, rating: 4.9 },
  { id: 'd4', name: 'Dr. Ilir Gashi', specialty: 'Dermatolog', clinic: 'Derma Plus', address: 'Rr. Ilir Konushevci 2', phone: '028 000 204', km: 2.5, price: 25, rating: 4.5 },
  { id: 'd5', name: 'Dr. Fjolla Rexhepi', specialty: 'Gjinekologe', clinic: 'Klinika Nëna', address: 'Rr. Shemsi Ahmeti 11', phone: '028 000 205', km: 3.0, price: 25, rating: 4.6 },
];

// m6 (Euthyrox) and m10 (Lantus) are out of stock everywhere, to show the "Po kërkoj këtë bar" flow.
const stock: State['stock'] = {
  ph1: { m1: 40, m2: 25, m3: 6, m4: 0, m5: 2, m6: 0, m7: 11, m8: 30, m9: 14, m10: 0 },
  ph2: { m1: 18, m2: 0, m3: 3, m4: 4, m5: 0, m6: 0, m7: 5, m8: 12, m9: 0, m10: 0 },
  ph3: { m1: 22, m2: 9, m3: 0, m4: 7, m5: 5, m6: 0, m7: 0, m8: 8, m9: 6, m10: 0 },
  ph4: { m1: 60, m2: 31, m3: 9, m4: 2, m5: 1, m6: 0, m7: 3, m8: 20, m9: 10, m10: 0 },
  ph5: { m1: 15, m2: 12, m3: 0, m4: 0, m5: 0, m6: 0, m7: 7, m8: 0, m9: 4, m10: 0 },
};

const now = Date.now();

const seed: State = {
  medicines,
  pharmacies,
  doctors,
  stock,
  reservations: [
    { id: 'r-s1', code: '3815', medId: 'm2', pharmacyId: 'ph1', patientId: 'p-x1', patientName: 'Liridon K.', forWhom: 'self', status: 'pending', createdAt: now - 12 * MIN },
    { id: 'r-s2', code: '6602', medId: 'm7', pharmacyId: 'ph1', patientId: 'p-x2', patientName: 'Mimoza B.', forWhom: 'other', status: 'confirmed', createdAt: now - 50 * MIN, confirmedAt: now - 48 * MIN, expiresAt: now - 48 * MIN + HOLD_MS },
    // Expires 5 minutes after the app opens, to show the expiry.
    { id: 'r-s3', code: '2741', medId: 'm1', pharmacyId: 'ph1', patientId: 'p-x13', patientName: 'Besim R.', forWhom: 'self', status: 'confirmed', createdAt: now - 117 * MIN, confirmedAt: now - 115 * MIN, expiresAt: now - 115 * MIN + HOLD_MS },
  ],
  requests: [
    { id: 'q-s1', medId: 'm6', patientId: 'p-x3', patientName: 'Shpresa M.', km: 1.2, createdAt: now - 7 * MIN, answers: { ph3: 'no' }, status: 'open' },
    { id: 'q-s2', medId: 'm10', patientId: 'p-x4', patientName: 'Agron T.', km: 2.4, createdAt: now - 35 * MIN, answers: {}, status: 'open' },
  ],
  appointments: [
    { id: 'a-s1', doctorId: 'd1', patientId: 'p-x5', patientName: 'Besa L.', start: at(0, 9, 0), reason: 'Kontroll i tensionit', status: 'done' },
    { id: 'a-s2', doctorId: 'd1', patientId: 'p-x6', patientName: 'Driton S.', start: at(0, 9, 30), reason: 'Kollë që 10 ditë', status: 'done' },
    { id: 'a-s3', doctorId: 'd1', patientId: 'p-x7', patientName: 'Teuta H.', start: at(0, 11, 0), reason: 'Analiza e gjakut, rezultatet', status: 'booked' },
    { id: 'a-s4', doctorId: 'd1', patientId: 'p-x8', patientName: 'Ardit V.', start: at(0, 12, 30), reason: 'Dhimbje fyti', status: 'booked' },
    { id: 'a-s5', doctorId: 'd1', patientId: 'p-x9', patientName: 'Lule G.', start: at(0, 14, 0), reason: 'Recetë për terapinë e rregullt', status: 'booked' },
    { id: 'a-s6', doctorId: 'd1', patientId: 'p-x10', patientName: 'Fatmir D.', start: at(1, 10, 0), reason: 'Kontroll pas gripit', status: 'booked' },
    { id: 'a-s7', doctorId: 'd1', patientId: 'p-x11', patientName: 'Vlora A.', start: at(2, 9, 30), reason: 'Vaksinë gripi', status: 'booked' },
    { id: 'a-s8', doctorId: 'd2', patientId: 'p-x12', patientName: 'Kushtrim B.', start: at(0, 10, 0), reason: 'EKG', status: 'booked' },
  ],
};

// ---------- store ----------

let state: State = seed;
const listeners = new Set<() => void>();

function setState(update: (s: State) => State) {
  state = update(state);
  listeners.forEach((l) => l());
}

/** Calls `listener` after every change to the demo data. Returns the function that stops listening. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The whole demo state, as it is right now. */
export function getState(): State {
  return state;
}

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;
const pickupCode = () => String(1000 + Math.floor(Math.random() * 9000));

// ---------- queries (pure) ----------

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function searchMedicines(s: State, query: string): Medicine[] {
  const q = fold(query.trim());
  if (!q) return [];
  return s.medicines.filter((m) => [m.name, ...m.aliases].some((n) => fold(n).includes(q)));
}

/** Boxes held for confirmed reservations. They are on the shelf, but not free for other patients. */
export function heldCount(s: State, pharmacyId: string, medId: string) {
  return s.reservations.filter((r) => r.pharmacyId === pharmacyId && r.medId === medId && r.status === 'confirmed')
    .length;
}

/** Boxes a patient can still reserve: on the shelf minus the held ones. */
export function availableCount(s: State, pharmacyId: string, medId: string) {
  return Math.max(0, (s.stock[pharmacyId]?.[medId] ?? 0) - heldCount(s, pharmacyId, medId));
}

export function pharmaciesWith(s: State, medId: string) {
  return s.pharmacies
    .map((p) => ({ pharmacy: p, qty: availableCount(s, p.id, medId) }))
    .filter((x) => x.qty > 0)
    .sort((a, b) => a.pharmacy.km - b.pharmacy.km);
}

export const byId = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id);

const SLOT_START = 9;
const SLOT_END = 16;

/** Free 30-minute slots for a doctor on a given day (dayStart = local midnight). */
export function freeSlots(s: State, doctorId: string, dayStart: number): number[] {
  const taken = new Set(
    s.appointments
      .filter((a) => a.doctorId === doctorId && a.status !== 'cancelled')
      .map((a) => a.start),
  );
  const slots: number[] = [];
  for (let t = dayStart + SLOT_START * HOUR; t < dayStart + SLOT_END * HOUR; t += 30 * MIN) {
    if (t > Date.now() + 15 * MIN && !taken.has(t)) slots.push(t);
  }
  return slots;
}

// ---------- actions ----------

export function reserve(input: {
  medId: string;
  pharmacyId: string;
  patientId: string;
  patientName: string;
  forWhom: 'self' | 'other';
}): Reservation {
  const reservation: Reservation = {
    ...input,
    id: uid('r'),
    code: pickupCode(),
    status: 'pending',
    createdAt: Date.now(),
  };
  setState((s) => ({ ...s, reservations: [reservation, ...s.reservations] }));
  return reservation;
}

/** Changes a reservation only if it is in one of the `from` statuses. Returns whether it changed. */
function patchReservation(id: string, from: ReservationStatus[], patch: Partial<Reservation>): boolean {
  const r = byId(state.reservations, id);
  if (!r || !from.includes(r.status)) return false;
  setState((s) => ({
    ...s,
    reservations: s.reservations.map((x) => (x.id === id ? { ...x, ...patch } : x)),
  }));
  return true;
}

export type ConfirmResult = 'ok' | 'no-stock' | 'not-pending';

/** The pharmacy confirms: one box is held for the patient for 2 hours, starting now. */
export function confirmReservation(id: string, now = Date.now()): ConfirmResult {
  const r = byId(state.reservations, id);
  if (!r || r.status !== 'pending') return 'not-pending';
  if (availableCount(state, r.pharmacyId, r.medId) < 1) return 'no-stock';
  patchReservation(id, ['pending'], { status: 'confirmed', confirmedAt: now, expiresAt: now + HOLD_MS });
  return 'ok';
}

/** The pharmacy can't give it, for example because it ran out. */
export function rejectReservation(id: string, now = Date.now()): boolean {
  return patchReservation(id, ['pending'], { status: 'rejected', closedAt: now });
}

/** The patient cancels before handover. A held box is free again. */
export function cancelReservation(id: string, now = Date.now()): boolean {
  return patchReservation(id, ['pending', 'confirmed'], { status: 'cancelled', closedAt: now });
}

/** Handover with the code: the held box leaves the stock for good. */
export function handOver(id: string, now = Date.now()): boolean {
  const r = byId(state.reservations, id);
  if (!r || r.status !== 'confirmed') return false;
  setState((s) => {
    const qty = s.stock[r.pharmacyId]?.[r.medId] ?? 0;
    return {
      ...s,
      stock: { ...s.stock, [r.pharmacyId]: { ...s.stock[r.pharmacyId], [r.medId]: Math.max(0, qty - 1) } },
      reservations: s.reservations.map((x) => (x.id === id ? { ...x, status: 'picked', closedAt: now } : x)),
    };
  });
  return true;
}

const isDue = (r: Reservation, now: number) =>
  r.status === 'confirmed' && r.expiresAt !== undefined && r.expiresAt <= now;

/** Confirmed reservations not picked up in 2 hours expire, and their box is free again. The backend does this with pg_cron. */
export function expireDue(now = Date.now()): number {
  const due = state.reservations.filter((r) => isDue(r, now)).length;
  if (!due) return 0;
  setState((s) => ({
    ...s,
    reservations: s.reservations.map((r) => (isDue(r, now) ? { ...r, status: 'expired', closedAt: r.expiresAt } : r)),
  }));
  return due;
}

export function broadcastRequest(input: { medId: string; patientId: string; patientName: string }): MedRequest {
  const existing = state.requests.find(
    (r) => r.medId === input.medId && r.patientId === input.patientId && r.status === 'open',
  );
  if (existing) return existing;
  const request: MedRequest = {
    ...input,
    id: uid('q'),
    km: 0.8,
    createdAt: Date.now(),
    answers: {},
    status: 'open',
  };
  setState((s) => ({ ...s, requests: [request, ...s.requests] }));
  return request;
}

/** A pharmacy answers an open broadcast. "has" also marks at least one box in stock so the patient can reserve. */
export function answerRequest(requestId: string, pharmacyId: string, answer: 'has' | 'no'): boolean {
  const open = byId(state.requests, requestId);
  if (!open || open.status !== 'open') return false;
  setState((s) => {
    const req = byId(s.requests, requestId);
    if (!req) return s;
    const qty = s.stock[pharmacyId]?.[req.medId] ?? 0;
    const stockNext =
      answer === 'has' && qty === 0
        ? { ...s.stock, [pharmacyId]: { ...s.stock[pharmacyId], [req.medId]: 1 } }
        : s.stock;
    return {
      ...s,
      stock: stockNext,
      requests: s.requests.map((r) =>
        r.id === requestId ? { ...r, answers: { ...r.answers, [pharmacyId]: answer } } : r,
      ),
    };
  });
  return true;
}

export function closeRequest(requestId: string): boolean {
  const open = byId(state.requests, requestId);
  if (!open || open.status !== 'open') return false;
  setState((s) => ({
    ...s,
    requests: s.requests.map((r) => (r.id === requestId ? { ...r, status: 'closed' } : r)),
  }));
  return true;
}

/** The stock can't go below the boxes held for confirmed reservations. Returns the quantity that was stored. */
export function setStock(pharmacyId: string, medId: string, qty: number): number {
  const stored = Math.max(heldCount(state, pharmacyId, medId), qty);
  setState((s) => ({
    ...s,
    stock: { ...s.stock, [pharmacyId]: { ...s.stock[pharmacyId], [medId]: stored } },
  }));
  return stored;
}

export type BookResult = { ok: true; appointment: Appointment } | { ok: false; reason: 'slot-taken' };

/** Books a slot. A slot that is already booked (and not cancelled) can't be booked again. */
export function bookAppointment(input: {
  doctorId: string;
  patientId: string;
  patientName: string;
  start: number;
  reason: string;
}): BookResult {
  const taken = state.appointments.some(
    (a) => a.doctorId === input.doctorId && a.start === input.start && a.status !== 'cancelled',
  );
  if (taken) return { ok: false, reason: 'slot-taken' };
  const appointment: Appointment = { ...input, id: uid('a'), status: 'booked' };
  setState((s) => ({ ...s, appointments: [...s.appointments, appointment] }));
  return { ok: true, appointment };
}

/** The statuses an appointment can move from, for each new status. */
const APPOINTMENT_FROM: Record<Exclude<AppointmentStatus, 'booked'>, AppointmentStatus[]> = {
  arrived: ['booked'],
  noshow: ['booked'],
  done: ['arrived'],
  cancelled: ['booked'],
};

/** Moves an appointment to a new status. Returns false when it is missing or can't move there. */
export function setAppointmentStatus(id: string, status: Exclude<AppointmentStatus, 'booked'>): boolean {
  const a = byId(state.appointments, id);
  if (!a || !APPOINTMENT_FROM[status].includes(a.status)) return false;
  setState((s) => ({
    ...s,
    appointments: s.appointments.map((x) => (x.id === id ? { ...x, status } : x)),
  }));
  return true;
}

// ---------- accounts ----------

/** Patients who registered in this session. The test accounts live in src/config/test-users.ts. */
export type Account = { id: string; name: string; email: string; password: string };
const accounts: Account[] = [];

export const findAccount = (email: string) => accounts.find((a) => a.email === email);

export function addAccount(input: { name: string; email: string; password: string }): Account {
  const account: Account = { id: uid('u'), ...input };
  accounts.push(account);
  return account;
}
