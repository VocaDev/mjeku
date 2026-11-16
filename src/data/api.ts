// The one place the app reads and writes data. Screens and components import only from here.
//
// Today every function wraps the in-memory demo data (demo.ts). When Hata's Supabase schema lands,
// only this file changes: the function names, inputs and results stay, so no screen changes.
// What each function needs from the backend: docs/NEVOJAT-E-APLIKACIONIT.md.
//
// Every function is async, even though the demo data is synchronous, so the swap to Supabase
// doesn't touch a single call site. Reads return plain data, already joined (a reservation comes
// with its medicine and pharmacy), so a screen never has to stitch lists together.
import {
  TEST_PASSWORD,
  TEST_USERS,
  findTestUser,
  normalizeEmail,
  looksLikeEmail,
  type Role,
  type TestUser,
} from '../config/test-users';
import * as demo from './demo';
import type {
  AppNotification,
  Appointment,
  AppointmentStatus,
  BookResult,
  ConfirmResult,
  DayHours,
  Doctor,
  License,
  MedRequest,
  Medicine,
  MedicineInput,
  NotificationKind,
  MedicineWrite,
  Pharmacy,
  RemoveMedicineResult,
  Reservation,
  SetHoursResult,
  StockMovement,
  StockReason,
  VerificationKind,
  VerificationStatus,
  WorkingHours,
} from './demo';

// ---------- types and helpers screens can use ----------

export type { Appointment, AppointmentStatus, BookResult, ConfirmResult, Doctor, License, MedRequest, Medicine, Pharmacy };
export type { DayHours, MedicineInput, MedicineWrite, RemoveMedicineResult, SetHoursResult, StockMovement, StockReason };
export type { AppNotification, NotificationKind, VerificationKind, VerificationStatus, WorkingHours };
export { SLOT_OPTIONS } from './demo';
export type { Reservation, ReservationStatus } from './demo';
export type { Role } from '../config/test-users';
export { HOLD_MS, isOpenReservation, startOfDay } from './demo';
export { ROLE_LABEL, looksLikeEmail } from '../config/test-users';

/** Result of an action that changes one record: done, or the record is missing / not in the right state. */
export type ActionResult = 'ok' | 'not-allowed';
const result = (done: boolean): ActionResult => (done ? 'ok' : 'not-allowed');

// ---------- change notifications ----------

/**
 * Calls `listener` whenever the data may have changed (after a write, or when the backend pushes a change).
 * Returns the function that stops listening. The `useQuery` hook uses this to refetch.
 * With Supabase this is fed by Realtime plus a call after every write.
 */
export function onDataChange(listener: () => void): () => void {
  return demo.subscribe(listener);
}

// ---------- medicines and pharmacies ----------

export type MedicineHit = Medicine & {
  /** How many pharmacies have at least one free box. */
  pharmacyCount: number;
};

export type PharmacyAvailability = {
  pharmacy: Pharmacy;
  /** Boxes a patient can still reserve there: on the shelf minus the ones held for confirmed reservations. */
  qty: number;
};

/** The whole medicine catalog. */
export async function listMedicines(): Promise<Medicine[]> {
  return demo.getState().medicines;
}

export async function getMedicine(id: string): Promise<Medicine | null> {
  return demo.byId(demo.getState().medicines, id) ?? null;
}

/** Search by trade name, generic name or common word ("temperaturë"), ignoring case and accents. Empty query: nothing. */
export async function searchMedicines(query: string): Promise<MedicineHit[]> {
  const s = demo.getState();
  return demo
    .searchMedicines(s, query)
    .map((m) => ({ ...m, pharmacyCount: demo.pharmaciesWith(s, m.id).length }));
}

/** Pharmacies that have the medicine free to reserve, nearest first. */
export async function pharmaciesWithMedicine(medId: string): Promise<PharmacyAvailability[]> {
  return demo.pharmaciesWith(demo.getState(), medId);
}

/** Pharmacies on duty now, nearest first. */
export async function listOnDutyPharmacies(): Promise<Pharmacy[]> {
  return demo
    .getState()
    .pharmacies.filter((p) => p.onDuty && p.verification === 'verified')
    .sort((a, b) => a.km - b.km);
}

export async function getPharmacy(id: string): Promise<Pharmacy | null> {
  return demo.byId(demo.getState().pharmacies, id) ?? null;
}

// ---------- reservations ----------

export type ReserveInput = {
  medId: string;
  pharmacyId: string;
  patientId: string;
  patientName: string;
  forWhom: 'self' | 'other';
};

export type ReservationDetail = Reservation & {
  medicine: Medicine;
  pharmacy: Pharmacy;
  /** Boxes still free to reserve at this pharmacy right now (the pharmacy sees it before confirming). */
  freeUnits: number;
};

function detail(s: demo.State, r: Reservation): ReservationDetail | null {
  const medicine = demo.byId(s.medicines, r.medId);
  const pharmacy = demo.byId(s.pharmacies, r.pharmacyId);
  if (!medicine || !pharmacy) return null;
  return { ...r, medicine, pharmacy, freeUnits: demo.availableCount(s, r.pharmacyId, r.medId) };
}

const present = <T>(x: T | null): x is T => x !== null;

/** The patient sends a reservation. It starts as `pending` and holds nothing until the pharmacy confirms. */
export async function reserve(input: ReserveInput): Promise<Reservation> {
  return demo.reserve(input);
}

/** The pharmacy confirms a pending reservation: one box is held for 2 hours from now. `no-stock` when no free box is left. */
export async function confirmReservation(id: string): Promise<ConfirmResult> {
  return demo.confirmReservation(id);
}

/** The pharmacy refuses a pending reservation. */
export async function rejectReservation(id: string): Promise<ActionResult> {
  return result(demo.rejectReservation(id));
}

/**
 * The patient (or the pharmacy) cancels a pending or confirmed reservation. A held box is free again.
 * `by` only says whom to notify; Supabase knows it from the session.
 */
export async function cancelReservation(id: string, by: 'patient' | 'pharmacy' = 'patient'): Promise<ActionResult> {
  return result(demo.cancelReservation(id, by));
}

/** Handover at the counter, with the code: only a confirmed reservation, and the box leaves the stock for good. */
export async function handOverReservation(id: string): Promise<ActionResult> {
  return result(demo.handOver(id));
}

/**
 * Confirmed reservations not picked up within 2 hours become `expired` and their box is free again.
 * Returns how many expired. The backend does this with pg_cron, so with Supabase this call only refreshes.
 * `now` is only for tests.
 */
export async function expireReservations(now = Date.now()): Promise<number> {
  return demo.expireDue(now);
}

export async function getReservation(id: string): Promise<ReservationDetail | null> {
  const s = demo.getState();
  const r = demo.byId(s.reservations, id);
  return r ? detail(s, r) : null;
}

/** All of a patient's reservations, newest first. */
export async function listPatientReservations(patientId: string): Promise<ReservationDetail[]> {
  const s = demo.getState();
  return s.reservations
    .filter((r) => r.patientId === patientId)
    .map((r) => detail(s, r))
    .filter(present);
}

/** All reservations of one pharmacy, newest first. */
export async function listPharmacyReservations(pharmacyId: string): Promise<ReservationDetail[]> {
  const s = demo.getState();
  return s.reservations
    .filter((r) => r.pharmacyId === pharmacyId)
    .map((r) => detail(s, r))
    .filter(present);
}

// ---------- "Po kërkoj këtë bar" ----------

export type BroadcastInput = { medId: string; patientId: string; patientName: string };

/** A request as the patient sees it, with the pharmacies that answered "E kemi". */
export type PatientRequest = MedRequest & { medicine: Medicine; haveIt: Pharmacy[] };

/** A request as one pharmacy sees it. */
export type PharmacyRequest = {
  id: string;
  medicine: Medicine;
  patientName: string;
  /** Distance from the patient to this pharmacy, in km. */
  km: number;
  createdAt: number;
  /** What this pharmacy answered, or null if it hasn't yet. */
  myAnswer: 'has' | 'no' | null;
  /** Boxes this pharmacy has in the system. */
  inStock: number;
  /** How many other pharmacies already answered "E kemi". */
  othersHave: number;
};

/** The patient sends the request to the pharmacies nearby. If the same patient already has one open for this medicine, that one is returned. */
export async function broadcastRequest(input: BroadcastInput): Promise<MedRequest> {
  return demo.broadcastRequest(input);
}

/** A pharmacy answers an open request. "has" also marks at least one box in stock, so the patient can reserve it. */
export async function answerRequest(requestId: string, pharmacyId: string, answer: 'has' | 'no'): Promise<ActionResult> {
  return result(demo.answerRequest(requestId, pharmacyId, answer));
}

/** The patient closes an open request. */
export async function closeRequest(requestId: string): Promise<ActionResult> {
  return result(demo.closeRequest(requestId));
}

/** The patient's open requests, newest first. */
export async function listPatientRequests(patientId: string): Promise<PatientRequest[]> {
  const s = demo.getState();
  return s.requests
    .filter((r) => r.patientId === patientId && r.status === 'open')
    .flatMap((r) => {
      const medicine = demo.byId(s.medicines, r.medId);
      if (!medicine) return [];
      const haveIt = Object.entries(r.answers)
        .filter(([, a]) => a === 'has')
        .map(([pharmacyId]) => demo.byId(s.pharmacies, pharmacyId))
        .filter((p): p is Pharmacy => !!p);
      return [{ ...r, medicine, haveIt }];
    });
}

/** The open requests a pharmacy can see (answered or not), newest first. */
export async function listPharmacyRequests(pharmacyId: string): Promise<PharmacyRequest[]> {
  const s = demo.getState();
  if (demo.byId(s.pharmacies, pharmacyId)?.verification !== 'verified') return [];
  return s.requests
    .filter((r) => r.status === 'open')
    .flatMap((r) => {
      const medicine = demo.byId(s.medicines, r.medId);
      if (!medicine) return [];
      return [
        {
          id: r.id,
          medicine,
          patientName: r.patientName,
          km: r.km,
          createdAt: r.createdAt,
          myAnswer: r.answers[pharmacyId] ?? null,
          inStock: s.stock[pharmacyId]?.[r.medId] ?? 0,
          othersHave: Object.values(r.answers).filter((a) => a === 'has').length,
        },
      ];
    });
}

// ---------- counts for badges and dashboards ----------

export type PatientSummary = {
  /** Reservations that are pending or confirmed. */
  activeReservations: number;
  /** Confirmed reservations, ready to pick up. */
  readyReservations: number;
  /** "E kemi" answers on the patient's open requests. */
  replies: number;
};

export type PharmacySummary = {
  /** Open requests this pharmacy hasn't answered. */
  newRequests: number;
  /** Pending reservations waiting for confirmation. */
  toConfirm: number;
  /** Medicines with 0 in stock. */
  outOfStock: number;
};

export async function getPatientSummary(patientId: string): Promise<PatientSummary> {
  const s = demo.getState();
  const mine = s.reservations.filter((r) => r.patientId === patientId);
  return {
    activeReservations: mine.filter(demo.isOpenReservation).length,
    readyReservations: mine.filter((r) => r.status === 'confirmed').length,
    replies: s.requests
      .filter((r) => r.patientId === patientId && r.status === 'open')
      .reduce((n, r) => n + Object.values(r.answers).filter((a) => a === 'has').length, 0),
  };
}

export async function getPharmacySummary(pharmacyId: string): Promise<PharmacySummary> {
  const s = demo.getState();
  const verified = demo.byId(s.pharmacies, pharmacyId)?.verification === 'verified';
  return {
    newRequests: verified ? s.requests.filter((r) => r.status === 'open' && !r.answers[pharmacyId]).length : 0,
    toConfirm: s.reservations.filter((r) => r.pharmacyId === pharmacyId && r.status === 'pending').length,
    outOfStock: s.medicines.filter((m) => (s.stock[pharmacyId]?.[m.id] ?? 0) === 0).length,
  };
}

// ---------- stock ----------

export type StockLine = {
  medicine: Medicine;
  /** Boxes on the shelf, as reported by the pharmacy. */
  qty: number;
  /** Boxes held for confirmed reservations. `qty` can't go below this. */
  held: number;
  /** Open patient requests for this medicine right now. */
  demand: number;
};

/** The pharmacy's stock, one line per medicine. With `query`, only the medicines that match it. */
export async function getStock(pharmacyId: string, query = ''): Promise<StockLine[]> {
  const s = demo.getState();
  const medicines = query.trim() ? demo.searchMedicines(s, query) : s.medicines;
  return medicines.map((medicine) => ({
    medicine,
    qty: s.stock[pharmacyId]?.[medicine.id] ?? 0,
    held: demo.heldCount(s, pharmacyId, medicine.id),
    demand: s.requests.filter((r) => r.status === 'open' && r.medId === medicine.id).length,
  }));
}

/**
 * Sets the quantity on the shelf. It can't go below the held boxes. Returns the quantity that was stored.
 * The change goes to the stock history. `by` is who made it (demo: the pharmacist's name; Supabase: the session's user).
 */
export async function setStock(pharmacyId: string, medId: string, qty: number, by?: string): Promise<number> {
  return demo.setStock(pharmacyId, medId, qty, by);
}

/** One row of the stock history, with the medicine. */
export type StockMovementDetail = StockMovement & { medicine: Medicine };

/** Every change of the pharmacy's stock, newest first: who, when and old -> new. With `medId`, only that medicine (MVP 12). */
export async function listStockHistory(pharmacyId: string, medId?: string): Promise<StockMovementDetail[]> {
  const s = demo.getState();
  return s.stockHistory
    .filter((m) => m.pharmacyId === pharmacyId && (!medId || m.medId === medId))
    .flatMap((m) => {
      const medicine = demo.byId(s.medicines, m.medId);
      return medicine ? [{ ...m, medicine }] : [];
    });
}

// ---------- doctors and appointments ----------

export type DoctorListing = Doctor & {
  /** Start of the first free slot in the next 7 days, or null. */
  nextFree: number | null;
};

export type AppointmentDetail = Appointment & { doctor: Doctor };

export type BookInput = {
  doctorId: string;
  patientId: string;
  patientName: string;
  /** Start of the slot, in ms since 1970. */
  start: number;
  reason: string;
};

const DAY = 86_400_000;

/** All doctors, nearest first, each with the next free slot. */
export async function listDoctors(): Promise<DoctorListing[]> {
  const s = demo.getState();
  const today = demo.startOfDay();
  return s.doctors
    .filter((d) => d.verification === 'verified')
    .sort((a, b) => a.km - b.km)
    .map((d) => {
      let nextFree: number | null = null;
      for (let i = 0; i < 7 && nextFree === null; i++) {
        nextFree = demo.freeSlots(s, d.id, today + i * DAY)[0] ?? null;
      }
      return { ...d, nextFree };
    });
}

export async function getDoctor(id: string): Promise<Doctor | null> {
  return demo.byId(demo.getState().doctors, id) ?? null;
}

/** Free slots for a doctor on one day (`dayStart` = local midnight), from the hours the doctor set, in the future only. */
export async function listFreeSlots(doctorId: string, dayStart: number): Promise<number[]> {
  return demo.freeSlots(demo.getState(), doctorId, dayStart);
}

/** Books a free slot. `slot-taken` if somebody booked it first or it is not one of the doctor's free slots: a slot is never booked twice. */
export async function bookAppointment(input: BookInput): Promise<BookResult> {
  return demo.bookAppointment(input);
}

/** The days and hours a doctor works, and how long an appointment lasts. */
export async function getWorkingHours(doctorId: string): Promise<WorkingHours | null> {
  return demo.byId(demo.getState().doctors, doctorId)?.workingHours ?? null;
}

/**
 * The doctor sets their own working days and hours (MVP 13). Free slots follow from them.
 * Appointments already booked stay; `outsideHours` counts the upcoming ones that fall outside the new hours.
 */
export async function setWorkingHours(doctorId: string, hours: WorkingHours): Promise<SetHoursResult> {
  return demo.setWorkingHours(doctorId, hours);
}

/** The patient cancels a booked appointment. The slot is free again. */
export async function cancelAppointment(id: string): Promise<ActionResult> {
  return result(demo.setAppointmentStatus(id, 'cancelled'));
}

/** The doctor moves an appointment on: booked → arrived or noshow, arrived → done. */
export async function setAppointmentStatus(
  id: string,
  status: 'arrived' | 'noshow' | 'done',
): Promise<ActionResult> {
  return result(demo.setAppointmentStatus(id, status));
}

/** A doctor's appointments that start in [from, to), earliest first, without the cancelled ones. */
export async function listDoctorAppointments(doctorId: string, from: number, to: number): Promise<Appointment[]> {
  return demo
    .getState()
    .appointments.filter((a) => a.doctorId === doctorId && a.start >= from && a.start < to && a.status !== 'cancelled')
    .sort((a, b) => a.start - b.start);
}

/** A patient's appointments, earliest first, without the cancelled ones. */
export async function listPatientAppointments(patientId: string): Promise<AppointmentDetail[]> {
  const s = demo.getState();
  return s.appointments
    .filter((a) => a.patientId === patientId && a.status !== 'cancelled')
    .sort((a, b) => a.start - b.start)
    .flatMap((a) => {
      const doctor = demo.byId(s.doctors, a.doctorId);
      return doctor ? [{ ...a, doctor }] : [];
    });
}

// ---------- accounts ----------

/** The signed-in person. `linkedId` is the pharmacy or doctor record a pharmacy or doctor account manages. */
export type User = TestUser;

export type Credentials = {
  email: string;
  password: string;
  /** The role the person picked on the first screen. If given, the account must have that role. */
  role?: Role;
};

export type SignInResult = { ok: true; user: User } | { ok: false; reason: 'invalid' };

export type RegisterInput = { name: string; email: string; password: string };

type AccountProblem = 'missing-name' | 'invalid-email' | 'weak-password' | 'email-taken';

export type RegisterResult = { ok: true; user: User } | { ok: false; reason: AccountProblem };

export const MIN_PASSWORD_LENGTH = 6;

const ROLES: Role[] = ['patient', 'pharmacy', 'doctor', 'admin'];

const toUser = (a: demo.Account): User => ({ id: a.id, role: a.role, name: a.name, email: a.email, linkedId: a.linkedId });

/** Sign in with email + password. The message for a wrong email and a wrong password is the same on purpose. */
export async function signIn({ email, password, role }: Credentials): Promise<SignInResult> {
  const mail = normalizeEmail(email);
  const test = role ? findTestUser(role, mail) : ROLES.map((r) => findTestUser(r, mail)).find((u) => !!u);
  if (test && password === TEST_PASSWORD) return { ok: true, user: test };

  const account = demo.findAccount(mail);
  if (account && account.password === password && (!role || role === account.role)) {
    return { ok: true, user: toUser(account) };
  }
  return { ok: false, reason: 'invalid' };
}

/** What every new account needs: a name, an email nobody uses yet, and a password that is long enough. */
function accountProblem(name: string, mail: string, password: string): AccountProblem | null {
  if (!name.trim()) return 'missing-name';
  if (!looksLikeEmail(mail)) return 'invalid-email';
  if (password.length < MIN_PASSWORD_LENGTH) return 'weak-password';
  const taken = ROLES.some((r) => findTestUser(r, mail)) || !!demo.findAccount(mail);
  return taken ? 'email-taken' : null;
}

/** Creates a patient account. Pharmacy and doctor accounts need a licence: see `registerPharmacy` and `registerDoctor`. */
export async function register({ name, email, password }: RegisterInput): Promise<RegisterResult> {
  const mail = normalizeEmail(email);
  const problem = accountProblem(name, mail, password);
  if (problem) return { ok: false, reason: problem };
  const account = demo.addAccount({ name: name.trim(), email: mail, password });
  return { ok: true, user: toUser(account) };
}

export type RegisterProviderResult =
  | { ok: true; user: User }
  | { ok: false; reason: AccountProblem | 'missing-details' | 'missing-license' };

export type RegisterPharmacyInput = {
  /** The pharmacist in charge: the person who signs in. */
  responsible: string;
  email: string;
  password: string;
  pharmacyName: string;
  address: string;
  phone: string;
  licenseNumber: string;
  /** Name of the uploaded licence file, from `attachLicense`. */
  licenseFile: string;
};

export type RegisterDoctorInput = {
  name: string;
  email: string;
  password: string;
  specialty: string;
  clinic: string;
  address: string;
  phone: string;
  /** Visit price in €. Optional: 20 when left out. */
  price?: number;
  licenseNumber: string;
  licenseFile: string;
};

/**
 * Registers a pharmacy: the account, the pharmacy profile and its licence. The profile is `pending` ("Në verifikim")
 * and invisible to patients until an admin approves it (MVP 9, 14). The person is signed in straight away.
 */
export async function registerPharmacy(input: RegisterPharmacyInput): Promise<RegisterProviderResult> {
  const mail = normalizeEmail(input.email);
  const problem = accountProblem(input.responsible, mail, input.password);
  if (problem) return { ok: false, reason: problem };
  if (!input.pharmacyName.trim() || !input.address.trim()) return { ok: false, reason: 'missing-details' };
  if (!input.licenseNumber.trim() || !input.licenseFile.trim()) return { ok: false, reason: 'missing-license' };
  const { account } = demo.addPharmacyAccount({
    email: mail,
    password: input.password,
    ownerName: input.responsible.trim(),
    name: input.pharmacyName.trim(),
    address: input.address.trim(),
    phone: input.phone.trim(),
    license: { number: input.licenseNumber.trim(), fileName: input.licenseFile, responsible: input.responsible.trim() },
  });
  return { ok: true, user: toUser(account) };
}

/** Registers a doctor the same way: `pending` until an admin approves the licence. */
export async function registerDoctor(input: RegisterDoctorInput): Promise<RegisterProviderResult> {
  const mail = normalizeEmail(input.email);
  const problem = accountProblem(input.name, mail, input.password);
  if (problem) return { ok: false, reason: problem };
  if (!input.specialty.trim() || !input.clinic.trim()) return { ok: false, reason: 'missing-details' };
  if (!input.licenseNumber.trim() || !input.licenseFile.trim()) return { ok: false, reason: 'missing-license' };
  const price = input.price && input.price > 0 ? Math.round(input.price) : 20;
  const { account } = demo.addDoctorAccount({
    email: mail,
    password: input.password,
    name: input.name.trim(),
    specialty: input.specialty.trim(),
    clinic: input.clinic.trim(),
    address: input.address.trim(),
    phone: input.phone.trim(),
    price,
    license: { number: input.licenseNumber.trim(), fileName: input.licenseFile, responsible: input.name.trim() },
  });
  return { ok: true, user: toUser(account) };
}

export type PasswordResetResult = { ok: true } | { ok: false; reason: 'invalid-email' };

/**
 * "Kam harruar fjalëkalimin": asks for a link to set a new password. It always answers `ok` for an email that looks
 * right, whether or not an account exists, so nobody can find out who has an account. Demo: nothing is sent.
 * Supabase: `auth.resetPasswordForEmail` (the built-in email sender allows only 2 an hour, see PROPOZIMI-001 section 2).
 */
export async function requestPasswordReset(email: string): Promise<PasswordResetResult> {
  return looksLikeEmail(email) ? { ok: true } : { ok: false, reason: 'invalid-email' };
}

/**
 * The licence "upload". Demo: nothing is really uploaded, it hands back a file name as if the person had picked a photo.
 * Supabase: uploads the picked file to a private Storage bucket and returns its path.
 */
export async function attachLicense(kind: VerificationKind): Promise<{ fileName: string }> {
  return { fileName: kind === 'pharmacy' ? 'licenca-barnatorja.jpg' : 'licenca-oda-e-mjekeve.jpg' };
}

/** Ends the session. */
export async function signOut(): Promise<void> {
  // Demo: the session lives in AuthContext, nothing to end here. Supabase: supabase.auth.signOut().
}

/** The test account of a role, for the "fill in the test account" button and the quick login. Demo only. */
export async function getDemoAccount(role: Role): Promise<{ name: string; email: string; password: string }> {
  const user = TEST_USERS[role];
  return { name: user.name, email: user.email, password: TEST_PASSWORD };
}

// ---------- admin: verification queue ----------

/** One registration in the admin's queue: a pharmacy or a doctor with the licence they uploaded. */
export type VerificationItem = {
  kind: VerificationKind;
  id: string;
  name: string;
  /** Address for a pharmacy, specialty and clinic for a doctor. */
  subtitle: string;
  status: VerificationStatus;
  licenseNumber: string;
  licenseFile: string;
  /** Pharmacist in charge, or the doctor. */
  responsible: string;
  submittedAt: number;
  decidedAt?: number;
  /** Why it was refused. */
  note?: string;
};

function verificationItem(kind: VerificationKind, p: Pharmacy | Doctor): VerificationItem | null {
  if (!p.license) return null;
  return {
    kind,
    id: p.id,
    name: p.name,
    subtitle: kind === 'pharmacy' ? (p as Pharmacy).address : `${(p as Doctor).specialty} · ${(p as Doctor).clinic}`,
    status: p.verification,
    licenseNumber: p.license.number,
    licenseFile: p.license.fileName,
    responsible: p.license.responsible,
    submittedAt: p.license.submittedAt,
    decidedAt: p.license.decidedAt,
    note: p.license.note,
  };
}

function allVerificationItems(): VerificationItem[] {
  const s = demo.getState();
  return [
    ...s.pharmacies.map((p) => verificationItem('pharmacy', p)),
    ...s.doctors.map((d) => verificationItem('doctor', d)),
  ].filter(present);
}

/**
 * The registrations with a given status. `pending` (the queue): oldest first, so nobody waits too long.
 * Approved and refused: the latest decision first.
 */
export async function listVerifications(status: VerificationStatus = 'pending'): Promise<VerificationItem[]> {
  const items = allVerificationItems().filter((i) => i.status === status);
  return status === 'pending'
    ? items.sort((a, b) => a.submittedAt - b.submittedAt)
    : items.sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0));
}

export async function getVerification(kind: VerificationKind, id: string): Promise<VerificationItem | null> {
  return allVerificationItems().find((i) => i.kind === kind && i.id === id) ?? null;
}

/** What the admin checked by hand before approving: the licence against the official register, and the address. */
export type VerificationChecks = { registry: boolean; address: boolean };

/** The admin approves a pending registration. Both checks must be done. The profile becomes public. */
export async function approveVerification(
  kind: VerificationKind,
  id: string,
  checks: VerificationChecks,
): Promise<ActionResult> {
  if (!checks.registry || !checks.address) return 'not-allowed';
  return result(demo.decideVerification(kind, id, 'verified'));
}

/** The admin refuses a pending registration, with the reason the person will see. */
export async function rejectVerification(kind: VerificationKind, id: string, reason: string): Promise<ActionResult> {
  if (!reason.trim()) return 'not-allowed';
  return result(demo.decideVerification(kind, id, 'rejected', reason.trim()));
}

export type AdminSummary = {
  pendingPharmacies: number;
  pendingDoctors: number;
  activePharmacies: number;
  activeDoctors: number;
  /** "Po kërkoj këtë bar" requests open right now. */
  openRequests: number;
  /** Medicines in the catalogue. */
  medicines: number;
};

export async function getAdminSummary(): Promise<AdminSummary> {
  const s = demo.getState();
  return {
    pendingPharmacies: s.pharmacies.filter((p) => p.verification === 'pending').length,
    pendingDoctors: s.doctors.filter((d) => d.verification === 'pending').length,
    activePharmacies: s.pharmacies.filter((p) => p.verification === 'verified').length,
    activeDoctors: s.doctors.filter((d) => d.verification === 'verified').length,
    openRequests: s.requests.filter((r) => r.status === 'open').length,
    medicines: s.medicines.length,
  };
}

// ---------- admin: medicine catalogue ----------

/** Adds a medicine to the shared catalogue. `duplicate` when the same name and strength is already there. */
export async function addMedicine(input: MedicineInput): Promise<MedicineWrite> {
  return demo.addMedicine(input);
}

export async function updateMedicine(id: string, input: MedicineInput): Promise<MedicineWrite> {
  return demo.updateMedicine(id, input);
}

/** Removes a medicine nobody has used. `in-use` when a reservation or request refers to it or a pharmacy still has it on the shelf. */
export async function removeMedicine(id: string): Promise<RemoveMedicineResult> {
  return demo.removeMedicine(id);
}

// ---------- notifications ----------

/**
 * Whose notifications to read for a signed-in person: the pharmacy or doctor record for a pharmacy or doctor account,
 * the account itself for a patient or the admin. With Supabase this is just the session's user and the argument goes away.
 */
export const recipientOf = (user: User): string => user.linkedId ?? user.id;

/** A person's notifications, newest first. They come from reservations, requests, appointments and verification. */
export async function listNotifications(recipientId: string): Promise<AppNotification[]> {
  return demo.getState().notifications.filter((n) => n.recipientId === recipientId);
}

/** How many are unread: the dot on the bell. */
export async function getUnreadCount(recipientId: string): Promise<number> {
  return demo.getState().notifications.filter((n) => n.recipientId === recipientId && !n.read).length;
}

export async function markNotificationRead(id: string): Promise<ActionResult> {
  return result(demo.markRead(id));
}

export async function markAllNotificationsRead(recipientId: string): Promise<void> {
  demo.markAllRead(recipientId);
}

// ---------- news (live RSS, see news.ts) ----------

export { NEWS_SOURCES, SCOPE_LABEL } from './news';
export type { NewsItem, NewsScope } from './news';
export { useNews } from './useNews';
