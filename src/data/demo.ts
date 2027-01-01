// In-memory demo data + rules shared by all roles.
// Everything here is fictional demo data, except the medicines in ./catalogue (the official list). It resets on reload.
import { closingTime, openStatus } from '../components/hours';
import { dayLabel, hhmm, km, shortName } from '../lib/format';
import { distanceKm } from '../lib/location';
import { TEST_PASSWORD, TEST_USERS, findTestUser, type Role } from '../config/test-users';
import {
  ALERT_RADIUS_OPTIONS, DEFAULT_MEDICINE_ALERTS, DataError, HOLD_MS, MIN_PASSWORD_LENGTH, defaultWorkingHours,
  fold, isOpenReservation, registrationCoords, roundCoordinate, startOfDay, validCoordinates, validLicenseFile, validLicenseNumber,
  validWorkingHours, ANSWER_MS, RESCHEDULE_NOTICE_MS, REQUEST_MS, mimeOfName, validPhone,
} from './data-contract';
import type {
  ActionResult, AddTimeOffResult, AppNotification, Appointment, AppointmentStatus, BookResult, ConfirmResult,
  Doctor, FavoriteKind, LicenseUpload, MedicineAlertSettings, SavedMedicine, MedRequest, Medicine, MedicineInput,
  MedicineWrite, NotificationKind, Pharmacy, HandOverResult, RescheduleResult, License,
  PharmacyContact, PharmacyMedicineAvailability, RemoveMedicineResult, Reservation, ReservationStatus, SetHoursResult,
  StockMovement, StockReason, TimeOff, UpdatePasswordResult, UploadLicenseResult, VerificationKind, VerificationStatus, WorkingHours,
  LicenseFile, PhotoUpload, ProfileInput, ProfileProblem, ResubmitLicenseResult, SetPhotoResult,
} from './data-contract';
import { CITY_CENTER, coordsOf, forgetCoords, rememberCoords, SUGGESTED_COORDS, type Coords } from './geo';
import { CATALOGUE } from './catalogue';
import { MEDICINE_INFO } from './medicine-info';
import { isWhole, matchesTerms, rightDose, searchTerms, wordsOf } from './medicine-search';
import { createPersonalLists } from './personal-lists';
import { cleanPhoto, MAX_PHOTO_BYTES } from './photo-file';

/** The admin test account's id (src/config/test-users.ts): new registrations are announced to it. */
export const ADMIN_RECIPIENT = 'u-admin';

/** `sentTo`: the pharmacies that got the request, like `request_targets` in the database. */
export type DemoRequest = MedRequest & { sentTo: string[] };

export type State = {
  medicines: Medicine[];
  pharmacies: Pharmacy[];
  doctors: Doctor[];
  /** pharmacyId -> medId -> boxes in stock */
  stock: Record<string, Record<string, number>>;
  reservations: Reservation[];
  requests: DemoRequest[];
  appointments: Appointment[];
  /** Patients waiting for a slot of a doctor who has none. `notifiedAt`: when they last heard about a free one. */
  waitlist: { doctorId: string; patientId: string; createdAt: number; notifiedAt?: number }[];
  /** Every stock change, newest first. */
  stockHistory: StockMovement[];
  /** Every notification, newest first. */
  notifications: AppNotification[];
};

// ---------- seed ----------

const MIN = 60_000;
const HOUR = 60 * MIN;
const now = Date.now();
/** The five verified pharmacies of the seed. */
const NEARBY = ['ph1', 'ph2', 'ph3', 'ph4', 'ph5'];
const pickupToken = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

const at = (dayOffset: number, h: number, m = 0) => startOfDay() + dayOffset * 24 * HOUR + h * HOUR + m * MIN;

/** The same medicine written twice ("Augmentin 1 g" and "augmentin 1g") is one entry in the catalogue. */
const medicineKey = (m: { name: string; strength: string }) => fold(`${m.name}${m.strength}`).replace(/[\s.]/g, '');

const demoMedicines: Medicine[] = ([
  { id: 'm1', name: 'Paracetamol', strength: '500 mg', form: '20 tableta', rx: false, aliases: ['panadol', 'ethe', 'temperaturë'] },
  { id: 'm2', name: 'Ibuprofen', strength: '400 mg', form: '30 tableta', rx: false, aliases: ['brufen', 'nurofen'] },
  { id: 'm3', name: 'Amoksicilinë', strength: '500 mg', form: '16 kapsula', rx: true, aliases: ['amoxicillin', 'antibiotik'] },
  { id: 'm4', name: 'Augmentin', strength: '1 g', form: '14 tableta', rx: true, aliases: ['amoksiklav', 'antibiotik'] },
  { id: 'm5', name: 'Ventolin', strength: '100 mcg', form: 'inhalator', rx: true, aliases: ['salbutamol', 'astma'] },
  { id: 'm6', name: 'Euthyrox', strength: '50 mcg', form: '100 tableta', rx: true, aliases: ['levotiroksinë', 'tiroide'] },
  { id: 'm7', name: 'Concor', strength: '5 mg', form: '30 tableta', rx: true, aliases: ['bisoprolol', 'tension'] },
  { id: 'm8', name: 'Aspirin', strength: '100 mg', form: '30 tableta', rx: false, aliases: ['acetilsalicilik'] },
  { id: 'm9', name: 'Omeprazol', strength: '20 mg', form: '28 kapsula', rx: true, aliases: ['stomak', 'acid'] },
  { id: 'm10', name: 'Insulinë Lantus', strength: '100 IU/ml', form: 'stilolaps', rx: true, aliases: ['glargin', 'diabet'] },
] satisfies Medicine[]).map((m) => ({ ...m, ...MEDICINE_INFO[m.id] }));

/** The official list's medicines that the demo adds to its own ten (ids "k1", "k2", ...). */
const listed = CATALOGUE.filter((m) => !demoMedicines.some((own) => medicineKey(own) === medicineKey(m)));
const medicines: Medicine[] = [...demoMedicines, ...listed];

/** Made up, like the pending ones below. With a licence the admin finds these profiles under "Miratuar" and can suspend them. */
const approved = (number: string, responsible: string, daysAgo: number): License => ({
  number, responsible, fileName: 'licenca.pdf', submittedAt: now - (daysAgo + 1) * 24 * HOUR, decidedAt: now - daysAgo * 24 * HOUR,
});
const PHARMACISTS = ['Farm. Drita Morina', 'Mr. Ph. Agim Berisha', 'Mr. Ph. Valbona Krasniqi', 'Mr. Ph. Ilir Hoxha', 'Mr. Ph. Teuta Gashi'];

type Verified<T> = Omit<T, 'verification' | 'license' | 'workingHours'>;
const verified = <T extends { name: string }>(list: Verified<T>[], license: (x: Verified<T>, i: number) => License) =>
  list.map((x, i) => ({ ...x, verification: 'verified' as const, license: license(x, i) })) as unknown as T[];

const pharmacies: Pharmacy[] = verified<Pharmacy>([
  { id: 'ph1', name: 'Barnatorja Qendra', address: 'Rr. Mbretëresha Teutë 12', km: 0.4, hours: '07:30–22:00', onDuty: true, phone: '028 000 101' },
  { id: 'ph2', name: 'Barnatorja Ibri', address: 'Rr. Adem Jashari 3', km: 0.9, hours: '08:00–20:00', onDuty: false, phone: '028 000 102' },
  { id: 'ph3', name: 'Barnatorja Shëndeti', address: 'Sheshi Minatori 5', km: 1.3, hours: '08:00–21:00', onDuty: false, phone: '028 000 103' },
  { id: 'ph4', name: 'Barnatorja Tavnik', address: 'Rr. Xhevdet Ahmeti 9', km: 2.1, hours: '24 orë', onDuty: true, phone: '028 000 104' },
  { id: 'ph5', name: 'Barnatorja Kroi', address: 'Rr. Bislim Bajgora 20', km: 3.4, hours: '08:00–19:00', onDuty: false, phone: '028 000 105' },
], (_, i) => approved(`BL-0000-${2011 + i}`, PHARMACISTS[i], 40 + i * 9));

const doctors: Doctor[] = verified<Doctor>([
  { id: 'd1', name: 'Dr. Arta Krasniqi', specialty: 'Mjeke familjare', clinic: 'Ordinanca Krasniqi', address: 'Rr. Ismail Qemali 4', phone: '028 000 201', km: 0.6, price: 15, rating: 4.8 },
  { id: 'd2', name: 'Dr. Blerim Hoxha', specialty: 'Kardiolog', clinic: 'Klinika Zemra', address: 'Rr. Fehmi Lladrovci 7', phone: '028 000 202', km: 1.1, price: 30, rating: 4.7 },
  { id: 'd3', name: 'Dr. Vjosa Berisha', specialty: 'Pediatre', clinic: 'Pediatria Fëmija', address: 'Rr. Skënderbeu 15', phone: '028 000 203', km: 1.8, price: 20, rating: 4.9 },
  { id: 'd4', name: 'Dr. Ilir Gashi', specialty: 'Dermatolog', clinic: 'Derma Plus', address: 'Rr. Ilir Konushevci 2', phone: '028 000 204', km: 2.5, price: 25, rating: 4.5 },
  { id: 'd5', name: 'Dr. Fjolla Rexhepi', specialty: 'Gjinekologe', clinic: 'Klinika Nëna', address: 'Rr. Shemsi Ahmeti 11', phone: '028 000 205', km: 3.0, price: 25, rating: 4.6 },
], (d, i) => approved(`OMK-0${2110 + i * 37}`, d.name, 30 + i * 11)).map((d) => ({ ...d, workingHours: defaultWorkingHours() }));

// m6 (Euthyrox) and m10 (Lantus) are out of stock everywhere, to show the "Po kërkoj këtë bar" flow.
const stock: State['stock'] = {
  ph1: { m1: 40, m2: 25, m3: 6, m4: 0, m5: 2, m6: 0, m7: 11, m8: 30, m9: 14, m10: 0 },
  ph2: { m1: 18, m2: 0, m3: 3, m4: 4, m5: 0, m6: 0, m7: 5, m8: 12, m9: 0, m10: 0 },
  ph3: { m1: 22, m2: 9, m3: 0, m4: 7, m5: 5, m6: 0, m7: 0, m8: 8, m9: 6, m10: 0 },
  ph4: { m1: 60, m2: 31, m3: 9, m4: 2, m5: 1, m6: 0, m7: 3, m8: 20, m9: 10, m10: 0 },
  ph5: { m1: 15, m2: 12, m3: 0, m4: 0, m5: 0, m6: 0, m7: 7, m8: 0, m9: 4, m10: 0 },
};

// The listed medicines: the first pharmacy (the test account's) has all of them, each other one a part.
listed.forEach((medicine, index) => {
  stock.ph1[medicine.id] = 4 + ((index * 7) % 23);
  ['ph2', 'ph3', 'ph4', 'ph5'].forEach((pharmacy, k) => {
    if ((index + k * 3) % (k + 2) === 0) stock[pharmacy][medicine.id] = 1 + ((index * (k + 3)) % 17);
  });
});

// Today's appointments are placed around the moment the app opens, on the half hour, so the demo looks
// right at any time of day: two finished ones, one that has just started (the doctor can mark it) and two to come.
const SLOT = 30 * MIN;
const currentSlot = startOfDay() + Math.floor((now - startOfDay()) / SLOT) * SLOT;
const slotsAgo = (n: number) => currentSlot - n * SLOT;
/** The first half hour at least `hours` from now, kept inside today. `room` = how many later ones must still fit after it. */
const inHours = (hours: number, room = 0) =>
  Math.min(startOfDay() + Math.ceil((now + hours * HOUR - startOfDay()) / SLOT) * SLOT, at(0, 23, 30) - room * SLOT);

// Registrations waiting for the admin (the queue in the admin area). They are not public until approved.
const pendingPharmacies: Pharmacy[] = [
  {
    id: 'ph6', name: 'Barnatorja Ilirida', address: 'Rr. Zahir Pajaziti 8', km: 2.8, hours: '08:00–20:00', onDuty: false, phone: '028 000 106',
    verification: 'pending',
    license: { number: 'BL-0000-2023', fileName: 'licenca-ilirida.jpg', responsible: 'Mr. Ph. Arben Zeqiri', submittedAt: now - 26 * HOUR },
  },
  {
    id: 'ph7', name: 'Barnatorja Ura', address: 'Rr. Mbretëresha Teutë 40', km: 0.7, hours: '08:00–21:00', onDuty: false, phone: '028 000 107',
    verification: 'pending',
    license: { number: 'BL-0000-2024', fileName: 'licenca-ura.jpg', responsible: 'Mr. Ph. Drita Gashi', submittedAt: now - 5 * HOUR },
  },
  {
    id: 'ph8', name: 'Barnatorja Dardania', address: 'Rr. Dardania 3, Vushtrri', km: 9.5, hours: '08:00–19:00', onDuty: false, phone: '028 000 108',
    verification: 'pending',
    license: { number: 'BL-0000-2025', fileName: 'licenca-dardania.pdf', responsible: 'Mr. Ph. Lirim Hasani', submittedAt: now - 2 * HOUR },
  },
];

const pendingDoctors: Doctor[] = [
  {
    id: 'd6', name: 'Dr. Blerta Krasniqi', specialty: 'Pediatre', clinic: 'Klinika Shëndeti', address: 'Rr. Ibrahim Rugova 6', phone: '028 000 206', km: 1.5, price: 20, rating: 0,
    verification: 'pending',
    workingHours: defaultWorkingHours(),
    license: { number: 'OMK-04127', fileName: 'licenca-omk.jpg', responsible: 'Dr. Blerta Krasniqi', submittedAt: now - 7 * HOUR },
  },
  {
    id: 'd7', name: 'Dr. Arben Hoxha', specialty: 'Ortoped', clinic: 'Ortho Mitrovica', address: 'Rr. Nëna Terezë 14', phone: '028 000 207', km: 2.2, price: 30, rating: 0,
    verification: 'pending',
    workingHours: defaultWorkingHours(),
    license: { number: 'OMK-03385', fileName: 'licenca-hoxha.pdf', responsible: 'Dr. Arben Hoxha', submittedAt: now - 30 * HOUR },
  },
];

const seed: State = {
  medicines,
  pharmacies: [...pharmacies, ...pendingPharmacies],
  doctors: [...doctors, ...pendingDoctors],
  stock,
  reservations: [
    { id: 'r-s1', code: '3815', medId: 'm2', pharmacyId: 'ph1', patientId: 'p-x1', patientName: 'Liridon K.', forWhom: 'self', status: 'pending', createdAt: now - 12 * MIN },
    { id: 'r-s2', code: '6602', medId: 'm7', pharmacyId: 'ph1', patientId: 'p-x2', patientName: 'Mimoza B.', forWhom: 'other', status: 'confirmed', pickupToken: pickupToken(), createdAt: now - 50 * MIN, confirmedAt: now - 48 * MIN, expiresAt: now - 48 * MIN + HOLD_MS },
    // Expires 5 minutes after the app opens, to show the expiry.
    { id: 'r-s3', code: '2741', medId: 'm1', pharmacyId: 'ph1', patientId: 'p-x13', patientName: 'Besim R.', forWhom: 'self', status: 'confirmed', pickupToken: pickupToken(), createdAt: now - 117 * MIN, confirmedAt: now - 115 * MIN, expiresAt: now - 115 * MIN + HOLD_MS },
  ],
  requests: [
    { id: 'q-s1', medId: 'm6', patientId: 'p-x3', patientName: 'Shpresa M.', km: 1.2, createdAt: now - 7 * MIN, answers: { ph3: 'no' }, status: 'open', sentTo: NEARBY },
    { id: 'q-s2', medId: 'm10', patientId: 'p-x4', patientName: 'Agron T.', km: 2.4, createdAt: now - 35 * MIN, answers: {}, status: 'open', sentTo: NEARBY },
  ],
  stockHistory: [
    { id: 'sm-s1', pharmacyId: 'ph1', medId: 'm4', before: 3, after: 0, reason: 'manual', by: 'Farm. Drita Morina', at: now - 3 * HOUR },
    { id: 'sm-s2', pharmacyId: 'ph1', medId: 'm1', before: 32, after: 40, reason: 'manual', by: 'Farm. Drita Morina', at: now - 20 * HOUR },
    { id: 'sm-s3', pharmacyId: 'ph1', medId: 'm7', before: 12, after: 11, reason: 'handover', by: 'Dorëzim, kodi 4108', at: now - 26 * HOUR },
    { id: 'sm-s4', pharmacyId: 'ph1', medId: 'm2', before: 20, after: 25, reason: 'manual', by: 'Farm. Drita Morina', at: now - 50 * HOUR },
    { id: 'sm-s5', pharmacyId: 'ph1', medId: 'm10', before: 1, after: 0, reason: 'manual', by: 'Farm. Drita Morina', at: now - 74 * HOUR },
  ],
  notifications: [
    { id: 'n-s1', recipientId: 'ph1', kind: 'reservation', title: 'Rezervim i ri', body: 'Liridon K. kërkon Ibuprofen 400 mg.', at: now - 12 * MIN, read: false, route: '/pharmacy/reservations' },
    { id: 'n-s2', recipientId: 'ph1', kind: 'request', title: 'Kërkesë e re', body: 'Shpresa M. po kërkon Euthyrox 50 mcg.', at: now - 7 * MIN, read: false, route: '/pharmacy' },
    { id: 'n-s3', recipientId: 'd1', kind: 'appointment', title: 'Termin i ri', body: 'Fatmir D., nesër në 10:00.', at: now - 2 * HOUR, read: false, route: '/doctor/week' },
    { id: 'n-s4', recipientId: ADMIN_RECIPIENT, kind: 'verification', title: 'Verifikim i ri', body: 'Barnatorja Dardania pret verifikim.', at: now - 2 * HOUR, read: false, route: '/admin/verify' },
    { id: 'n-s5', recipientId: ADMIN_RECIPIENT, kind: 'verification', title: 'Verifikim i ri', body: 'Barnatorja Ura pret verifikim.', at: now - 5 * HOUR, read: false, route: '/admin/verify' },
    { id: 'n-s6', recipientId: 'u-patient', kind: 'info', title: 'Mirë se erdhe në Mjeku', body: 'Këtu shfaqen njoftimet për rezervimet, kërkesat dhe terminet e tua.', at: now - HOUR, read: false },
  ],
  waitlist: [],
  appointments: [
    { id: 'a-s1', doctorId: 'd1', patientId: 'p-x5', patientName: 'Besa L.', start: slotsAgo(3), reason: 'Kontroll i tensionit', status: 'done' },
    { id: 'a-s2', doctorId: 'd1', patientId: 'p-x6', patientName: 'Driton S.', start: slotsAgo(2), reason: 'Kollë që 10 ditë', status: 'done' },
    { id: 'a-s3', doctorId: 'd1', patientId: 'p-x7', patientName: 'Teuta H.', start: slotsAgo(0), reason: 'Analiza e gjakut, rezultatet', status: 'booked' },
    { id: 'a-s4', doctorId: 'd1', patientId: 'p-x8', patientName: 'Ardit V.', start: inHours(1, 1), reason: 'Dhimbje fyti', status: 'booked' },
    { id: 'a-s5', doctorId: 'd1', patientId: 'p-x9', patientName: 'Lule G.', start: inHours(2), reason: 'Recetë për terapinë e rregullt', status: 'booked' },
    { id: 'a-s6', doctorId: 'd1', patientId: 'p-x10', patientName: 'Fatmir D.', start: at(1, 10, 0), reason: 'Kontroll pas gripit', status: 'booked' },
    { id: 'a-s7', doctorId: 'd1', patientId: 'p-x11', patientName: 'Vlora A.', start: at(2, 9, 30), reason: 'Vaksinë gripi', status: 'booked' },
    { id: 'a-s8', doctorId: 'd2', patientId: 'p-x12', patientName: 'Kushtrim B.', start: inHours(1), reason: 'EKG', status: 'booked' },
  ],
};

// ---------- store ----------

let state: State = seed;
const listeners = new Set<() => void>();

function setState(update: (s: State) => State, announceSlots = true) {
  const before = state;
  state = update(state);
  announceArrivals(before, state);
  if (state.appointments !== before.appointments) updateWaitlist(before.appointments, announceSlots);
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
/** Sends a notification to one person. Demo: it lands in the list; Supabase also pushes it to the phone (Expo Push). */
function notify(recipientId: string, kind: NotificationKind, title: string, body: string, route?: string) {
  const n: AppNotification = { id: uid('n'), recipientId, kind, title, body, route, at: Date.now(), read: false };
  setState((s) => ({ ...s, notifications: [n, ...s.notifications] }));
}

const pickupCode = () => String(1000 + Math.floor(Math.random() * 9000));

// Wrong pickup codes, with the server's limits: 10 per pharmacy within 15 minutes and 5 per reservation.
const CODE_WINDOW = 15 * MIN;
const wrongCodes: { pharmacyId: string; reservationId?: string; at: number }[] = [];

/** Attempts are not recorded while blocked, so the newest one is the attempt that started the 15 minutes. */
function codesBlocked(pharmacyId: string, now: number): boolean {
  const times = wrongCodes.filter((a) => a.pharmacyId === pharmacyId).map((a) => a.at);
  const latest = Math.max(...times);
  return latest > now - CODE_WINDOW && times.filter((at) => at > latest - CODE_WINDOW).length >= 10;
}

// ---------- queries (pure) ----------

/**
 * The same order as `search_medicines` in the database: names that start with the words, then substances or other
 * names that do, then the rest. Within each, the strength that was typed, then medicines a pharmacy has come first.
 */
export function searchMedicines(s: State, query: string, limit = Infinity): Medicine[] {
  const terms = searchTerms(query);
  const found: { medicine: Medicine; place: number; exact: boolean; stocked: boolean; name: string }[] = [];
  for (const medicine of s.medicines) {
    if (!matchesTerms(medicine, terms)) continue;
    const { name, others } = wordsOf(medicine);
    const place = isWhole(medicine, terms) ? -1 : name.startsWith(terms.name) ? 0
      : others.some((other) => other.startsWith(terms.name)) ? 1
        : name.includes(terms.name) ? 2 : 3;
    const stocked = Object.values(s.stock).some((shelf) => (shelf[medicine.id] ?? 0) > 0);
    found.push({ medicine, place, exact: rightDose(medicine, terms), stocked, name });
  }
  found.sort((a, b) => a.place - b.place || Number(b.exact) - Number(a.exact) || Number(b.stocked) - Number(a.stocked) || a.name.localeCompare(b.name));
  return found.slice(0, limit).map((hit) => hit.medicine);
}

/** The open requests that were sent to this pharmacy. One that is verified later does not get the older ones. */
export function requestsTo(s: State, pharmacyId: string) {
  return s.requests.filter((r) => r.status === 'open' && r.sentTo.includes(pharmacyId));
}

/** In the pharmacy's stock list: reported by it (also at 0), or asked of it by patients now. */
export function inStockList(s: State, pharmacyId: string, medId: string) {
  return s.stock[pharmacyId]?.[medId] !== undefined || requestsTo(s, pharmacyId).some((r) => r.medId === medId);
}

/** The stock search, in the database's order: the exact name, the pharmacy's own medicines, then names that start so. */
export function searchStock(s: State, pharmacyId: string, query: string): Medicine[] {
  const terms = searchTerms(query);
  const q = terms.name;
  const place = (m: Medicine) => isWhole(m, terms) ? -1 :
    (fold(m.name) === q ? 0 : 4) + (inStockList(s, pharmacyId, m.id) ? 0 : 2) + (fold(m.name).startsWith(q) ? 0 : 1);
  return searchMedicines(s, query).sort((a, b) => place(a) - place(b));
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
    .filter((p) => p.verification === 'verified')
    .map((p) => ({ pharmacy: p, qty: availableCount(s, p.id, medId) }))
    .filter((x) => x.qty > 0)
    .sort((a, b) => a.pharmacy.km - b.pharmacy.km);
}

export const byId = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id);

/** Whether an appointment of `minutes` starting at `start` lies inside the doctor's working hours for that day. */
export function fitsWorkingHours(w: WorkingHours, start: number, minutes: number): boolean {
  const day = startOfDay(start);
  const hours = w.days[new Date(day).getDay()];
  if (!hours) return false;
  return start >= day + hours.from * MIN && start + minutes * MIN <= day + hours.to * MIN;
}

/** Free slots for a doctor on a given day (dayStart = local midnight), from the hours the doctor set. Past slots and the next 15 minutes are left out. */
export function freeSlots(s: State, doctorId: string, dayStart: number): number[] {
  const doctor = byId(s.doctors, doctorId);
  const hours = doctor?.workingHours.days[new Date(dayStart).getDay()];
  if (!doctor || !hours) return [];
  const step = doctor.workingHours.slotMinutes * MIN;
  const booked = s.appointments.filter((a) => a.doctorId === doctorId && a.status !== 'cancelled');
  const timeOff = listTimeOff(doctorId, dayStart, dayStart + 24 * HOUR);
  const slots: number[] = [];
  for (let t = dayStart + hours.from * MIN; t + step <= dayStart + hours.to * MIN; t += step) {
    const taken = booked.some((a) => a.start < t + step && t < a.start + (a.minutes ?? 30) * MIN);
    const blocked = timeOff.some((o) => o.start < t + step && t < o.end);
    if (t > Date.now() + 15 * MIN && !taken && !blocked) slots.push(t);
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
  // The server's checks, in its order.
  const now = Date.now();
  const pharmacy = byId(state.pharmacies, input.pharmacyId);
  if (pharmacy?.verification !== 'verified' || !byId(state.medicines, input.medId)) throw new DataError('not-allowed');
  const own = state.reservations.filter((r) => r.patientId === input.patientId);
  const open = own.filter(isOpenReservation);
  // Asking twice for the same medicine gives the reservation that is already open.
  const same = open.find((r) => r.pharmacyId === input.pharmacyId && r.medId === input.medId);
  if (same) return same;
  // A pharmacy on duty is open at any hour, and hours in another format do not say when it is closed.
  const hours = openStatus(pharmacy.hours, new Date(now), pharmacy.onDuty);
  if (hours.known && !hours.open) throw new DataError('pharmacy-closed');
  if (open.length >= 5 || own.filter((r) => r.createdAt >= now - HOUR).length >= 10) throw new DataError('limit-reached');
  const reservation: Reservation = {
    ...input,
    id: uid('r'),
    code: pickupCode(),
    status: 'pending',
    createdAt: now,
  };
  const request = state.requests.find((r) => r.patientId === input.patientId && r.medId === input.medId && r.status === 'open');
  const saidYes = request?.answers[input.pharmacyId] === 'has' &&
    (hasAt.get(request.id + ':' + input.pharmacyId) ?? request.createdAt) > reservation.createdAt - ANSWER_MS;
  setState((s) => ({ ...s, reservations: [reservation, ...s.reservations] }));
  if (request) closeRequest(request.id);
  // "E kemi" in the last 60 minutes is already the pharmacy's answer: a free box is held at once.
  if (saidYes && confirmReservation(reservation.id, reservation.createdAt) === 'ok') {
    const confirmed = byId(state.reservations, reservation.id) ?? reservation;
    notify(input.pharmacyId, 'reservation', 'Rezervim i konfirmuar',
      `${shortName(input.patientName)} rezervoi ${medName(confirmed)} pas përgjigjes "E kemi". Mbaje deri në ${hhmm(confirmed.expiresAt ?? 0)}.`,
      '/pharmacy/reservations');
    return confirmed;
  }
  const med = byId(state.medicines, input.medId);
  notify(
    input.pharmacyId,
    'reservation',
    'Rezervim i ri',
    `${shortName(input.patientName)} kërkon ${med ? `${med.name} ${med.strength}` : 'një bar'}.`,
    '/pharmacy/reservations',
  );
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

/** 2 hours, or the closing time when it comes first. A pharmacy on duty does not close. */
function holdUntil(pharmacyId: string, now: number): number {
  const pharmacy = byId(state.pharmacies, pharmacyId);
  const closing = pharmacy && !pharmacy.onDuty ? closingTime(pharmacy.hours, new Date(now)) : undefined;
  return Math.min(now + HOLD_MS, closing ?? Infinity);
}

/** The pharmacy confirms: one box is held for the patient for 2 hours, or until closing time. */
export function confirmReservation(id: string, now = Date.now()): ConfirmResult {
  const r = byId(state.reservations, id);
  if (!r || r.status !== 'pending') return 'not-pending';
  if (isUnanswered(r, now)) {
    expireDue(now);
    return 'not-pending';
  }
  if (availableCount(state, r.pharmacyId, r.medId) < 1) return 'no-stock';
  const expiresAt = holdUntil(r.pharmacyId, now);
  patchReservation(id, ['pending'], { status: 'confirmed', confirmedAt: now, expiresAt, pickupToken: pickupToken() });
  notify(
    r.patientId,
    'reservation',
    'Rezervimi u konfirmua',
    `${medName(r)} është gati te ${pharmacyName(r)}. Kodi ${r.code}, merre deri në ${hhmm(expiresAt)}.`,
    `/patient/reservation/${r.id}`,
  );
  return 'ok';
}

/** The pharmacy can't give it, for example because it ran out. */
export function rejectReservation(id: string, now = Date.now()): boolean {
  const r = byId(state.reservations, id);
  if (r && closedLate(r, now)) return true;
  if (!patchReservation(id, ['pending'], { status: 'rejected', closedAt: now }) || !r) return false;
  notify(
    r.patientId,
    'reservation',
    'Rezervimi u refuzua',
    `${pharmacyName(r)} nuk mund ta japë ${medName(r)}. Provo një barnatore tjetër.`,
    `/patient/reservation/${r.id}`,
  );
  return true;
}

/** The patient cancels before handover. A held box is free again. */
export function cancelReservation(id: string, by: 'patient' | 'pharmacy' = 'patient', now = Date.now()): boolean {
  const r = byId(state.reservations, id);
  if (r && closedLate(r, now, true)) return true;
  if (!patchReservation(id, ['pending', 'confirmed'], { status: 'cancelled', closedAt: now }) || !r) return false;
  if (by === 'patient') {
    notify(r.pharmacyId, 'reservation', 'Rezervimi u anulua', `${shortName(r.patientName)} e anuloi ${medName(r)}.`, '/pharmacy/reservations');
  } else {
    notify(r.patientId, 'reservation', 'Rezervimi u anulua', `${pharmacyName(r)} e anuloi rezervimin e ${medName(r)}.`, `/patient/reservation/${r.id}`);
  }
  return true;
}

/** Handover with the typed code or the QR token: the held box leaves the stock for good. */
export function handOver(id: string, now: number, code: string): HandOverResult {
  const r = byId(state.reservations, id);
  const entered = code.trim();
  if (!r || r.status !== 'confirmed' || byId(state.pharmacies, r.pharmacyId)?.verification !== 'verified') return 'not-allowed';
  if (entered !== r.pickupToken) {
    if (!/^[0-9]{4}$/.test(entered)) return 'not-allowed';
    const wrong = wrongCodes.filter((a) => a.reservationId === id).length;
    if (wrong >= 5) return 'code-blocked';
    if (codesBlocked(r.pharmacyId, now)) return 'too-many-attempts';
    if (entered !== r.code) {
      if ((r.expiresAt ?? 0) <= now) return 'not-allowed';
      wrongCodes.push({ pharmacyId: r.pharmacyId, reservationId: id, at: now });
      if (wrong === 4) {
        notify(r.patientId, 'reservation', 'Kodi u bllokua',
          'Dikush provoi kodin tënd 5 herë gabim. Mund ta anulosh rezervimin dhe ta bësh përsëri.', `/patient/reservation/${id}`);
        return 'code-blocked';
      }
      return codesBlocked(r.pharmacyId, now) ? 'too-many-attempts' : 'not-allowed';
    }
  }
  if ((r.expiresAt ?? 0) <= now || (state.stock[r.pharmacyId]?.[r.medId] ?? 0) < 1) return 'not-allowed';
  setState((s) => {
    const qty = s.stock[r.pharmacyId]?.[r.medId] ?? 0;
    const after = Math.max(0, qty - 1);
    return withMovement(
      {
        ...s,
        stock: { ...s.stock, [r.pharmacyId]: { ...s.stock[r.pharmacyId], [r.medId]: after } },
        reservations: s.reservations.map((x) => (x.id === id ? { ...x, status: 'picked', closedAt: now } : x)),
      },
      { pharmacyId: r.pharmacyId, medId: r.medId, before: qty, after, reason: 'handover', by: `Dorëzim, kodi ${r.code}`, at: now },
    );
  });
  notify(r.patientId, 'reservation', 'Bari u dorëzua', `${medName(r)} u mor te ${pharmacyName(r)}.`, `/patient/reservation/${r.id}`);
  return 'ok';
}

/** Adds a row to the stock history when the quantity really changed. */
function withMovement(
  s: State,
  m: { pharmacyId: string; medId: string; before: number; after: number; reason: StockReason; by: string; at: number },
): State {
  if (m.before === m.after) return s;
  return { ...s, stockHistory: [{ ...m, id: uid('sm') }, ...s.stockHistory] };
}

const medName = (r: Reservation) => {
  const m = byId(state.medicines, r.medId);
  return m ? `${m.name} ${m.strength}` : 'Bari';
};
const pharmacyName = (r: Reservation) => byId(state.pharmacies, r.pharmacyId)?.name ?? 'Barnatorja';

const isDue = (r: Reservation, now: number) =>
  r.status === 'confirmed' && r.expiresAt !== undefined && r.expiresAt <= now;

const isUnanswered = (r: Reservation, now: number) => r.status === 'pending' && r.createdAt + ANSWER_MS <= now;

/** Refusing or cancelling after the time ran out records what really happened, like the server: unanswered or expired. */
function closedLate(r: Reservation, now: number, held = false): boolean {
  if (!isUnanswered(r, now) && !(held && isDue(r, now))) return false;
  expireDue(now);
  return true;
}

/**
 * Confirmed reservations not picked up in time expire, and their box is free again. Pending ones the pharmacy
 * did not answer in 60 minutes become `unanswered`. Requests close after 24 hours. The backend does this with pg_cron.
 */
export function expireDue(now = Date.now()): number {
  const due = state.reservations.filter((r) => isDue(r, now));
  const unanswered = state.reservations.filter((r) => isUnanswered(r, now));
  const old = state.requests.filter((r) => isOldRequest(r, now));
  if (!due.length && !unanswered.length && !old.length) return 0;
  setState((s) => ({
    ...s,
    requests: s.requests.map((r) => (isOldRequest(r, now) ? { ...r, status: 'closed' } : r)),
    reservations: s.reservations.map((r) => (isDue(r, now) ? { ...r, status: 'expired', closedAt: r.expiresAt }
      : isUnanswered(r, now) ? { ...r, status: 'unanswered', closedAt: r.createdAt + ANSWER_MS } : r)),
  }));
  for (const r of due) {
    notify(r.patientId, 'reservation', 'Rezervimi skadoi', `${medName(r)} nuk u mor deri në ${hhmm(r.expiresAt ?? now)}; copa u lirua.`, `/patient/reservation/${r.id}`);
    notify(r.pharmacyId, 'reservation', 'Rezervimi skadoi', `${shortName(r.patientName)} nuk e mori ${medName(r)}; copa është e lirë.`, '/pharmacy/reservations');
  }
  for (const r of unanswered) {
    notify(r.patientId, 'reservation', 'Barnatorja nuk u përgjigj', `${pharmacyName(r)} nuk u përgjigj brenda 60 minutave për ${medName(r)}. Shiko barnatoret e tjera që e kanë.`, `/patient/medicine/${r.medId}`);
    notify(r.pharmacyId, 'reservation', 'Rezervimi skadoi pa përgjigje', `${shortName(r.patientName)} kërkoi ${medName(r)}, por rezervimi nuk u konfirmua brenda 60 minutave.`, '/pharmacy/reservations');
  }
  for (const r of old) {
    notify(r.patientId, 'request', 'Kërkesa u mbyll', `Kaluan 24 orë nga kërkesa për ${byId(state.medicines, r.medId)?.name ?? 'barin'}. Dërgoje përsëri nëse ende të duhet.`, `/patient/medicine/${r.medId}`);
  }
  return due.length + unanswered.length + old.length;
}

const isOldRequest = (r: MedRequest, now: number) => r.status === 'open' && r.createdAt + REQUEST_MS <= now;
/** When a pharmacy last answered "E kemi", by request and pharmacy. */
const hasAt = new Map<string, number>();
/** Requests whose patient already heard that no pharmacy has the medicine. */
const noneNotified = new Set<string>();

export function broadcastRequest(input: { medId: string; patientId: string; patientName: string }): MedRequest {
  const existing = state.requests.find(
    (r) => r.medId === input.medId && r.patientId === input.patientId && r.status === 'open',
  );
  if (existing) return existing;
  const sentTo = state.pharmacies.filter((p) => p.verification === 'verified').map((p) => p.id);
  const request: DemoRequest = {
    ...input,
    sentTo,
    id: uid('q'),
    km: 0.8,
    createdAt: Date.now(),
    answers: {},
    status: 'open',
  };
  setState((s) => ({ ...s, requests: [request, ...s.requests] }));
  const med = byId(state.medicines, input.medId);
  for (const pharmacyId of sentTo) {
    notify(pharmacyId, 'request', 'Kërkesë e re', `${shortName(input.patientName)} po kërkon ${med ? `${med.name} ${med.strength}` : 'një bar'}.`, '/pharmacy');
  }
  return request;
}

/** Medicines, by pharmacy, whose one box was put in stock by "E kemi" and whose count nobody has touched since. */
const boxesFromAnswer = new Set<string>();

/**
 * A pharmacy answers an open broadcast. "has" also marks at least one box in stock so the patient can reserve, and "no"
 * takes that box out again when this request had heard "has". It stays when it is held for somebody or promised to
 * another open request, or when the count was changed by hand since. When it goes, whoever reserved it meanwhile and
 * waits is refused and told why.
 */
export function answerRequest(requestId: string, pharmacyId: string, answer: 'has' | 'no'): boolean {
  const open = byId(state.requests, requestId);
  if (!open || open.status !== 'open' || isOldRequest(open, Date.now())) return false;
  if (byId(state.pharmacies, pharmacyId)?.verification !== 'verified' || !open.sentTo.includes(pharmacyId)) return false;
  if (answer === 'has') hasAt.set(requestId + ':' + pharmacyId, Date.now());
  const others = state.pharmacies.filter((p) => p.verification === 'verified' && open.sentTo.includes(p.id) && p.id !== pharmacyId);
  if (answer === 'no' && !noneNotified.has(requestId) && others.every((p) => open.answers[p.id] === 'no')) {
    noneNotified.add(requestId);
    notify(open.patientId, 'request', "Asnjëra s'e ka", `Barnatoret afër nuk e kanë ${byId(state.medicines, open.medId)?.name ?? 'barin'}. Kërkesa mbetet e hapur deri në ${hhmm(open.createdAt + REQUEST_MS)}. Të njoftojmë nëse e gjen ndonjëra.`, '/patient/mine');
  }
  if (answer === 'has' && open.answers[pharmacyId] !== 'has') {
    const med = byId(state.medicines, open.medId);
    const ph = byId(state.pharmacies, pharmacyId);
    notify(open.patientId, 'request', 'E kemi!', `${ph?.name ?? 'Një barnatore'} e ka ${med ? med.name : 'barin'}. Rezervoje para se të mbarojë.`, '/patient/mine');
  }
  const box = pharmacyId + ':' + open.medId;
  const promised = state.requests.some((r) => r.id !== requestId && r.medId === open.medId && r.status === 'open' &&
    !isOldRequest(r, Date.now()) && r.answers[pharmacyId] === 'has');
  if (answer === 'has' && !state.stock[pharmacyId]?.[open.medId]) boxesFromAnswer.add(box);
  let gone = false;
  setState((s) => {
    const req = byId(s.requests, requestId);
    if (!req) return s;
    const qty = s.stock[pharmacyId]?.[req.medId] ?? 0;
    const puts = answer === 'has' && qty === 0;
    const takes = answer === 'no' && req.answers[pharmacyId] === 'has' && !promised && qty === 1 && boxesFromAnswer.has(box) && !heldCount(s, pharmacyId, req.medId);
    const after = puts ? 1 : takes ? 0 : qty;
    gone = takes;
    const stockNext = after === qty ? s.stock : { ...s.stock, [pharmacyId]: { ...s.stock[pharmacyId], [req.medId]: after } };
    return withMovement(
      {
        ...s,
        stock: stockNext,
        requests: s.requests.map((r) =>
          r.id === requestId ? { ...r, answers: { ...r.answers, [pharmacyId]: answer } } : r,
        ),
      },
      {
        pharmacyId,
        medId: req.medId,
        before: qty,
        after,
        reason: 'request',
        by: `Përgjigje "${answer === 'has' ? 'E kemi' : 'Nuk e kemi'}" te një kërkesë`,
        at: Date.now(),
      },
    );
  });
  const waiting = gone ? state.reservations.filter((r) => r.pharmacyId === pharmacyId && r.medId === open.medId &&
    r.status === 'pending' && !isUnanswered(r, Date.now())) : [];
  for (const r of waiting) {
    patchReservation(r.id, ['pending'], { status: 'rejected', closedAt: Date.now() });
    notify(r.patientId, 'reservation', 'Rezervimi u refuzua', `${pharmacyName(r)} nuk e ka më ${medName(r)}. Provo një barnatore tjetër.`,
      `/patient/reservation/${r.id}`);
  }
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

/**
 * The stock can't go below the boxes held for confirmed reservations. Returns the quantity that was stored.
 * A change is written to the stock history with `by` (the pharmacy's name when not given).
 */
export function setStock(pharmacyId: string, medId: string, qty: number, by?: string, now = Date.now()): number {
  const stored = Math.max(heldCount(state, pharmacyId, medId), Math.max(0, Math.floor(qty)));
  return storeStock(pharmacyId, medId, stored, by, now);
}

function storeStock(pharmacyId: string, medId: string, stored: number, by: string | undefined, now: number): number {
  const before = state.stock[pharmacyId]?.[medId] ?? 0;
  boxesFromAnswer.delete(pharmacyId + ':' + medId);
  const who = by?.trim() || byId(state.pharmacies, pharmacyId)?.name || 'Barnatorja';
  setState((s) =>
    withMovement(
      { ...s, stock: { ...s.stock, [pharmacyId]: { ...s.stock[pharmacyId], [medId]: stored } } },
      { pharmacyId, medId, before, after: stored, reason: 'manual', by: who, at: now },
    ),
  );
  return stored;
}

/** For the notices to the account that booked: whose visit it is, when somebody else comes. */
const forWhom = (a: Appointment) => (a.bookedBy ? `për ${shortName(a.patientName)}, ` : '');

/** When each patient booked during the last hour, also what was cancelled since. */
const bookedAt = new Map<string, number[]>();

/** Books a slot. A slot that is booked already, or that is not one of the doctor's free slots, can't be booked. At most 5 ahead and 10 in an hour. */
export function bookAppointment(input: {
  doctorId: string;
  patientId: string;
  patientName: string;
  /** Who comes, when it is not the patient of the account. */
  forName?: string;
  start: number;
  reason: string;
}, now = Date.now()): BookResult {
  const { forName, ...own } = input;
  const visitor = forName?.trim();
  if (visitor !== undefined && (!visitor || visitor.length > 120)) throw new Error('invalid name');
  const doctor = byId(state.doctors, input.doctorId);
  if (doctor?.verification !== 'verified' || !freeSlots(state, input.doctorId, startOfDay(input.start)).includes(input.start)) {
    return { ok: false, reason: 'slot-taken' };
  }
  const upcoming = state.appointments.filter((a) => a.patientId === input.patientId && a.status === 'booked' && a.start > now);
  const lastHour = (bookedAt.get(input.patientId) ?? []).filter((time) => time >= now - HOUR);
  if (upcoming.length >= 5 || lastHour.length >= 10) throw new DataError('limit-reached');
  bookedAt.set(input.patientId, [...lastHour, now]);
  const appointment: Appointment = {
    ...own,
    ...(visitor ? { patientName: visitor, bookedBy: input.patientName } : {}),
    id: uid('a'),
    minutes: doctor.workingHours.slotMinutes,
    status: 'booked',
  };
  setState((s) => ({ ...s, appointments: [...s.appointments, appointment] }));
  const when = `${dayLabel(appointment.start)} në ${hhmm(appointment.start)}`;
  notify(doctor.id, 'appointment', 'Termin i ri', `${shortName(appointment.patientName)}, ${when}.`, '/doctor/week');
  notify(input.patientId, 'appointment', 'Termini u caktua', `${doctor.name}, ${forWhom(appointment)}${when}.`, '/patient/mine');
  return { ok: true, appointment };
}

const sameName = (a: string, b: string) => a.replace(/\s+/g, ' ').toLowerCase() === b.replace(/\s+/g, ' ').toLowerCase();

/** A suspended doctor no longer reads who came and why, until the admin restores the profile. */
export const treats = (doctorId: string) => byId(state.doctors, doctorId)?.verification === 'verified';

/** `list_earlier_visits` in the database has the same rules. One account can book for several people: their visits don't mix. */
export function earlierVisits(id: string, doctorId?: string): Appointment[] {
  const visit = byId(state.appointments, id);
  if (!visit?.patientId || visit.doctorId !== doctorId || !treats(doctorId)) return [];
  const from = new Date(visit.start);
  from.setFullYear(from.getFullYear() - 1);
  return state.appointments.filter((a) => a.doctorId === visit.doctorId && a.patientId === visit.patientId && a.status === 'done' &&
    a.start < visit.start && a.start >= from.getTime() && !a.bookedBy === !visit.bookedBy &&
    (!visit.bookedBy || sameName(a.patientName, visit.patientName))).sort((a, b) => b.start - a.start);
}

/** When each patient moved a visit in the last hour, like `app_private.appointment_moves` in the database. */
const movedAt = new Map<string, number[]>();

/** Moves a booked appointment to another free slot of the same doctor. When it can't, the old time stays. At most 10 in an hour. */
export function rescheduleAppointment(id: string, start: number, now = Date.now()): RescheduleResult {
  const a = byId(state.appointments, id);
  const doctor = a && byId(state.doctors, a.doctorId);
  if (!a || !doctor || a.status !== 'booked' || a.start - now < RESCHEDULE_NOTICE_MS) return { ok: false, reason: 'not-allowed' };
  if (!freeSlots(state, doctor.id, startOfDay(start)).includes(start)) return { ok: false, reason: 'slot-taken' };
  const lastHour = (movedAt.get(a.patientId) ?? []).filter((time) => time >= now - HOUR);
  if (lastHour.length >= 10) throw new DataError('limit-reached');
  movedAt.set(a.patientId, [...lastHour, now]);
  const appointment: Appointment = { ...a, start, minutes: doctor.workingHours.slotMinutes };
  setState((s) => ({ ...s, appointments: s.appointments.map((x) => (x.id === id ? appointment : x)) }));
  const when = (time: number) => `${dayLabel(time)} në ${hhmm(time)}`;
  notify(doctor.id, 'appointment', 'Termini u zhvendos', `${shortName(a.patientName)}: nga ${when(a.start)}, tani ${when(start)}.`, '/doctor/week');
  return { ok: true, appointment };
}

/**
 * The doctor sets the working days and hours. Appointments already booked stay, even outside the new hours;
 * `outsideHours` says how many upcoming ones are, so the doctor can deal with them.
 */
export function setWorkingHours(doctorId: string, hours: WorkingHours, now = Date.now()): SetHoursResult {
  if (!byId(state.doctors, doctorId)) return { ok: false, reason: 'not-found' };
  if (!validWorkingHours(hours)) return { ok: false, reason: 'invalid' };
  const next: WorkingHours = { slotMinutes: hours.slotMinutes, days: hours.days.map((d) => (d ? { ...d } : null)) };
  const wasFull = !firstOpenSlot(doctorId, now);
  setState((s) => ({ ...s, doctors: s.doctors.map((d) => (d.id === doctorId ? { ...d, workingHours: next } : d)) }));
  if (wasFull) announceOpenings(doctorId, now);
  const outsideHours = state.appointments.filter(
    (a) =>
      a.doctorId === doctorId &&
      (a.status === 'booked' || a.status === 'arrived') &&
      a.start > now &&
      !fitsWorkingHours(next, a.start, a.minutes ?? 30),
  ).length;
  return { ok: true, outsideHours };
}

/** The statuses an appointment can move from, for each new status. */
const APPOINTMENT_FROM: Record<Exclude<AppointmentStatus, 'booked'>, AppointmentStatus[]> = {
  // From noshow only on the day of the visit.
  arrived: ['booked', 'noshow'],
  noshow: ['booked'],
  done: ['arrived'],
  cancelled: ['booked'],
};

/** Moves an appointment to a new status. Returns false when it is missing or can't move there. */
export function setAppointmentStatus(id: string, status: Exclude<AppointmentStatus, 'booked'>): boolean {
  const a = byId(state.appointments, id);
  if (!a || !APPOINTMENT_FROM[status].includes(a.status)) return false;
  if (a.status === 'noshow' && startOfDay(a.start) !== startOfDay(Date.now())) return false;
  setState((s) => ({
    ...s,
    appointments: s.appointments.map((x) => (x.id === id ? { ...x, status, ...(status === 'cancelled' ? { cancelledBy: 'patient' as const } : {}) } : x)),
  }));
  if (status === 'cancelled') {
    notify(a.doctorId, 'appointment', 'Termini u anulua', `${shortName(a.patientName)} e anuloi terminin e ${dayLabel(a.start)} në ${hhmm(a.start)}.`, '/doctor/week');
  }
  return true;
}

/** The doctor cancels an appointment that has not started yet. The slot is free again and the patient gets the reason. */
export function cancelAppointmentByDoctor(id: string, reason: string, now = Date.now()): boolean {
  const text = reason.trim();
  if (!text || text.length > 120) throw new Error('invalid reason');
  const a = byId(state.appointments, id);
  const doctor = a && byId(state.doctors, a.doctorId);
  if (!a || !doctor || a.status !== 'booked' || a.start <= now) return false;
  setState((s) => ({
    ...s,
    appointments: s.appointments.map((x) => (x.id === id
      ? { ...x, status: 'cancelled' as const, cancelledBy: 'doctor' as const, cancelReason: text } : x)),
  }), false);
  if (a.patientId) {
    notify(a.patientId, 'appointment', 'Mjeku e anuloi terminin',
      `${doctor.name}, ${forWhom(a)}${dayLabel(a.start)} në ${hhmm(a.start)}. Arsyeja: ${text}`, `/patient/doctor/${doctor.id}`);
  }
  return true;
}

// ---------- waiting list ----------

const WAITLIST_MS = 30 * 24 * HOUR;
/** The least time between "Ka orë të lira" and the last notice for the same doctor. */
const OPENINGS_EVERY_MS = 6 * HOUR;

export function waiting(doctorId: string, now = Date.now()) {
  return state.waitlist.filter((w) => w.doctorId === doctorId && w.createdAt > now - WAITLIST_MS);
}

export function joinWaitlist(doctorId: string, patientId: string, now = Date.now()): boolean {
  if (byId(state.doctors, doctorId)?.verification !== 'verified') return false;
  const notifiedAt = state.waitlist.find((w) => w.doctorId === doctorId && w.patientId === patientId)?.notifiedAt;
  leaveWaitlist(doctorId, patientId);
  setState((s) => ({ ...s, waitlist: [...s.waitlist, { doctorId, patientId, createdAt: now, notifiedAt }] }));
  return true;
}

export function leaveWaitlist(doctorId: string, patientId: string) {
  setState((s) => ({ ...s, waitlist: s.waitlist.filter((w) => w.doctorId !== doctorId || w.patientId !== patientId) }));
}

/** These patients know that the doctor has a free hour. */
function markNotified(doctorId: string, patientIds: string[], now: number) {
  setState((s) => ({
    ...s,
    waitlist: s.waitlist.map((w) => (w.doctorId === doctorId && patientIds.includes(w.patientId) ? { ...w, notifiedAt: now } : w)),
  }));
}

/**
 * Runs after every change to the appointments, like the trigger in the database, so each way to release a slot counts.
 * Booking takes the patient off that doctor's list. A released slot that can be booked is announced to everybody on it,
 * unless the doctor cancelled: then the doctor is not there at that hour.
 */
function updateWaitlist(before: Appointment[], announce: boolean) {
  const old = new Map(before.map((a) => [a.id, a]));
  for (const a of state.appointments) {
    const was = old.get(a.id);
    if (!was) {
      leaveWaitlist(a.doctorId, a.patientId);
      continue;
    }
    if (!announce || was.status === 'cancelled' || (a.status !== 'cancelled' && a.start === was.start)) continue;
    const doctor = byId(state.doctors, was.doctorId);
    const end = was.start + (was.minutes ?? 30) * MIN;
    const slot = freeSlots(state, was.doctorId, startOfDay(was.start))
      .find((t) => t < end && was.start < t + (doctor?.workingHours.slotMinutes ?? 30) * MIN);
    if (!doctor || doctor.verification !== 'verified' || slot === undefined) continue;
    // Whoever gave the slot up is not told, but counts as told.
    const patients = waiting(doctor.id).map((w) => w.patientId);
    markNotified(doctor.id, patients, Date.now());
    for (const patientId of patients) {
      if (patientId === was.patientId) continue;
      notify(patientId, 'appointment', 'U lirua një orë',
        `${doctor.name}, ${dayLabel(slot)} në ${hhmm(slot)}. E merr ai që e cakton i pari.`, `/patient/doctor/${doctor.id}`);
    }
  }
}

/** The first free hour in the 7 days the app shows, without the hours the doctor cancelled. */
function firstOpenSlot(doctorId: string, now = Date.now()): number | undefined {
  const step = (byId(state.doctors, doctorId)?.workingHours.slotMinutes ?? 30) * MIN;
  const away = state.appointments.filter((a) => a.doctorId === doctorId && a.cancelledBy === 'doctor');
  const day = new Date(startOfDay(now));
  for (let i = 0; i < 7; i++) {
    const slot = freeSlots(state, doctorId, day.getTime())
      .find((t) => !away.some((a) => a.start < t + step && t < a.start + (a.minutes ?? 30) * MIN));
    if (slot !== undefined) return slot;
    day.setDate(day.getDate() + 1);
  }
  return undefined;
}

/**
 * The doctor had no free hour and now has one. The database does this with a job that runs every 5 minutes, in the daytime,
 * and tells later whoever heard something in the last 6 hours. The demo has no job, so here they are left out.
 */
function announceOpenings(doctorId: string, now = Date.now()) {
  const doctor = byId(state.doctors, doctorId);
  const slot = firstOpenSlot(doctorId, now);
  if (doctor?.verification !== 'verified' || slot === undefined) return;
  const patients = waiting(doctorId, now).filter((w) => now - (w.notifiedAt ?? -Infinity) >= OPENINGS_EVERY_MS).map((w) => w.patientId);
  markNotified(doctorId, patients, now);
  for (const patientId of patients) {
    notify(patientId, 'appointment', 'Ka orë të lira',
      `${doctor.name}, ora e parë: ${dayLabel(slot)} në ${hhmm(slot)}. E merr ai që e cakton i pari.`, `/patient/doctor/${doctorId}`);
  }
}

// ---------- accounts ----------

/** Accounts created in this session. The test accounts live in src/config/test-users.ts. */
export type Account = {
  id: string;
  role: Role;
  name: string;
  email: string;
  password: string;
  /** The pharmacy or doctor record a pharmacy or doctor account manages. */
  linkedId?: string;
  phone?: string;
  proposedLocation?: Coords;
};
const accounts: Account[] = [];
/** The licence file of each registration made in this session: null until it is uploaded. */
const licenseFiles = new Map<string, LicenseFile | null>();
const fixtures = new Map(Object.values(TEST_USERS).map((user) => [user.role, { ...user, password: TEST_PASSWORD }]));

export const findAccount = (email: string) => accounts.find((a) => a.email === email);

export function findFixtureAccount(role: Role, email?: string): Account | undefined {
  return email === undefined || findTestUser(role, email) ? fixtures.get(role) : undefined;
}

export function addAccount(input: { name: string; email: string; password: string }): Account {
  const account: Account = { id: uid('u'), role: 'patient', ...input };
  accounts.push(account);
  return account;
}

type LicenseInput = { number: string; fileName: string; responsible: string };

/** A new pharmacy account with its pharmacy profile. The profile is `pending` until the admin approves it. */
export function addPharmacyAccount(input: {
  email: string;
  password: string;
  ownerName: string;
  name: string;
  address: string;
  phone: string;
  license: LicenseInput;
  latitude?: number;
  longitude?: number;
}): { account: Account; pharmacy: Pharmacy } {
  const proposedLocation = registrationCoords(input.latitude, input.longitude);
  const pharmacy: Pharmacy = {
    id: uid('ph'),
    name: input.name,
    address: input.address,
    phone: input.phone,
    km: 1.5,
    hours: '08:00–20:00',
    onDuty: false,
    verification: 'pending',
    license: { ...input.license, submittedAt: Date.now() },
  };
  const account: Account = {
    id: uid('u'),
    role: 'pharmacy',
    name: input.ownerName,
    email: input.email,
    password: input.password,
    linkedId: pharmacy.id,
    proposedLocation,
  };
  accounts.push(account);
  licenseFiles.set(pharmacy.id, null);
  setState((s) => ({ ...s, pharmacies: [...s.pharmacies, pharmacy] }));
  notify(ADMIN_RECIPIENT, 'verification', 'Verifikim i ri', `${pharmacy.name} pret verifikim.`, '/admin/verify');
  return { account, pharmacy };
}

/** A new doctor account with its doctor profile. The profile is `pending` until the admin approves it. */
export function addDoctorAccount(input: {
  email: string;
  password: string;
  name: string;
  specialty: string;
  clinic: string;
  address: string;
  phone: string;
  price: number;
  license: LicenseInput;
  latitude?: number;
  longitude?: number;
}): { account: Account; doctor: Doctor } {
  const proposedLocation = registrationCoords(input.latitude, input.longitude);
  const doctor: Doctor = {
    id: uid('d'),
    name: input.name,
    specialty: input.specialty,
    clinic: input.clinic,
    address: input.address,
    phone: input.phone,
    km: 1.5,
    price: input.price,
    rating: 0,
    verification: 'pending',
    workingHours: defaultWorkingHours(),
    license: { ...input.license, submittedAt: Date.now() },
  };
  const account: Account = {
    id: uid('u'),
    role: 'doctor',
    name: input.name,
    email: input.email,
    password: input.password,
    linkedId: doctor.id,
    proposedLocation,
  };
  accounts.push(account);
  licenseFiles.set(doctor.id, null);
  setState((s) => ({ ...s, doctors: [...s.doctors, doctor] }));
  notify(ADMIN_RECIPIENT, 'verification', 'Verifikim i ri', `${doctor.name} pret verifikim.`, '/admin/verify');
  return { account, doctor };
}

// ---------- admin: verification and the medicine catalogue ----------

/** Admin decision on a pending registration. Only a `pending` profile with a licence can be decided. Returns whether it changed. */
export function decideVerification(
  kind: VerificationKind,
  id: string,
  decision: 'verified' | 'rejected',
  note?: string,
  now = Date.now(),
): boolean {
  const list: (Pharmacy | Doctor)[] = kind === 'pharmacy' ? state.pharmacies : state.doctors;
  const profile = list.find((x) => x.id === id);
  if (!profile || profile.verification !== 'pending' || !profile.license) return false;
  const next = {
    ...profile,
    verification: decision,
    license: { ...profile.license, decidedAt: now, note: decision === 'rejected' ? note : undefined },
  };
  setState((s) =>
    kind === 'pharmacy'
      ? { ...s, pharmacies: s.pharmacies.map((x) => (x.id === id ? (next as Pharmacy) : x)) }
      : { ...s, doctors: s.doctors.map((x) => (x.id === id ? (next as Doctor) : x)) },
  );
  const route = kind === 'pharmacy' ? '/pharmacy/profile' : '/doctor/profile';
  if (decision === 'verified') {
    notify(id, 'verification', 'Profili u miratua', 'Licenca u verifikua. Profili yt tani shfaqet te pacientët.', route);
  } else {
    notify(id, 'verification', 'Verifikimi u refuzua', note ? `Arsyeja: ${note}` : 'Licenca nuk u pranua.', route);
  }
  return true;
}

/** Moves a profile with a licence from one status to another. */
function changeProviderStatus(
  kind: VerificationKind, id: string, from: VerificationStatus, to: VerificationStatus, license: Partial<License>,
): Pharmacy | Doctor | null {
  const list: (Pharmacy | Doctor)[] = kind === 'pharmacy' ? state.pharmacies : state.doctors;
  const profile = list.find((x) => x.id === id);
  if (!profile?.license || profile.verification !== from) return null;
  const patch = { verification: to, license: { ...profile.license, ...license } };
  setState((s) =>
    kind === 'pharmacy'
      ? { ...s, pharmacies: s.pharmacies.map((x) => (x.id === id ? { ...x, ...patch, onDuty: to === 'verified' && x.onDuty } : x)) }
      : { ...s, doctors: s.doctors.map((x) => (x.id === id ? { ...x, ...patch } : x)) },
  );
  return profile;
}

/** The admin suspends an approved profile. Patients with something open there are told, but not why. */
export function suspendProvider(kind: VerificationKind, id: string, reason: string, now = Date.now()): boolean {
  const profile = changeProviderStatus(kind, id, 'verified', 'suspended', { decidedAt: now, note: reason });
  if (!profile) return false;
  if (kind === 'pharmacy') {
    for (const r of state.reservations.filter((x) => x.pharmacyId === id)) cancelReservation(r.id, 'pharmacy', now);
  } else {
    const upcoming = state.appointments.filter((a) =>
      a.doctorId === id && a.start >= now && (a.status === 'booked' || a.status === 'arrived'));
    setState((s) => ({
      ...s,
      appointments: s.appointments.map((a) => (upcoming.includes(a)
        ? { ...a, status: 'cancelled' as const, cancelledBy: 'profile' as const } : a)),
    }));
    for (const a of upcoming) {
      notify(a.patientId, 'appointment', 'Termini u anulua',
        `${profile.name} nuk pranon pacientë për momentin. U anulua termini: ${dayLabel(a.start)} në ${hhmm(a.start)}. Cakto te një mjek tjetër.`,
        '/patient/doctors');
    }
  }
  notify(id, 'verification', 'Profili u pezullua', `Arsyeja: ${reason}`, `/${kind}/profile`);
  return true;
}

/** Suspended licences whose account was deleted. The database keeps them for 2 years, only for the admin. */
let suspendedLicenses: { kind: VerificationKind; key: string; name: string; reason: string; at: number }[] = [];
const licenseKey = (number: string) => number.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function keepSuspendedLicense(kind: VerificationKind, id: string) {
  const profile = byId<Pharmacy | Doctor>(kind === 'pharmacy' ? state.pharmacies : state.doctors, id);
  const key = licenseKey(profile?.license?.number ?? '');
  if (!key || profile?.verification !== 'suspended' || !profile.license) return;
  const { note = '', decidedAt = Date.now() } = profile.license;
  suspendedLicenses = [...suspendedLicenses, { kind, key, name: profile.name, reason: note, at: decidedAt }];
}

/** The latest suspension of the same licence on another profile, deleted or still there. */
export function suspendedBefore(kind: VerificationKind, number: string, id: string) {
  const key = licenseKey(number);
  const live = (kind === 'pharmacy' ? state.pharmacies : state.doctors).flatMap((p: Pharmacy | Doctor) =>
    p.id !== id && p.verification === 'suspended' && p.license && licenseKey(p.license.number) === key
      ? [{ name: p.name, reason: p.license.note ?? '', at: p.license.decidedAt ?? 0 }] : []);
  const deleted = suspendedLicenses.filter((l) => l.kind === kind && l.key === key)
    .map(({ name, reason, at }) => ({ name, reason, at }));
  return key ? [...live, ...deleted].sort((a, b) => b.at - a.at)[0] : undefined;
}

export function restoreProvider(kind: VerificationKind, id: string, now = Date.now()): boolean {
  if (!changeProviderStatus(kind, id, 'suspended', 'verified', { decidedAt: now, note: undefined })) return false;
  notify(id, 'verification', 'Profili u rikthye', 'Profili yt shfaqet përsëri te pacientët.', `/${kind}/profile`);
  return true;
}

export function addMedicine(input: MedicineInput): MedicineWrite {
  if (!input.name.trim()) return { ok: false, reason: 'missing-name' };
  const medicine: Medicine = { ...input, id: uid('m') };
  if (state.medicines.some((m) => medicineKey(m) === medicineKey(medicine))) return { ok: false, reason: 'duplicate' };
  setState((s) => ({ ...s, medicines: [...s.medicines, medicine] }));
  return { ok: true, medicine };
}

export function updateMedicine(id: string, input: MedicineInput): MedicineWrite {
  const old = byId(state.medicines, id);
  if (!old) return { ok: false, reason: 'not-found' };
  if (!input.name.trim()) return { ok: false, reason: 'missing-name' };
  const medicine: Medicine = { ...old, ...input, id };
  // Switching "Me recetë" off states the status, and so does confirming it, as in the database.
  if (!medicine.rx || input.rxKnown) delete medicine.rxKnown;
  if (state.medicines.some((m) => m.id !== id && medicineKey(m) === medicineKey(medicine))) {
    return { ok: false, reason: 'duplicate' };
  }
  setState((s) => ({ ...s, medicines: s.medicines.map((m) => (m.id === id ? medicine : m)) }));
  return { ok: true, medicine };
}

/** A medicine that a reservation or request refers to, or that a pharmacy still has on the shelf, stays in the catalogue. */
export function removeMedicine(id: string): RemoveMedicineResult {
  if (!byId(state.medicines, id)) return 'not-found';
  const used =
    state.reservations.some((r) => r.medId === id) ||
    state.requests.some((r) => r.medId === id) ||
    Object.values(state.stock).some((shelf) => (shelf[id] ?? 0) > 0);
  if (used) return 'in-use';
  for (const [barcode, medId] of barcodes) if (medId === id) barcodes.delete(barcode);
  personalLists.removeFavorite('medicine', id);
  savedByUser = Object.fromEntries(Object.entries(savedByUser).map(([user, list]) => [user, list.filter((item) => item.medId !== id)]));
  setState((s) => ({ ...s, medicines: s.medicines.filter((m) => m.id !== id) }));
  return 'ok';
}

// ---------- notifications ----------

/** Marks one notification read. Returns false when it does not exist. */
export function markRead(id: string): boolean {
  if (!byId(state.notifications, id)) return false;
  setState((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) }));
  return true;
}

export function markAllRead(recipientId: string) {
  if (!state.notifications.some((n) => n.recipientId === recipientId && !n.read)) return;
  setState((s) => ({
    ...s,
    notifications: s.notifications.map((n) => (n.recipientId === recipientId ? { ...n, read: true } : n)),
  }));
}

function changed() {
  setState((s) => s);
}

export function stockUpdatedAt(s: State, pharmacyId: string, medId: string): number | undefined {
  return s.stockHistory.find((m) => m.pharmacyId === pharmacyId && m.medId === medId)?.at ??
    (seed.stock[pharmacyId]?.[medId] !== undefined ? now - 12 * MIN : undefined);
}

export function listPharmacyAvailability(pharmacyId: string): PharmacyMedicineAvailability[] {
  if (!byId(state.pharmacies, pharmacyId)) return [];
  const at = Date.now();
  return state.medicines
    .map((medicine) => ({
      medicine,
      qty: Math.max(0, (state.stock[pharmacyId]?.[medicine.id] ?? 0) - activeHolds(pharmacyId, medicine.id, at)),
      updatedAt: stockUpdatedAt(state, pharmacyId, medicine.id),
    }))
    .filter(({ qty }) => qty > 0);
}

function activeHolds(pharmacyId: string, medId: string, at: number): number {
  return state.reservations.filter((r) => r.pharmacyId === pharmacyId && r.medId === medId &&
    r.status === 'confirmed' && (r.expiresAt ?? 0) > at).length;
}

export function adjustStock(pharmacyId: string, medId: string, delta: number, by?: string): number {
  if (!byId(state.pharmacies, pharmacyId) || !byId(state.medicines, medId)) throw new DataError('not-allowed');
  if (!Number.isInteger(delta) || delta < -2147483648 || delta > 2147483647) throw new DataError('unknown');
  const qty = (state.stock[pharmacyId]?.[medId] ?? 0) + delta;
  if (qty > 2147483647) throw new DataError('unknown');
  const at = Date.now();
  return storeStock(pharmacyId, medId, Math.max(activeHolds(pharmacyId, medId, at), qty), by, at);
}

function changePharmacy(id: string, patch: Partial<Pharmacy>): ActionResult {
  if (!byId(state.pharmacies, id)) return 'not-allowed';
  setState((s) => ({ ...s, pharmacies: s.pharmacies.map((p) => p.id === id ? { ...p, ...patch } : p) }));
  return 'ok';
}

export function setOnDuty(id: string, onDuty: boolean): ActionResult {
  return changePharmacy(id, { onDuty });
}

export function updatePharmacyContact(id: string, contact: PharmacyContact): ActionResult {
  const phone = contact.phone.trim();
  const hours = contact.hours.trim();
  if ([...phone].length > 40 || [...hours].length > 120) throw new DataError('unknown');
  return changePharmacy(id, { phone, hours });
}

export function findReservationByCode(pharmacyId: string, code: string): Reservation | undefined {
  const trimmed = code.trim();
  if (!/^[0-9]{4}$/.test(trimmed) || byId(state.pharmacies, pharmacyId)?.verification !== 'verified') return;
  const cutoff = Date.now();
  if (codesBlocked(pharmacyId, cutoff)) throw new DataError('too-many-attempts');
  const found = state.reservations.find((r) =>
    r.pharmacyId === pharmacyId && r.code === trimmed && r.status === 'confirmed' && (r.expiresAt ?? 0) > cutoff,
  );
  if (found) return found;
  wrongCodes.push({ pharmacyId, at: cutoff });
  // The wrong code that closes the lock already says so.
  if (codesBlocked(pharmacyId, cutoff)) throw new DataError('too-many-attempts');
}

/**
 * Made-up barcodes for showing the scanner (docs/DEMO.md). They start with 20, which shops may use for
 * themselves, so none belongs to a real pack.
 */
const barcodes = new Map<string, string>([
  ['2000000000015', 'm1'],
  ['2000000000022', 'm2'],
  ['2000000000039', 'm3'],
]);

export function findMedicineByBarcode(barcode: string): Medicine | null {
  const id = barcodes.get(barcode.trim());
  return byId(state.medicines, id ?? '') ?? null;
}

/** Only the admin: the catalogue is shared by every pharmacy. */
export function addMedicineBarcode(account: Account | undefined, medicineId: string, barcode: string): ActionResult {
  const trimmed = barcode.trim();
  if (account?.role !== 'admin' || !/^[0-9]{8,14}$/.test(trimmed) || !byId(state.medicines, medicineId)) return 'not-allowed';
  const previous = barcodes.get(trimmed);
  if (previous && previous !== medicineId) return 'not-allowed';
  barcodes.set(trimmed, medicineId);
  changed();
  return 'ok';
}

// ---------- saved medicines ----------

/** Saved medicines per account id (the demo has one signed-in person at a time, so each account keeps its own list). */
let savedByUser: Record<string, SavedMedicine[]> = {};

export function listSavedMedicines(userId: string | undefined): SavedMedicine[] {
  return userId ? (savedByUser[userId] ?? []).slice() : [];
}

export function setSavedMedicine(userId: string | undefined, medId: string, on: boolean): ActionResult {
  if (!userId) return 'not-allowed';
  const list = savedByUser[userId] ?? [];
  if (on) {
    if (!byId(state.medicines, medId)) return 'not-allowed';
    if (!list.some((item) => item.medId === medId)) {
      savedByUser = { ...savedByUser, [userId]: [{ medId, savedAt: Date.now(), notify: false }, ...list] };
    }
  } else {
    savedByUser = { ...savedByUser, [userId]: list.filter((item) => item.medId !== medId) };
  }
  changed();
  return 'ok';
}

export function setSavedNotify(userId: string | undefined, medId: string, on: boolean): ActionResult {
  const list = userId ? savedByUser[userId] : undefined;
  if (!userId || !list?.some((item) => item.medId === medId)) return 'not-allowed';
  savedByUser = { ...savedByUser, [userId]: list.map((item) => (item.medId === medId ? { ...item, notify: on } : item)) };
  changed();
  return 'ok';
}

// ---------- notifications for saved medicines ----------

/** The "Njoftimet për barnat e ruajtura" setting per account id. Missing = off. */
let alertsByUser: Record<string, MedicineAlertSettings> = {};
/** "user|medicine|pharmacy|day" of the notifications already sent: at most one per medicine per pharmacy per day. */
const alertedToday = new Set<string>();

export function getMedicineAlerts(userId: string | undefined): MedicineAlertSettings {
  return { ...DEFAULT_MEDICINE_ALERTS, ...(userId ? alertsByUser[userId] : undefined) };
}

export function setMedicineAlerts(userId: string | undefined, settings: MedicineAlertSettings): ActionResult {
  if (!userId || !ALERT_RADIUS_OPTIONS.includes(settings.radiusKm)) return 'not-allowed';
  const hasPoint = settings.latitude !== undefined || settings.longitude !== undefined;
  if (hasPoint && !validCoordinates(settings.latitude, settings.longitude)) return 'not-allowed';
  alertsByUser = {
    ...alertsByUser,
    [userId]: {
      enabled: settings.enabled,
      radiusKm: settings.radiusKm,
      ...(hasPoint ? { latitude: roundCoordinate(settings.latitude!), longitude: roundCoordinate(settings.longitude!) } : {}),
    },
  };
  changed();
  return 'ok';
}

/**
 * A pharmacy that had none of a medicine now has some (0 -> more): tell every patient who saved it, asked to be told,
 * turned the account setting on and lives within their radius. The backend does the same in a trigger on pharmacy_stock.
 */
function announceArrivals(before: State, after: State) {
  const added = after.stockHistory.length - before.stockHistory.length;
  if (added <= 0 || !Object.keys(alertsByUser).length) return;
  for (const move of after.stockHistory.slice(0, added)) {
    if (move.before !== 0 || move.after <= 0) continue;
    const pharmacy = byId(after.pharmacies, move.pharmacyId);
    const medicine = byId(after.medicines, move.medId);
    if (!pharmacy || !medicine || pharmacy.verification !== 'verified') continue;
    for (const [userId, list] of Object.entries(savedByUser)) {
      const settings = alertsByUser[userId];
      if (!settings?.enabled || !list.some((item) => item.medId === move.medId && item.notify)) continue;
      const from = settings.latitude !== undefined && settings.longitude !== undefined
        ? { latitude: settings.latitude, longitude: settings.longitude }
        : CITY_CENTER;
      const away = distanceKm(from, pharmacy);
      if (away > settings.radiusKm) continue;
      const key = [userId, move.medId, move.pharmacyId, new Date(move.at).toDateString()].join('|');
      if (alertedToday.has(key)) continue;
      alertedToday.add(key);
      notify(
        userId, 'stock', 'Bari i ruajtur ka në stok',
        `${medicine.name} tani ka në ${pharmacy.name} · ${km(away)}`,
        `/patient/medicine/${medicine.id}`,
      );
    }
  }
}

const personalLists = createPersonalLists(changed);
export const { listFavorites, listRecentSearches, addRecentSearch, clearRecentSearches } = personalLists;

export function setFavorite(kind: FavoriteKind, targetId: string, on: boolean): ActionResult {
  const visible = kind === 'medicine'
    ? byId(state.medicines, targetId)
    : kind === 'pharmacy'
      ? byId(state.pharmacies, targetId)?.verification === 'verified'
      : byId(state.doctors, targetId)?.verification === 'verified';
  return on && !visible ? 'not-allowed' : personalLists.setFavorite(kind, targetId, on);
}

let timeOff: TimeOff[] = [];
const validEpoch = (t: number) => Number.isInteger(t) && t >= -62135596800000 && t <= 253402300799999;

export function addTimeOff(doctorId: string, start: number, end: number, note?: string): AddTimeOffResult {
  if (!byId(state.doctors, doctorId)) return { ok: false, reason: 'not-allowed' };
  const text = note?.trim() || undefined;
  if (!validEpoch(start) || !validEpoch(end) || end <= start || [...(text ?? '')].length > 250) {
    return { ok: false, reason: 'invalid' };
  }
  const occupied = state.appointments.some((a) =>
    a.doctorId === doctorId && (a.status === 'booked' || a.status === 'arrived') &&
    a.start < end && start < a.start + (a.minutes ?? 30) * MIN,
  );
  if (occupied) return { ok: false, reason: 'has-appointments' };
  const id = uid('off');
  timeOff.push({ id, doctorId, start, end, note: text });
  changed();
  return { ok: true, id };
}

export function removeTimeOff(id: string): ActionResult {
  const period = byId(timeOff, id);
  if (!period) return 'not-allowed';
  const wasFull = !firstOpenSlot(period.doctorId);
  timeOff = timeOff.filter((other) => other.id !== id);
  changed();
  if (wasFull) announceOpenings(period.doctorId);
  return 'ok';
}

export function listTimeOff(doctorId: string, from: number, to: number): TimeOff[] {
  if (!validEpoch(from) || !validEpoch(to) || from >= to) return [];
  return timeOff.filter((period) => period.doctorId === doctorId && period.start < to && from < period.end)
    .sort((a, b) => a.start - b.start);
}

/**
 * Where a pharmacy or doctor is on the map. `confirmed` once the admin has set it (fixtures come confirmed);
 * otherwise `coords` is the point suggested at signup, if any.
 */
export function providerLocation(id: string): { confirmed: boolean; coords?: Coords } {
  const confirmed = coordsOf(id);
  if (confirmed) return { confirmed: true, coords: confirmed };
  return {
    confirmed: false,
    coords: accounts.find((a) => a.linkedId === id)?.proposedLocation ?? SUGGESTED_COORDS[id],
  };
}

export function setProfileLocation(kind: VerificationKind, id: string, latitude: number, longitude: number): ActionResult {
  if (!validCoordinates(latitude, longitude)) return 'not-allowed';
  const field = kind === 'pharmacy' ? 'pharmacies' : 'doctors';
  if (!byId<Pharmacy | Doctor>(state[field], id)) return 'not-allowed';
  const account = accounts.find((a) => a.linkedId === id);
  if (account) delete account.proposedLocation;
  rememberCoords(id, { latitude, longitude });
  if (kind === 'pharmacy') return changePharmacy(id, { latitude, longitude });
  setState((s) => ({ ...s, doctors: s.doctors.map((d) => d.id === id ? { ...d, latitude, longitude } : d) }));
  return 'ok';
}

export function updatePassword(account: Account | undefined, password: string): UpdatePasswordResult {
  if (password.length < MIN_PASSWORD_LENGTH) return 'weak-password';
  if (!account || account.password === password) return 'not-allowed';
  account.password = password;
  changed();
  return 'ok';
}

export function uploadLicense(account: Account | undefined, file: LicenseUpload): UploadLicenseResult {
  if (!validLicenseFile(file)) return 'invalid-file';
  const id = account?.linkedId;
  if (!account || !id || (account.role !== 'pharmacy' && account.role !== 'doctor')) return 'not-allowed';
  const field = account.role === 'doctor' ? 'doctors' : 'pharmacies';
  const provider = byId<Pharmacy | Doctor>(state[field], id);
  // Only while it waits: after a refusal it is `resubmitLicense`, and a suspended one stays as it is.
  if (!provider?.license || provider.verification !== 'pending') return 'not-allowed';
  licenseFiles.set(id, { url: file.uri ?? null, mimeType: file.mimeType });
  const license = { ...provider.license, fileName: file.name.trim() };
  if (account.role === 'doctor') setState((s) => ({ ...s, doctors: s.doctors.map((d) => d.id === id ? { ...d, license } : d) }));
  else changePharmacy(id, { license });
  return 'ok';
}

/** The same rules as on the server: consent first, only an approved doctor, only a clean and small picture. */
export function setDoctorPhoto(
  account: Account | undefined, photo: PhotoUpload, consent: boolean, now = Date.now(),
): SetPhotoResult {
  if (!consent) return 'needs-consent';
  const file = cleanPhoto(photo.data);
  if (!file || file.data.byteLength > MAX_PHOTO_BYTES) return 'invalid-file';
  const id = account?.role === 'doctor' ? account.linkedId : undefined;
  if (!id || byId(state.doctors, id)?.verification !== 'verified') return 'not-allowed';
  changePhoto(id, { photo: { id: uid('photo'), url: photo.uri }, photoConsentAt: now });
  return 'ok';
}

function changePhoto(id: string, patch: Pick<Doctor, 'photo' | 'photoConsentAt'>) {
  setState((s) => ({ ...s, doctors: s.doctors.map((d) => d.id === id ? { ...d, ...patch } : d) }));
}

export function removeDoctorPhoto(account: Account | undefined, id: string): ActionResult {
  const doctor = byId(state.doctors, id);
  const admin = account?.role === 'admin';
  if (!doctor || !(admin ? doctor.photo : account?.role === 'doctor' && account.linkedId === id)) return 'not-allowed';
  changePhoto(id, { photo: undefined, photoConsentAt: undefined });
  if (admin) {
    notify(id, 'verification', 'Fotografia u hoq',
      'Administratori e hoqi fotografinë tënde. Mund të vendosësh një tjetër te Profili.', '/doctor/profile');
  }
  return 'ok';
}

/** Why each profile was refused the last time it was sent again. Only the admin sees it, while the licence waits. */
const refusals = new Map<string, { reason: string; at: number }>();
export const refusedBefore = (profile: Pharmacy | Doctor) =>
  (profile.verification === 'pending' ? refusals.get(profile.id) : undefined);

/** A refused pharmacy or doctor sends the licence again, corrected. A suspended one can't: it waits for the admin. */
export function resubmitLicense(
  account: Account | undefined, number: string, file: LicenseUpload, now = Date.now(),
): ResubmitLicenseResult {
  if (!validLicenseNumber(number)) return 'invalid-number';
  if (!validLicenseFile(file)) return 'invalid-file';
  const id = account?.linkedId;
  if (!id || (account.role !== 'pharmacy' && account.role !== 'doctor')) return 'not-allowed';
  const refused = byId<Pharmacy | Doctor>(account.role === 'doctor' ? state.doctors : state.pharmacies, id)?.license;
  const profile = changeProviderStatus(account.role, id, 'rejected', 'pending', {
    number: number.trim(), fileName: file.name.trim(), submittedAt: now, decidedAt: undefined, note: undefined,
  });
  if (!profile) return 'not-allowed';
  licenseFiles.set(id, { url: file.uri ?? null, mimeType: file.mimeType });
  refusals.set(id, { reason: refused?.note ?? '', at: refused?.decidedAt ?? now });
  notify(ADMIN_RECIPIENT, 'verification', 'Verifikim i ri', `${profile.name} e dërgoi përsëri licencën dhe pret verifikim.`, '/admin/verify');
  return 'ok';
}

/** The sample profiles came with a licence but no file behind it: there is nothing to open. */
export function licenseFile(account: Account | undefined, kind: VerificationKind, id: string): LicenseFile | null {
  if (!account || (account.role !== 'admin' && account.linkedId !== id)) return null;
  const provider = kind === 'pharmacy' ? byId(state.pharmacies, id) : byId(state.doctors, id);
  if (!provider?.license) return null;
  const uploaded = licenseFiles.get(id);
  return uploaded === undefined ? { url: null, mimeType: mimeOfName(provider.license.fileName) } : uploaded;
}

/** The number a person sees on their profile: the one patients call for a doctor or a pharmacy, else their own. */
export function accountPhone(account: Account): string {
  if (account.role === 'doctor') return byId(state.doctors, account.linkedId ?? '')?.phone ?? '';
  if (account.role === 'pharmacy') return byId(state.pharmacies, account.linkedId ?? '')?.phone ?? '';
  return account.phone ?? '';
}

/** `update_my_profile` in the database has the same rules. */
export function updateProfile(account: Account | undefined, input: ProfileInput): ProfileProblem | 'ok' {
  if (!account || account.role === 'pharmacy') return 'not-allowed';
  const name = input.name.trim();
  const phone = input.phone.trim();
  if (!name || name.length > 120) return 'missing-name';
  if (!validPhone(phone)) return 'invalid-phone';
  if (account.role === 'doctor') {
    const id = account.linkedId;
    if (name !== account.name || !id || !byId(state.doctors, id)) return 'not-allowed';
    setState((s) => ({ ...s, doctors: s.doctors.map((d) => d.id === id ? { ...d, phone } : d) }));
    return 'ok';
  }
  account.name = name;
  account.phone = phone;
  changed();
  return 'ok';
}

export function deleteAccount(account?: Account): ActionResult {
  if (!account || account.role === 'admin') return 'not-allowed';
  const index = accounts.indexOf(account);
  if (index >= 0) accounts.splice(index, 1);
  else if (fixtures.get(account.role) === account) fixtures.delete(account.role);
  else return 'not-allowed';
  const { id, linkedId, role } = account;
  const deletedAt = Date.now();
  savedByUser = Object.fromEntries(Object.entries(savedByUser).filter(([user]) => user !== id));
  alertsByUser = Object.fromEntries(Object.entries(alertsByUser).filter(([user]) => user !== id));
  // Patients hear about what a provider's deletion cancels, as on the server.
  if (linkedId && role === 'pharmacy') {
    state.reservations.filter((r) => r.pharmacyId === linkedId && isOpenReservation(r))
      .forEach((r) => cancelReservation(r.id, 'pharmacy', deletedAt));
  }
  if (linkedId && role === 'doctor') {
    state.appointments
      .filter((a) => a.doctorId === linkedId && a.start >= deletedAt && (a.status === 'booked' || a.status === 'arrived'))
      .forEach((a) => notify(a.patientId, 'appointment', 'Termini u anulua', 'Mjeku e anuloi terminin.', '/patient/mine'));
  }
  if (linkedId && role !== 'patient') {
    keepSuspendedLicense(role, linkedId);
    personalLists.removeFavorite(role, linkedId);
    forgetCoords(linkedId);
    timeOff = timeOff.filter((period) => period.doctorId !== linkedId);
    // Keep the provider record for existing joined history and hide it from public listings.
  }
  setState((s) => ({
    ...s,
    pharmacies: s.pharmacies.map((p) => p.id === linkedId ? { ...p, verification: 'rejected', onDuty: false, license: undefined } : p),
    doctors: s.doctors.map((d) => d.id === linkedId
      ? { ...d, verification: 'rejected', license: undefined, photo: undefined, photoConsentAt: undefined } : d),
    reservations: s.reservations.map((r) => {
      const own = r.patientId === id;
      const cancel = (own || r.pharmacyId === linkedId) && isOpenReservation(r);
      if (!own && !cancel) return r;
      return {
        ...r,
        ...(own ? { patientId: '', patientName: 'Pacient' } : {}),
        ...(cancel ? { status: 'cancelled', closedAt: deletedAt } : {}),
      };
    }),
    requests: s.requests.map((r) => r.patientId === id ? { ...r, patientId: '', patientName: 'Pacient', status: 'closed' } : r),
    appointments: s.appointments.map((a) => {
      const own = a.patientId === id;
      const cancel = (own || a.doctorId === linkedId) && a.start >= deletedAt &&
        (a.status === 'booked' || a.status === 'arrived');
      if (!own && !cancel) return a;
      return {
        ...a,
        ...(cancel ? { status: 'cancelled', cancelledBy: 'profile' } : {}),
        ...(own ? { patientId: '', patientName: 'Pacient', bookedBy: undefined, reason: '', cancelReason: undefined } : {}),
      };
    }),
    waitlist: s.waitlist.filter((w) => w.patientId !== id && w.doctorId !== linkedId),
    notifications: s.notifications.filter((n) => n.recipientId !== id && n.recipientId !== linkedId),
  }));
  return 'ok';
}
