// Async adapter for the in-memory demo.
import { normalizeEmail, looksLikeEmail, type Role } from '../config/test-users';
import { MEDICINE_SEARCH_LIMIT, STOCK_SEARCH_LIMIT, accountFieldProblem, isOpenReservation, startOfDay } from './data-contract';
import type {
  AccountProblem,
  ActionResult,
  HandOverResult,
  ApproveResult,
  AdminSummary,
  AppNotification,
  Appointment,
  AppointmentDetail,
  BookInput,
  BookResult,
  RescheduleResult,
  BroadcastInput,
  ConfirmResult,
  Credentials,
  Doctor,
  DoctorListing,
  MedRequest,
  Medicine,
  MedicineHit,
  MedicineInput,
  MedicineWrite,
  PasswordResetResult,
  RecoveryResult,
  PatientRequest,
  PatientSummary,
  Pharmacy,
  PharmacyAvailability,
  PharmacyRequest,
  PharmacySummary,
  RegisterDoctorInput,
  RegisterInput,
  RegisterPharmacyInput,
  RegisterProviderResult,
  RegisterResult,
  RemoveMedicineResult,
  Reservation,
  ReservationDetail,
  ReserveInput,
  SetHoursResult,
  SignInResult,
  StockLine,
  StockMovementDetail,
  User,
  VerificationChecks,
  VerificationItem,
  VerificationKind,
  VerificationStatus,
  WorkingHours,
  DataSource,
} from './data-contract';
import * as demo from './demo';
import { suggestNames } from './suggest';

const result = (done: boolean): ActionResult => (done ? 'ok' : 'not-allowed');

// ---------- change notifications ----------

/**
 * Calls `listener` whenever the data may have changed (after a write, or when the backend pushes a change).
 * Returns the function that stops listening. The `useQuery` hook uses this to refetch.
 * With Supabase this is fed by Realtime plus a call after every write.
 */
function onDataChange(listener: () => void): () => void {
  return demo.subscribe(listener);
}

// ---------- medicines and pharmacies ----------

/** The whole medicine catalog. */
async function listMedicines(): Promise<Medicine[]> {
  return demo.getState().medicines;
}

async function getMedicine(id: string): Promise<Medicine | null> {
  return demo.byId(demo.getState().medicines, id) ?? null;
}

/** Search by trade name, generic name or common word ("temperaturë"), ignoring case and accents. Empty query: nothing. */
async function searchMedicines(query: string): Promise<MedicineHit[]> {
  const s = demo.getState();
  return demo
    .searchMedicines(s, query, MEDICINE_SEARCH_LIMIT)
    .map((m) => ({ ...m, pharmacyCount: demo.pharmaciesWith(s, m.id).length }));
}

/** "Mos deshe Paracetamol?" */
async function suggestMedicines(query: string): Promise<string[]> {
  return suggestNames(demo.getState().medicines, query);
}

/** Pharmacies that have the medicine free to reserve, nearest first. */
async function pharmaciesWithMedicine(medId: string): Promise<PharmacyAvailability[]> {
  const s = demo.getState();
  return demo.pharmaciesWith(s, medId).map((line) => ({ ...line, updatedAt: demo.stockUpdatedAt(s, line.pharmacy.id, medId) }));
}

/** Pharmacies on duty now, nearest first. */
async function listOnDutyPharmacies(): Promise<Pharmacy[]> {
  return demo
    .getState()
    .pharmacies.filter((p) => p.onDuty && p.verification === 'verified')
    .sort((a, b) => a.km - b.km);
}

async function getPharmacy(id: string): Promise<Pharmacy | null> {
  return visible(demo.byId(demo.getState().pharmacies, id));
}

/** Like the server: only its owner and the admin still see a profile that is not verified, or is suspended. */
function visible<T extends Pharmacy | Doctor>(profile: T | undefined): T | null {
  if (!profile) return null;
  const allowed = profile.verification === 'verified' || activeAccount?.role === 'admin' || activeAccount?.linkedId === profile.id;
  return allowed ? profile : null;
}

// ---------- reservations ----------

/**
 * The pickup code as the signed-in person may see it, like the server: the patient once the pharmacy has confirmed,
 * nobody else. The pharmacy learns it at the counter and finds the reservation with findReservationByCode.
 */
function forViewer(r: Reservation): Reservation {
  const own = activeAccount?.role === 'patient' && activeAccount.id === r.patientId;
  return own && r.confirmedAt !== undefined ? r : { ...r, code: '', pickupToken: undefined };
}

function detail(s: demo.State, r: Reservation): ReservationDetail | null {
  const medicine = demo.byId(s.medicines, r.medId);
  const pharmacy = demo.byId(s.pharmacies, r.pharmacyId);
  if (!medicine || !pharmacy) return null;
  return { ...forViewer(r), medicine, pharmacy, freeUnits: demo.availableCount(s, r.pharmacyId, r.medId) };
}

const present = <T>(x: T | null): x is T => x !== null;

/** The patient sends a reservation. It holds nothing until the pharmacy confirms, unless it just answered "E kemi". */
async function reserve(input: ReserveInput): Promise<Reservation> {
  return forViewer(demo.reserve(input));
}

/** The pharmacy confirms a pending reservation: one box is held for 2 hours, or until closing time. `no-stock` when no free box is left. */
async function confirmReservation(id: string): Promise<ConfirmResult> {
  return demo.confirmReservation(id);
}

/** The pharmacy refuses a pending reservation. */
async function rejectReservation(id: string): Promise<ActionResult> {
  return result(demo.rejectReservation(id));
}

/**
 * The patient (or the pharmacy) cancels a pending or confirmed reservation. A held box is free again.
 * `by` only says whom to notify; Supabase knows it from the session.
 */
async function cancelReservation(id: string, by: 'patient' | 'pharmacy' = 'patient'): Promise<ActionResult> {
  return result(demo.cancelReservation(id, by));
}

/** Handover at the counter, with the code: only a confirmed reservation, and the box leaves the stock for good. */
async function handOverReservation(id: string, code: string): Promise<HandOverResult> {
  return demo.handOver(id, Date.now(), code);
}

/**
 * Confirmed reservations not picked up in time become `expired` and their box is free again.
 * Pending ones without an answer within 60 minutes become `unanswered`, and requests close after 24 hours.
 * Returns how many changed. The backend does this with pg_cron, so with Supabase this call does nothing.
 * `now` is only for tests.
 */
async function expireReservations(now = Date.now()): Promise<number> {
  return demo.expireDue(now);
}

async function getReservation(id: string): Promise<ReservationDetail | null> {
  const s = demo.getState();
  const r = demo.byId(s.reservations, id);
  return r ? detail(s, r) : null;
}

/** All of a patient's reservations, newest first. */
async function listPatientReservations(patientId: string): Promise<ReservationDetail[]> {
  const s = demo.getState();
  return s.reservations
    .filter((r) => r.patientId === patientId)
    .map((r) => detail(s, r))
    .filter(present);
}

/** All reservations of one pharmacy, newest first. */
async function listPharmacyReservations(pharmacyId: string): Promise<ReservationDetail[]> {
  const s = demo.getState();
  return s.reservations
    .filter((r) => r.pharmacyId === pharmacyId)
    .map((r) => detail(s, r))
    .filter(present);
}

// ---------- "Po kërkoj këtë bar" ----------

/** The patient sends the request to the pharmacies nearby. If the same patient already has one open for this medicine, that one is returned. */
async function broadcastRequest({ medId, patientId, patientName }: BroadcastInput): Promise<MedRequest> {
  return demo.broadcastRequest({ medId, patientId, patientName });
}

/** A pharmacy answers an open request. "has" also marks at least one box in stock, so the patient can reserve it. */
async function answerRequest(requestId: string, pharmacyId: string, answer: 'has' | 'no'): Promise<ActionResult> {
  return result(demo.answerRequest(requestId, pharmacyId, answer));
}

/** The patient closes an open request. */
async function closeRequest(requestId: string): Promise<ActionResult> {
  return result(demo.closeRequest(requestId));
}

/** The patient's open requests, newest first. */
async function listPatientRequests(patientId: string): Promise<PatientRequest[]> {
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
async function listPharmacyRequests(pharmacyId: string): Promise<PharmacyRequest[]> {
  const s = demo.getState();
  if (demo.byId(s.pharmacies, pharmacyId)?.verification !== 'verified') return [];
  return demo.requestsTo(s, pharmacyId)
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

async function getPatientSummary(patientId: string): Promise<PatientSummary> {
  const s = demo.getState();
  const mine = s.reservations.filter((r) => r.patientId === patientId);
  return {
    activeReservations: mine.filter(isOpenReservation).length,
    readyReservations: mine.filter((r) => r.status === 'confirmed').length,
    replies: s.requests
      .filter((r) => r.patientId === patientId && r.status === 'open')
      .reduce((n, r) => n + Object.values(r.answers).filter((a) => a === 'has').length, 0),
  };
}

async function getPharmacySummary(pharmacyId: string): Promise<PharmacySummary> {
  const s = demo.getState();
  const verified = demo.byId(s.pharmacies, pharmacyId)?.verification === 'verified';
  return {
    newRequests: verified ? demo.requestsTo(s, pharmacyId).filter((r) => !r.answers[pharmacyId]).length : 0,
    toConfirm: s.reservations.filter((r) => r.pharmacyId === pharmacyId && r.status === 'pending').length,
    outOfStock: s.medicines.filter((m) => demo.inStockList(s, pharmacyId, m.id) && !s.stock[pharmacyId]?.[m.id]).length,
  };
}

// ---------- stock ----------

/**
 * The pharmacy's own stock list: what it has reported (also when it has run out) and what patients ask for now.
 * With `query`, up to 50 medicines of the whole catalogue, so that a new one can be found and added.
 */
async function getStock(pharmacyId: string, query = ''): Promise<StockLine[]> {
  const s = demo.getState();
  const medicines = query.trim()
    ? demo.searchStock(s, pharmacyId, query).slice(0, STOCK_SEARCH_LIMIT)
    : s.medicines.filter((m) => demo.inStockList(s, pharmacyId, m.id));
  return medicines.map((medicine) => ({
    medicine,
    updatedAt: demo.stockUpdatedAt(s, pharmacyId, medicine.id),
    qty: s.stock[pharmacyId]?.[medicine.id] ?? 0,
    held: demo.heldCount(s, pharmacyId, medicine.id),
    demand: demo.requestsTo(s, pharmacyId).filter((r) => r.medId === medicine.id).length,
  }));
}

/**
 * Sets the quantity on the shelf. It can't go below the held boxes. Returns the quantity that was stored.
 * The change goes to the stock history. `by` is who made it (demo: the pharmacist's name; Supabase: the session's user).
 */
async function setStock(pharmacyId: string, medId: string, qty: number, by?: string): Promise<number> {
  return demo.setStock(pharmacyId, medId, qty, by);
}

/** Every change of the pharmacy's stock, newest first: who, when and old -> new. With `medId`, only that medicine (MVP 12). */
async function listStockHistory(pharmacyId: string, medId?: string): Promise<StockMovementDetail[]> {
  const s = demo.getState();
  return s.stockHistory
    .filter((m) => m.pharmacyId === pharmacyId && (!medId || m.medId === medId))
    .flatMap((m) => {
      const medicine = demo.byId(s.medicines, m.medId);
      return medicine ? [{ ...m, medicine }] : [];
    });
}

// ---------- doctors and appointments ----------

const DAY = 86_400_000;

/** All doctors, nearest first, each with the next free slot. */
async function listDoctors(): Promise<DoctorListing[]> {
  const s = demo.getState();
  const today = startOfDay();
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

async function getDoctor(id: string): Promise<Doctor | null> {
  return visible(demo.byId(demo.getState().doctors, id));
}

/** Free slots for a doctor on one day (`dayStart` = local midnight), from the hours the doctor set, in the future only. */
async function listFreeSlots(doctorId: string, dayStart: number): Promise<number[]> {
  const s = demo.getState();
  return visible(demo.byId(s.doctors, doctorId)) ? demo.freeSlots(s, doctorId, dayStart) : [];
}

/** Books a free slot. `slot-taken` if somebody booked it first or it is not one of the doctor's free slots: a slot is never booked twice. */
async function bookAppointment(input: BookInput): Promise<BookResult> {
  return demo.bookAppointment(input);
}

/** The patient moves an appointment to another free slot of the same doctor. When it can't, the old time stays. */
async function rescheduleAppointment(id: string, start: number): Promise<RescheduleResult> {
  return demo.rescheduleAppointment(id, start);
}

/** The days and hours a doctor works, and how long an appointment lasts. */
async function getWorkingHours(doctorId: string): Promise<WorkingHours | null> {
  return demo.byId(demo.getState().doctors, doctorId)?.workingHours ?? null;
}

/**
 * The doctor sets their own working days and hours (MVP 13). Free slots follow from them.
 * Appointments already booked stay; `outsideHours` counts the upcoming ones that fall outside the new hours.
 */
async function setWorkingHours(doctorId: string, hours: WorkingHours): Promise<SetHoursResult> {
  return demo.setWorkingHours(doctorId, hours);
}

/** The patient cancels a booked appointment. The slot is free again. */
async function cancelAppointment(id: string): Promise<ActionResult> {
  return result(demo.setAppointmentStatus(id, 'cancelled'));
}

/** The doctor cancels an upcoming booked appointment. The patient gets the reason (required, up to 120 characters). */
async function cancelAppointmentByDoctor(id: string, reason: string): Promise<ActionResult> {
  return result(demo.cancelAppointmentByDoctor(id, reason));
}

/** The patient waits for a slot of a doctor who has none. The entry is valid for 30 days; joining again renews it. */
async function joinWaitlist(doctorId: string, patientId: string): Promise<ActionResult> {
  return result(demo.joinWaitlist(doctorId, patientId));
}

async function leaveWaitlist(doctorId: string, patientId: string): Promise<ActionResult> {
  demo.leaveWaitlist(doctorId, patientId);
  return 'ok';
}

async function isOnWaitlist(doctorId: string, patientId: string): Promise<boolean> {
  return demo.waiting(doctorId).some((w) => w.patientId === patientId);
}

/** How many patients wait for this doctor. Only the number: the doctor does not see who they are. */
async function countWaitlist(doctorId: string): Promise<number> {
  return demo.waiting(doctorId).length;
}

/** The doctor moves an appointment on: booked → arrived or noshow, arrived → done, noshow → arrived the same day. */
async function setAppointmentStatus(
  id: string,
  status: 'arrived' | 'noshow' | 'done',
): Promise<ActionResult> {
  return result(demo.setAppointmentStatus(id, status));
}

/** A doctor's appointments that start in [from, to), earliest first, without the cancelled ones. None while suspended. */
async function listDoctorAppointments(doctorId: string, from: number, to: number): Promise<Appointment[]> {
  if (!demo.treats(doctorId)) return [];
  return demo
    .getState()
    .appointments.filter((a) => a.doctorId === doctorId && a.start >= from && a.start < to && a.status !== 'cancelled')
    .sort((a, b) => a.start - b.start);
}

/** The finished visits of the same person at this doctor in the year before this visit, newest first. Only for that doctor. */
async function listEarlierVisits(appointmentId: string): Promise<Appointment[]> {
  return demo.earlierVisits(appointmentId, activeAccount?.role === 'doctor' ? activeAccount.linkedId : undefined);
}

/** A patient's appointments, earliest first, without the cancelled ones. */
async function listPatientAppointments(patientId: string): Promise<AppointmentDetail[]> {
  const s = demo.getState();
  return s.appointments
    .filter((a) => a.patientId === patientId)
    .sort((a, b) => a.start - b.start)
    .flatMap((a) => {
      const doctor = demo.byId(s.doctors, a.doctorId);
      // An earlier visit still names a suspended doctor, but without the photo.
      return doctor ? [{ ...a, doctor: doctor.verification === 'verified' ? doctor : { ...doctor, photo: undefined } }] : [];
    });
}

// ---------- accounts ----------

const ROLES: Role[] = ['patient', 'pharmacy', 'doctor', 'admin'];

const toUser = (a: demo.Account): User => ({
  id: a.id, role: a.role, name: a.name, email: a.email, linkedId: a.linkedId, phone: demo.accountPhone(a) || undefined,
});

/** Sign in with email + password. The message for a wrong email and a wrong password is the same on purpose. */
async function signIn({ email, password, role }: Credentials): Promise<SignInResult> {
  const mail = normalizeEmail(email);
  const test = role ? demo.findFixtureAccount(role, mail) : ROLES.map((r) => demo.findFixtureAccount(r, mail)).find((u) => !!u);
  if (test && password === test.password) {
    activeAccount = test;
    return { ok: true, user: toUser(test) };
  }

  const account = demo.findAccount(mail);
  if (account && account.password === password && (!role || role === account.role)) {
    return activateAccount(account);
  }
  return { ok: false, reason: 'invalid' };
}

/** What every new account needs: a name, an email nobody uses yet, and a password that is long enough. */
function accountProblem(name: string, mail: string, password: string): AccountProblem | null {
  const problem = accountFieldProblem(name, mail, password);
  if (problem) return problem;
  const taken = ROLES.some((r) => demo.findFixtureAccount(r, mail)) || !!demo.findAccount(mail);
  return taken ? 'email-taken' : null;
}

/** Creates a patient account. Pharmacy and doctor accounts need a licence: see `registerPharmacy` and `registerDoctor`. */
async function register({ name, email, password }: RegisterInput): Promise<RegisterResult> {
  const mail = normalizeEmail(email);
  const problem = accountProblem(name, mail, password);
  if (problem) return { ok: false, reason: problem };
  const account = demo.addAccount({ name: name.trim(), email: mail, password });
  return activateAccount(account);
}

/**
 * Registers a pharmacy: the account, the pharmacy profile and its licence. The profile is `pending` ("Në verifikim")
 * and invisible to patients until an admin approves it (MVP 9, 14). The person is signed in straight away.
 */
async function registerPharmacy(input: RegisterPharmacyInput): Promise<RegisterProviderResult> {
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
    latitude: input.latitude,
    longitude: input.longitude,
  });
  return activateAccount(account);
}

/** Registers a doctor the same way: `pending` until an admin approves the licence. */
async function registerDoctor(input: RegisterDoctorInput): Promise<RegisterProviderResult> {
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
    latitude: input.latitude,
    longitude: input.longitude,
  });
  return activateAccount(account);
}

/**
 * "Kam harruar fjalëkalimin": asks for a link to set a new password. It always answers `ok` for an email that looks
 * right, whether or not an account exists, so nobody can find out who has an account. Demo: nothing is sent.
 * Supabase: `auth.resetPasswordForEmail` (the built-in email sender allows only 2 an hour, see PROPOZIMI-001 section 2).
 */
async function requestPasswordReset(email: string): Promise<PasswordResetResult> {
  if (!looksLikeEmail(email)) return { ok: false, reason: 'invalid-email' };
  resetFor = normalizeEmail(email);
  return { ok: true };
}

/** Who asked for a reset link last. The demo sends no email, so its "link" is `…/reset-password?demo=1`. */
let resetFor: string | undefined;

async function openRecoveryLink(url: string): Promise<RecoveryResult> {
  const mail = resetFor;
  if (!mail || !/[?&]demo=1(&|#|$)/.test(url)) return { ok: false, reason: 'invalid' };
  const account = ROLES.map((r) => demo.findFixtureAccount(r, mail)).find(Boolean) ?? demo.findAccount(mail);
  if (!account) return { ok: false, reason: 'invalid' };
  resetFor = undefined;
  activeAccount = account;
  return { ok: true, user: toUser(account) };
}

/**
 * The demo picker hands back a sample filename.
 */
async function attachLicense(kind: VerificationKind): Promise<{ fileName: string }> {
  return { fileName: kind === 'pharmacy' ? 'licenca-barnatorja.jpg' : 'licenca-oda-e-mjekeve.jpg' };
}

/** Ends the session. */
async function signOut(): Promise<void> {
  activeAccount = undefined;
}

/** The test account of a role, for the "fill in the test account" button and the quick login. Demo only. */
async function getDemoAccount(role: Role): Promise<{ name: string; email: string; password: string }> {
  const user = demo.findFixtureAccount(role);
  return user ? { name: user.name, email: user.email, password: user.password } : { name: '', email: '', password: '' };
}

// ---------- admin: verification queue ----------

function verificationItem(kind: VerificationKind, p: Pharmacy | Doctor): VerificationItem | null {
  if (!p.license) return null;
  const location = demo.providerLocation(p.id);
  return {
    locationConfirmed: location.confirmed,
    latitude: location.coords?.latitude,
    longitude: location.coords?.longitude,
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
    suspendedBefore: demo.suspendedBefore(kind, p.license.number, p.id),
    refusedBefore: demo.refusedBefore(p),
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
async function listVerifications(status: VerificationStatus = 'pending'): Promise<VerificationItem[]> {
  const items = allVerificationItems().filter((i) => i.status === status);
  return status === 'pending'
    ? items.sort((a, b) => a.submittedAt - b.submittedAt)
    : items.sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0));
}

async function getVerification(kind: VerificationKind, id: string): Promise<VerificationItem | null> {
  return allVerificationItems().find((i) => i.kind === kind && i.id === id) ?? null;
}

/**
 * The admin approves a pending registration. Both checks must be done, and the map location confirmed first
 * (`needs-location`), so that no profile goes public at a made-up place. The profile becomes public.
 */
async function approveVerification(
  kind: VerificationKind,
  id: string,
  checks: VerificationChecks,
): Promise<ApproveResult> {
  if (!checks.registry || !checks.address) return 'not-allowed';
  const item = allVerificationItems().find((i) => i.kind === kind && i.id === id);
  if (item?.status === 'pending' && !item.locationConfirmed) return 'needs-location';
  if (item?.status === 'pending' && demo.licenseFile(activeAccount, kind, id) === null) return 'needs-license';
  return result(demo.decideVerification(kind, id, 'verified'));
}

/** The admin refuses a pending registration, with the reason the person will see. */
async function rejectVerification(kind: VerificationKind, id: string, reason: string): Promise<ActionResult> {
  if (!reason.trim()) return 'not-allowed';
  return result(demo.decideVerification(kind, id, 'rejected', reason.trim()));
}

/**
 * The admin suspends an approved profile, with the reason its owner will see. Patients no longer find it, and its open
 * reservations and upcoming appointments are cancelled.
 */
async function suspendProvider(kind: VerificationKind, id: string, reason: string): Promise<ActionResult> {
  if (!reason.trim()) return 'not-allowed';
  return result(demo.suspendProvider(kind, id, reason.trim()));
}

/** The admin makes a suspended profile public again. What was cancelled stays cancelled. */
async function restoreProvider(kind: VerificationKind, id: string): Promise<ActionResult> {
  return result(demo.restoreProvider(kind, id));
}

async function getAdminSummary(): Promise<AdminSummary> {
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
async function addMedicine(input: MedicineInput): Promise<MedicineWrite> {
  return demo.addMedicine(input);
}

async function updateMedicine(id: string, input: MedicineInput): Promise<MedicineWrite> {
  return demo.updateMedicine(id, input);
}

/** Removes a medicine nobody has used. `in-use` when a reservation or request refers to it or a pharmacy still has it on the shelf. */
async function removeMedicine(id: string): Promise<RemoveMedicineResult> {
  return demo.removeMedicine(id);
}

// ---------- notifications ----------

/** A person's notifications, newest first. They come from reservations, requests, appointments and verification. */
async function listNotifications(recipientId: string): Promise<AppNotification[]> {
  return demo.getState().notifications.filter((n) => n.recipientId === recipientId);
}

/** How many are unread: the dot on the bell. */
async function getUnreadCount(recipientId: string): Promise<number> {
  return demo.getState().notifications.filter((n) => n.recipientId === recipientId && !n.read).length;
}

async function markNotificationRead(id: string): Promise<ActionResult> {
  return result(demo.markRead(id));
}

async function markAllNotificationsRead(recipientId: string): Promise<void> {
  demo.markAllRead(recipientId);
}

let activeAccount: demo.Account | undefined;

function activateAccount(account: demo.Account) {
  activeAccount = account;
  return { ok: true as const, user: toUser(account) };
}

async function findReservationByCode(pharmacyId: string, code: string) {
  const s = demo.getState();
  const reservation = demo.findReservationByCode(pharmacyId, code);
  return reservation ? detail(s, reservation) : null;
}

export const demoApi = {
  onDataChange,
  listMedicines,
  getMedicine,
  searchMedicines,
  suggestMedicines,
  pharmaciesWithMedicine,
  listOnDutyPharmacies,
  getPharmacy,
  reserve,
  confirmReservation,
  rejectReservation,
  cancelReservation,
  handOverReservation,
  expireReservations,
  getReservation,
  listPatientReservations,
  listPharmacyReservations,
  broadcastRequest,
  answerRequest,
  closeRequest,
  listPatientRequests,
  listPharmacyRequests,
  getPatientSummary,
  getPharmacySummary,
  getStock,
  setStock,
  listStockHistory,
  listDoctors,
  getDoctor,
  listFreeSlots,
  bookAppointment,
  rescheduleAppointment,
  getWorkingHours,
  setWorkingHours,
  cancelAppointment,
  cancelAppointmentByDoctor,
  setAppointmentStatus,
  joinWaitlist,
  leaveWaitlist,
  isOnWaitlist,
  countWaitlist,
  listDoctorAppointments,
  listEarlierVisits,
  listPatientAppointments,
  signIn,
  register,
  registerPharmacy,
  registerDoctor,
  requestPasswordReset,
  openRecoveryLink,
  async updateMyProfile(input) {
    const outcome = demo.updateProfile(activeAccount, input);
    return outcome === 'ok' && activeAccount ? { ok: true, user: toUser(activeAccount) }
      : { ok: false, reason: outcome === 'ok' ? 'not-allowed' : outcome };
  },
  async getLicenseFile(kind, id) { return demo.licenseFile(activeAccount, kind, id); },
  attachLicense,
  signOut,
  getDemoAccount,
  listVerifications,
  getVerification,
  approveVerification,
  rejectVerification,
  suspendProvider,
  restoreProvider,
  getAdminSummary,
  addMedicine,
  updateMedicine,
  removeMedicine,
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  setDataLocation() {},
  async listPharmacyAvailability(pharmacyId) { return demo.listPharmacyAvailability(pharmacyId); },
  async adjustStock(pharmacyId, medId, delta, by) { return demo.adjustStock(pharmacyId, medId, delta, by); },
  async setOnDuty(pharmacyId, onDuty) { return demo.setOnDuty(pharmacyId, onDuty); },
  async updatePharmacyContact(pharmacyId, contact) { return demo.updatePharmacyContact(pharmacyId, contact); },
  findReservationByCode,
  async findMedicineByBarcode(barcode) { return demo.findMedicineByBarcode(barcode); },
  async addMedicineBarcode(medicineId, barcode) { return demo.addMedicineBarcode(activeAccount, medicineId, barcode); },
  async listFavorites() { return demo.listFavorites(); },
  async setFavorite(kind, targetId, on) { return demo.setFavorite(kind, targetId, on); },
  async listSavedMedicines() { return demo.listSavedMedicines(activeAccount?.id); },
  async setSavedMedicine(medId, on) { return demo.setSavedMedicine(activeAccount?.id, medId, on); },
  async setSavedNotify(medId, on) { return demo.setSavedNotify(activeAccount?.id, medId, on); },
  async getMedicineAlerts() { return demo.getMedicineAlerts(activeAccount?.id); },
  async setMedicineAlerts(settings) { return demo.setMedicineAlerts(activeAccount?.id, settings); },
  async listRecentSearches() { return demo.listRecentSearches(); },
  async addRecentSearch(query) { return demo.addRecentSearch(query); },
  async clearRecentSearches() { return demo.clearRecentSearches(); },
  async addTimeOff(doctorId, start, end, note) { return demo.addTimeOff(doctorId, start, end, note); },
  async removeTimeOff(id) { return demo.removeTimeOff(id); },
  async listTimeOff(doctorId, from, to) { return demo.listTimeOff(doctorId, from, to); },
  /** There is no server to send a push from, so the app keeps showing its own notifications. */
  async registerPushToken() { return 'not-allowed'; },
  async unregisterPushToken() { return 'ok'; },
  async deleteAccount() {
    const outcome = demo.deleteAccount(activeAccount);
    if (outcome === 'ok') activeAccount = undefined;
    return outcome;
  },
  async updatePassword(password) { return demo.updatePassword(activeAccount, password); },
  async uploadLicense(file) { return demo.uploadLicense(activeAccount, file); },
  async setDoctorPhoto(photo, consent) { return demo.setDoctorPhoto(activeAccount, photo, consent); },
  async removeDoctorPhoto(doctorId) { return demo.removeDoctorPhoto(activeAccount, doctorId); },
  async resubmitLicense(number, file) { return demo.resubmitLicense(activeAccount, number, file); },
  async setProfileLocation(kind, id, lat, lng) { return demo.setProfileLocation(kind, id, lat, lng); },
  async restoreSession() { return null; },
  onSessionChange() { return () => {}; },
} satisfies DataSource;
