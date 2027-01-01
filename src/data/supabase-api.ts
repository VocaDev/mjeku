import { looksLikeEmail, normalizeEmail } from '../config/test-users';
import {
  accountFieldProblem, ALERT_RADIUS_OPTIONS, DataError, DEFAULT_MEDICINE_ALERTS, MIN_PASSWORD_LENGTH, registrationCoords, validCoordinates,
  validLicenseFile, validLicenseNumber, validWorkingHours, mimeOfName,
} from './data-contract';
import type {
  ActionResult, AddTimeOffResult, AdminSummary, AppNotification, Appointment, AppointmentDetail, BookResult, RescheduleResult,
  ConfirmResult, DataSource, Doctor, DoctorListing, Favorite, LicenseUpload, MedRequest, Medicine, MedicineHit, MedicineInput,
  MedicineAlertSettings, MedicineWrite, PatientRequest, SavedMedicine, PatientSummary, Pharmacy, PharmacyAvailability, PharmacyMedicineAvailability,
  PharmacyRequest, PharmacySummary, RegisterResult, RemoveMedicineResult, Reservation, ReservationDetail,
  SetHoursResult, StockLine, StockMovementDetail, TimeOff, User, VerificationItem, WorkingHours,
} from './data-contract';
import { clearLiveCoords, forgetCoords, rememberCoords, type Coords } from './geo';
import { createPersonalLists } from './personal-lists';
import { cleanPhoto, MAX_PHOTO_BYTES } from './photo-file';
import type { SupabaseClientLike, SupabaseErrorLike, SupabaseSessionLike } from './supabase-client';
import { createSupabaseObservers } from './supabase-observers';

type Params = Record<string, unknown>;
type Row = Record<string, unknown>;
type AccountMetadata = { account_type: 'patient' | 'pharmacy' | 'doctor' } & Params;

function isRow(value: unknown): value is Row {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function optionalRow<T>(value: unknown): T | null {
  if (value == null) return null;
  if (!isRow(value)) throw new DataError('unknown');
  return value as T;
}

function requiredRow<T>(value: unknown): T {
  const row = optionalRow<T>(value);
  if (!row) throw new DataError('unknown');
  return row;
}

function rows<T>(value: unknown): T[] {
  return Array.isArray(value) ? value.filter(isRow) as T[] : [];
}

function optionalTimestamp<T extends { updatedAt?: number }>(row: T): T {
  if (typeof row.updatedAt === 'number') return row;
  const copy = { ...row };
  delete copy.updatedAt;
  return copy;
}

function withCoords<T extends { id: string; latitude?: number; longitude?: number }>(place: T): T {
  const { id, latitude, longitude } = place;
  if (typeof id !== 'string') throw new DataError('unknown');
  if (latitude != null && longitude != null && validCoordinates(latitude, longitude)) {
    rememberCoords(id, { latitude, longitude });
    return place;
  }
  forgetCoords(id);
  const copy = { ...place };
  delete copy.latitude;
  delete copy.longitude;
  return copy;
}

function reservationDetail(row: ReservationDetail): ReservationDetail {
  return { ...row, pharmacy: withCoords(requiredRow<Pharmacy>(row.pharmacy)) };
}

function medicineParams(input: MedicineInput) {
  return { p_name: input.name, p_strength: input.strength, p_form: input.form, p_rx: input.rx, p_aliases: input.aliases };
}

function locationParams(lat: number | undefined, lng: number | undefined) {
  if (lat == null || lng == null || !validCoordinates(lat, lng)) return { p_lat: null, p_lng: null };
  return { p_lat: Math.round(lat * 1000) / 1000, p_lng: Math.round(lng * 1000) / 1000 };
}

function fileBytes(data: ArrayBuffer | Blob): Promise<ArrayBuffer> {
  if ('byteLength' in data) return Promise.resolve(data);
  if (typeof data.arrayBuffer === 'function') return data.arrayBuffer();
  // React Native's Blob can be read with FileReader.
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new DataError('unknown'));
    };
    reader.onerror = reader.onabort = () => reject(new DataError('unknown'));
    reader.readAsArrayBuffer(data);
  });
}

function hasErrorCode(error: SupabaseErrorLike, ...codes: string[]): boolean {
  return error.code !== undefined && codes.includes(error.code);
}

function isNetwork(error: unknown, status?: number): boolean {
  if (status === 0) return true;
  if (!isRow(error)) return false;
  return error.name === 'AuthRetryableFetchError' ||
    error.status === 0 || error.statusCode === '0' || error.statusCode === 0 ||
    (typeof error.message === 'string' && /failed to fetch|fetch failed|network request failed|networkerror|econnreset|enotfound|etimedout|load failed/i.test(error.message));
}

function failure(error: SupabaseErrorLike, status?: number): DataError {
  if (isNetwork(error, status)) return new DataError('network');
  if (error.code === 'P0001' && (error.message === 'limit-reached' || error.message === 'pharmacy-closed')) return new DataError(error.message);
  if (error.message === 'not-signed-in' || status === 401 || error.status === 401 ||
      hasErrorCode(error, 'session_not_found', 'PGRST301', 'PGRST303') || error.name === 'AuthSessionMissingError') {
    return new DataError('not-signed-in');
  }
  if (error.code === '42501' || error.status === 403 || Number(error.statusCode) === 403) return new DataError('not-allowed');
  return new DataError('unknown');
}

async function call<T>(operation: () => PromiseLike<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof DataError) throw error;
    throw new DataError(isNetwork(error) ? 'network' : 'unknown');
  }
}

const ZERO_PATIENT: PatientSummary = { activeReservations: 0, readyReservations: 0, replies: 0 };
const ZERO_PHARMACY: PharmacySummary = { newRequests: 0, toConfirm: 0, outOfStock: 0 };
const ZERO_ADMIN: AdminSummary = {
  pendingPharmacies: 0, pendingDoctors: 0, activePharmacies: 0, activeDoctors: 0, openRequests: 0, medicines: 0,
};
const ACTIONS = ['ok', 'not-allowed'] as const;
const HANDOVERS = ['ok', 'not-allowed', 'too-many-attempts', 'code-blocked'] as const;
const RESUBMISSIONS = ['ok', 'not-allowed', 'invalid-number'] as const;
/** How long a link to a photo works. Short, because it also outlives a suspension or a removal by that much. */
const PHOTO_LINK_SECONDS = 1200;
const APPROVALS = ['ok', 'not-allowed', 'needs-location', 'needs-license', 'license-changed'] as const;
const PROFILE_OUTCOMES = ['ok', 'not-allowed', 'missing-name', 'invalid-phone'] as const;

/** The parameters of an auth link, from the query or after the "#". */
function linkParams(url: string): Record<string, string | undefined> {
  const params: Record<string, string> = {};
  for (const pair of url.split(/[?#&]/).slice(1)) {
    const at = pair.indexOf('=');
    if (at > 0) params[pair.slice(0, at)] = decodeURIComponent(pair.slice(at + 1));
  }
  return params;
}
const ROLES: readonly string[] = ['patient', 'pharmacy', 'doctor', 'admin'];

/** `loginScreen`: where the link in the confirmation email comes back to. The person then signs in there. */
export function createSupabaseApi(getClient: () => SupabaseClientLike, loginScreen?: () => string): DataSource {
  let location = locationParams(undefined, undefined);
  let accountRevision = 0;
  /**
   * The licence file each profile showed first since its last decision: the approval is for this one. A screen reads the
   * file again on every change, so a newer one may arrive without being looked at, and it must not take its place here.
   */
  const openedLicenses = new Map<string, string>();
  const observers = createSupabaseObservers(getClient, readProfile, () => {
    accountRevision++;
    openedLicenses.clear();
    clearLiveCoords();
    guest = createPersonalLists(observers.changed);
  });
  let guest = createPersonalLists(observers.changed);

  async function rpc(name: string, params: Params = {}): Promise<unknown> {
    const { data, error, status } = await call(() => getClient().rpc(name, params));
    if (error) throw failure(error, status);
    return data;
  }

  async function session(): Promise<SupabaseSessionLike | null> {
    const { data, error } = await call(() => getClient().auth.getSession());
    if (error) {
      const mapped = failure(error);
      if (mapped.code === 'not-signed-in') return null;
      throw mapped;
    }
    return data.session;
  }

  async function privateRead(name: string, params?: Params): Promise<unknown> {
    const revision = accountRevision;
    if (!await session()) return null;
    try {
      return revision === accountRevision ? await scopedRead(name, params) : null;
    } catch (error) {
      // The user can sign out while a query is in flight.
      if (revision !== accountRevision) return null;
      if (error instanceof DataError && (error.code === 'not-signed-in' || error.code === 'not-allowed') &&
        !await session()) return null;
      throw error;
    }
  }

  async function scopedRead(name: string, params?: Params): Promise<unknown> {
    const revision = accountRevision;
    const value = await rpc(name, params);
    return revision === accountRevision ? value : null;
  }

  async function write(name: string, params?: Params): Promise<unknown> {
    if (!await session()) throw new DataError('not-signed-in');
    return rpc(name, params);
  }

  async function writeChoice<T extends string>(name: string, params: Params | undefined, allowed: readonly T[]): Promise<T> {
    const value = await write(name, params);
    const choice = allowed.find((item) => item === value);
    if (!choice) throw new DataError('unknown');
    if (choice === 'ok') observers.changed();
    return choice;
  }

  /** Puts the file in the signed-in person's own private folder. Gives its path, or null when that is not allowed. */
  async function storeLicense(file: LicenseUpload): Promise<string | null> {
    const activeSession = await session();
    if (!activeSession) return null;
    const safeName = file.name.trim().replace(/[^a-zA-Z0-9._-]/g, '-').slice(-120);
    const prefix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const path = `${activeSession.user.id}/${prefix}-${safeName}`;
    const buffer = await call(() => fileBytes(file.data));
    const { data, error } = await call(() => getClient().storage.from('licenses').upload(
      path, buffer, { contentType: file.mimeType, upsert: false },
    ));
    if (error) {
      const mapped = failure(error);
      if (mapped.code === 'not-allowed' || mapped.code === 'not-signed-in') return null;
      throw mapped;
    }
    if (data?.path !== path) throw new DataError('unknown');
    return path;
  }

  /** Links to photos, kept while they still have half their time: the same photo is then not loaded again and again. */
  const photoLinks = new Map<string, { url: string; until: number }>();

  /** The server gives the path of the photo; a person needs a link. Without one the initials stay, nothing fails. */
  async function withPhotos<T extends { photo?: unknown }>(doctors: T[]): Promise<T[]> {
    const paths = [...new Set(doctors.map((d) => d.photo).filter((p): p is string => typeof p === 'string'))];
    const missing = paths.filter((path) => (photoLinks.get(path)?.until ?? 0) <= Date.now());
    if (missing.length) {
      try {
        const { data } = await call(() => getClient().storage.from('doctor-photos').createSignedUrls(missing, PHOTO_LINK_SECONDS));
        for (const { path, signedUrl } of data ?? []) {
          if (path && signedUrl) photoLinks.set(path, { url: signedUrl, until: Date.now() + PHOTO_LINK_SECONDS * 500 });
        }
      } catch {
        // The list of doctors matters more than their photos.
      }
    }
    return doctors.map((doctor) => {
      const path = typeof doctor.photo === 'string' ? doctor.photo : '';
      const link = photoLinks.get(path);
      return { ...doctor, photo: link && link.until > Date.now() ? { id: path, url: link.url } : undefined };
    });
  }

  /**
   * Deletes the doctor's files, also ones an earlier try left behind. By now the server shows none of them to anybody
   * else, so a failure here is not the person's problem: the next change of the photo tries again.
   */
  async function deletePhotoFiles(doctorId: string, except?: string): Promise<void> {
    try {
      const bucket = getClient().storage.from('doctor-photos');
      const { data } = await call(() => bucket.list(doctorId));
      const paths = (data ?? []).map((file) => `${doctorId}/${file.name}`).filter((path) => path !== except);
      if (paths.length) await call(() => bucket.remove(paths));
    } catch {
      // See above.
    }
  }

  function action(name: string, params?: Params): Promise<ActionResult> {
    return writeChoice(name, params, ACTIONS);
  }

  async function writeResult<T extends { ok: boolean }>(
    name: string, params: Params, successField: string, refusals: readonly string[],
  ): Promise<T> {
    const row = requiredRow<Row>(await write(name, params));
    if (row.ok === true && row[successField] != null) observers.changed();
    else if (row.ok !== false || typeof row.reason !== 'string' || !refusals.includes(row.reason)) {
      throw new DataError('unknown');
    }
    return row as unknown as T;
  }

  async function writeRow<T>(name: string, params: Params): Promise<T> {
    const value = await write(name, params);
    if (value == null) throw new DataError('not-allowed');
    const row = requiredRow<T>(value);
    observers.changed();
    return row;
  }

  async function writeStock(name: string, params: Params): Promise<number> {
    const qty = await write(name, params);
    if (qty == null) throw new DataError('not-allowed');
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 0) throw new DataError('unknown');
    observers.changed();
    return qty;
  }

  async function signOutLocally() {
    try {
      const { error } = await call(() => getClient().auth.signOut({ scope: 'local' }));
      if (error && await session()) throw failure(error);
    } finally {
      observers.publishSession(null);
    }
  }

  async function readProfile(activeSession: SupabaseSessionLike): Promise<User | null> {
    const profile = optionalRow<User>(await rpc('get_my_profile'));
    if (!profile) return null;
    if (profile.id !== activeSession.user.id || !ROLES.includes(profile.role) ||
      typeof profile.name !== 'string' || typeof profile.email !== 'string' ||
      (profile.linkedId != null && typeof profile.linkedId !== 'string')) {
      throw new DataError('unknown');
    }
    return profile;
  }

  async function signUp(email: string, password: string, data: AccountMetadata): Promise<RegisterResult> {
    return observers.duringAuth(async () => {
      const response = await call(() => getClient().auth.signUp({
        email, password, options: { data, ...(loginScreen ? { emailRedirectTo: loginScreen() } : {}) },
      }));
      if (response.error) {
        if (hasErrorCode(response.error, 'email_exists', 'user_already_exists') ||
          /user already registered|email (?:address )?already (?:in use|registered|exists)/i.test(response.error.message)) {
          return { ok: false, reason: 'email-taken' };
        }
        if (hasErrorCode(response.error, 'weak_password')) return { ok: false, reason: 'weak-password' };
        throw failure(response.error);
      }
      const { user: authUser, session: newSession } = response.data;
      if (authUser?.identities?.length === 0) return { ok: false, reason: 'email-taken' };
      observers.changed();
      if (!newSession) throw new DataError('confirm-email');
      observers.leavePreviousAccount(newSession.user.id);
      const user = await readProfile(newSession);
      if (!user) {
        await signOutLocally();
        throw new DataError('not-signed-in');
      }
      observers.publishSession(user);
      return { ok: true, user };
    });
  }

  return {
    onDataChange: observers.onDataChange,
    onSessionChange: observers.onSessionChange,
    restoreSession() {
      return observers.restore(async () => {
        const activeSession = await session();
        return activeSession ? await readProfile(activeSession) : null;
      });
    },
    setDataLocation(coords: Coords | null) {
      const next = locationParams(coords?.latitude, coords?.longitude);
      if (location.p_lat === next.p_lat && location.p_lng === next.p_lng) return;
      location = next;
      observers.changed();
    },
    /** pg_cron does it on the server, and the changed rows arrive through Realtime like any other change. */
    async expireReservations() { return 0; },

    async listMedicines() { return rows<Medicine>(await rpc('list_medicines')); },
    async getMedicine(id) { return optionalRow<Medicine>(await rpc('get_medicine', { p_id: id })); },
    async searchMedicines(query) { return rows<MedicineHit>(await rpc('search_medicines', { p_query: query })); },
    async suggestMedicines(query) {
      const names = await rpc('suggest_medicines', { p_query: query });
      return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
    },
    async pharmaciesWithMedicine(medId) {
      const value = await scopedRead('pharmacies_with_medicine', { p_med_id: medId, ...location });
      return rows<PharmacyAvailability>(value).map((item) =>
        optionalTimestamp({ ...item, pharmacy: withCoords(requiredRow<Pharmacy>(item.pharmacy)) }),
      );
    },
    async listOnDutyPharmacies() {
      return rows<Pharmacy>(await scopedRead('list_on_duty_pharmacies', location)).map(withCoords);
    },
    async getPharmacy(id) {
      const pharmacy = optionalRow<Pharmacy>(await scopedRead('get_pharmacy', { p_id: id, ...location }));
      return pharmacy ? withCoords(pharmacy) : null;
    },
    async listPharmacyAvailability(pharmacyId) {
      return rows<PharmacyMedicineAvailability>(
        await rpc('list_pharmacy_availability', { p_pharmacy_id: pharmacyId }),
      ).map(optionalTimestamp);
    },
    async findMedicineByBarcode(barcode) {
      return optionalRow<Medicine>(await rpc('find_medicine_by_barcode', { p_barcode: barcode }));
    },
    addMedicineBarcode(medicineId, barcode) {
      return action('add_medicine_barcode', { p_medicine_id: medicineId, p_barcode: barcode });
    },

    reserve({ medId, pharmacyId, forWhom }) {
      return writeRow<Reservation>('reserve', { p_med_id: medId, p_pharmacy_id: pharmacyId, p_for_whom: forWhom });
    },
    confirmReservation(id) {
      return writeChoice<ConfirmResult>('confirm_reservation', { p_id: id }, ['ok', 'no-stock', 'not-pending']);
    },
    rejectReservation(id) { return action('reject_reservation', { p_id: id }); },
    cancelReservation(id) { return action('cancel_reservation', { p_id: id }); },
    async handOverReservation(id, code) {
      // The server only hands a reservation over with its pickup code, so without one there is nothing to ask.
      const pickupCode = code.trim();
      if (!pickupCode) return 'not-allowed';
      return writeChoice('hand_over_reservation', { p_id: id, p_code: pickupCode }, HANDOVERS);
    },
    async getReservation(id) {
      const row = optionalRow<ReservationDetail>(await privateRead('get_reservation', { p_id: id }));
      return row ? reservationDetail(row) : null;
    },
    async listPatientReservations() {
      return rows<ReservationDetail>(await privateRead('list_patient_reservations')).map(reservationDetail);
    },
    async listPharmacyReservations(pharmacyId) {
      return rows<ReservationDetail>(
        await privateRead('list_pharmacy_reservations', { p_pharmacy_id: pharmacyId }),
      ).map(reservationDetail);
    },
    async findReservationByCode(pharmacyId, code) {
      const row = optionalRow<ReservationDetail & { reason?: string }>(
        await privateRead('find_reservation_by_code', { p_pharmacy_id: pharmacyId, p_code: code }),
      );
      if (row?.reason === 'too-many-attempts') throw new DataError('too-many-attempts');
      return row ? reservationDetail(row) : null;
    },

    broadcastRequest({ medId, lat, lng }) {
      const origin = lat === undefined && lng === undefined ? location : locationParams(lat, lng);
      return writeRow<MedRequest>('broadcast_request', { p_med_id: medId, ...origin });
    },
    answerRequest(requestId, pharmacyId, answer) {
      return action('answer_request', { p_request_id: requestId, p_pharmacy_id: pharmacyId, p_answer: answer });
    },
    closeRequest(requestId) { return action('close_request', { p_request_id: requestId }); },
    async listPatientRequests() {
      return rows<PatientRequest>(await privateRead('list_patient_requests')).map((row) =>
        ({ ...row, haveIt: rows<Pharmacy>(row.haveIt).map(withCoords) }),
      );
    },
    async listPharmacyRequests(pharmacyId) {
      return rows<PharmacyRequest>(await privateRead('list_pharmacy_requests', { p_pharmacy_id: pharmacyId }));
    },
    async getPatientSummary() {
      return optionalRow<PatientSummary>(await privateRead('get_patient_summary')) ?? { ...ZERO_PATIENT };
    },
    async getPharmacySummary(pharmacyId) {
      return optionalRow<PharmacySummary>(
        await privateRead('get_pharmacy_summary', { p_pharmacy_id: pharmacyId }),
      ) ?? { ...ZERO_PHARMACY };
    },

    async getStock(pharmacyId, query = '') {
      return rows<StockLine>(await privateRead('get_stock', { p_pharmacy_id: pharmacyId, p_query: query }))
        .map(optionalTimestamp);
    },
    setStock(pharmacyId, medId, qty) {
      return writeStock('set_stock', { p_pharmacy_id: pharmacyId, p_med_id: medId, p_qty: Math.floor(qty) });
    },
    adjustStock(pharmacyId, medId, delta) {
      if (!Number.isInteger(delta) || delta < -2147483648 || delta > 2147483647) {
        return Promise.reject(new DataError('unknown'));
      }
      return writeStock('adjust_stock', { p_pharmacy_id: pharmacyId, p_med_id: medId, p_delta: delta });
    },
    async listStockHistory(pharmacyId, medId) {
      return rows<StockMovementDetail>(
        await privateRead('list_stock_history', { p_pharmacy_id: pharmacyId, p_med_id: medId || null }),
      );
    },
    setOnDuty(pharmacyId, onDuty) { return action('set_on_duty', { p_pharmacy_id: pharmacyId, p_on_duty: onDuty }); },
    updatePharmacyContact(pharmacyId, { phone, hours }) {
      return action('update_pharmacy_contact', { p_pharmacy_id: pharmacyId, p_phone: phone, p_hours: hours });
    },

    async listDoctors() {
      return withPhotos(rows<DoctorListing>(await scopedRead('list_doctors', location)).map(withCoords));
    },
    async getDoctor(id) {
      const doctor = optionalRow<Doctor>(await scopedRead('get_doctor', { p_id: id, ...location }));
      return doctor ? (await withPhotos([withCoords(doctor)]))[0] : null;
    },
    async listFreeSlots(doctorId, dayStart) {
      const value = await rpc('list_free_slots', { p_doctor_id: doctorId, p_day_start: dayStart });
      return Array.isArray(value) ? value.filter((slot): slot is number => typeof slot === 'number') : [];
    },
    bookAppointment({ doctorId, start, reason, forName }) {
      return writeResult<BookResult>('book_appointment',
        { p_doctor_id: doctorId, p_start: start, p_reason: reason, ...(forName === undefined ? {} : { p_for_name: forName }) },
        'appointment', ['slot-taken']);
    },
    rescheduleAppointment(id, start) {
      return writeResult<RescheduleResult>('reschedule_appointment', { p_id: id, p_start: start },
        'appointment', ['slot-taken', 'not-allowed']);
    },
    async getWorkingHours(doctorId) {
      return optionalRow<WorkingHours>(await rpc('get_working_hours', { p_doctor_id: doctorId }));
    },
    async setWorkingHours(doctorId, hours) {
      if (!validWorkingHours(hours)) return { ok: false, reason: 'invalid' };
      return writeResult<SetHoursResult>('set_working_hours', { p_doctor_id: doctorId, p_hours: hours },
        'outsideHours', ['invalid', 'not-found']);
    },
    // The server knows the patient from the session.
    joinWaitlist(doctorId) { return action('join_waitlist', { p_doctor_id: doctorId }); },
    leaveWaitlist(doctorId) { return action('leave_waitlist', { p_doctor_id: doctorId }); },
    async isOnWaitlist(doctorId) {
      return await privateRead('is_on_waitlist', { p_doctor_id: doctorId }) === true;
    },
    async countWaitlist(doctorId) {
      const count = await privateRead('waitlist_count', { p_doctor_id: doctorId });
      return typeof count === 'number' ? count : 0;
    },
    cancelAppointment(id) { return action('cancel_appointment', { p_id: id }); },
    cancelAppointmentByDoctor(id, reason) { return action('cancel_appointment_by_doctor', { p_id: id, p_reason: reason }); },
    setAppointmentStatus(id, status) { return action('set_appointment_status', { p_id: id, p_status: status }); },
    async listDoctorAppointments(doctorId, from, to) {
      return rows<Appointment>(
        await privateRead('list_doctor_appointments', { p_doctor_id: doctorId, p_from: from, p_to: to }),
      );
    },
    async listEarlierVisits(appointmentId) {
      return rows<Appointment>(await privateRead('list_earlier_visits', { p_appointment_id: appointmentId }));
    },
    async listPatientAppointments() {
      const visits = rows<AppointmentDetail>(await privateRead('list_patient_appointments'));
      const doctors = await withPhotos(visits.map((row) => withCoords(requiredRow<Doctor>(row.doctor))));
      return visits.map((row, i) => ({ ...row, doctor: doctors[i] }));
    },
    addTimeOff(doctorId, start, end, note) {
      return writeResult<AddTimeOffResult>('add_time_off',
        { p_doctor_id: doctorId, p_start: start, p_end: end, p_note: note ?? null }, 'id',
        ['invalid', 'not-allowed', 'has-appointments']);
    },
    removeTimeOff(id) { return action('remove_time_off', { p_id: id }); },
    async listTimeOff(doctorId, from, to) {
      return rows<TimeOff>(await privateRead('list_time_off', { p_doctor_id: doctorId, p_from: from, p_to: to }));
    },

    async signIn({ email, password, role }) {
      return observers.duringAuth(async () => {
        const { data, error } = await call(() => getClient().auth.signInWithPassword({ email: normalizeEmail(email), password }));
        if (error) {
          if (hasErrorCode(error, 'invalid_credentials') || /^invalid login credentials$/i.test(error.message)) {
            return { ok: false, reason: 'invalid' };
          }
          if (hasErrorCode(error, 'email_not_confirmed')) throw new DataError('confirm-email');
          throw failure(error);
        }
        if (!data.session) throw new DataError('not-signed-in');
        observers.leavePreviousAccount(data.session.user.id);
        const user = await readProfile(data.session);
        if (!user || (role && user.role !== role)) {
          await signOutLocally();
          return { ok: false, reason: 'invalid' };
        }
        observers.publishSession(user);
        return { ok: true, user };
      });
    },
    async register({ name, email, password }) {
      const mail = normalizeEmail(email);
      const problem = accountFieldProblem(name, mail, password);
      if (problem) return { ok: false, reason: problem };
      return signUp(mail, password, { account_type: 'patient', name: name.trim() });
    },
    async registerPharmacy(input) {
      const mail = normalizeEmail(input.email);
      const problem = accountFieldProblem(input.responsible, mail, input.password);
      if (problem) return { ok: false, reason: problem };
      if (!input.pharmacyName.trim() || !input.address.trim()) return { ok: false, reason: 'missing-details' };
      if (!input.licenseNumber.trim() || !input.licenseFile.trim()) return { ok: false, reason: 'missing-license' };
      return signUp(mail, input.password, {
        account_type: 'pharmacy',
        responsible: input.responsible.trim(),
        pharmacyName: input.pharmacyName.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
        licenseNumber: input.licenseNumber.trim(),
        licenseFile: input.licenseFile.trim(),
        ...registrationCoords(input.latitude, input.longitude),
      });
    },
    async registerDoctor(input) {
      const mail = normalizeEmail(input.email);
      const problem = accountFieldProblem(input.name, mail, input.password);
      if (problem) return { ok: false, reason: problem };
      if (!input.specialty.trim() || !input.clinic.trim()) return { ok: false, reason: 'missing-details' };
      if (!input.licenseNumber.trim() || !input.licenseFile.trim()) return { ok: false, reason: 'missing-license' };
      return signUp(mail, input.password, {
        account_type: 'doctor',
        name: input.name.trim(),
        specialty: input.specialty.trim(),
        clinic: input.clinic.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
        price: input.price && input.price > 0 ? input.price : 20,
        licenseNumber: input.licenseNumber.trim(),
        licenseFile: input.licenseFile.trim(),
        ...registrationCoords(input.latitude, input.longitude),
      });
    },
    async requestPasswordReset(email, appScreen) {
      if (!looksLikeEmail(email)) return { ok: false, reason: 'invalid-email' };
      const client = getClient();
      const redirectTo = process.env.EXPO_PUBLIC_PASSWORD_RESET_URL?.trim() || appScreen;
      try {
        const { error } = await call(() => client.auth.resetPasswordForEmail(
          normalizeEmail(email), redirectTo ? { redirectTo } : undefined,
        ));
        if (error && isNetwork(error)) throw new DataError('network');
      } catch (error) {
        if (error instanceof DataError && error.code === 'network') throw error;
      }
      return { ok: true };
    },
    async openRecoveryLink(url) {
      // PKCE: the code works once, for a few minutes, and only on the phone that asked for the link.
      const { code } = linkParams(url);
      if (!code) return { ok: false, reason: 'invalid' };
      return observers.duringAuth(async () => {
        const { data, error } = await call(() => getClient().auth.exchangeCodeForSession(code));
        if (error) {
          if (isNetwork(error)) throw new DataError('network');
          return { ok: false, reason: 'invalid' };
        }
        if (!data.session) return { ok: false, reason: 'invalid' };
        observers.leavePreviousAccount(data.session.user.id);
        const user = await readProfile(data.session);
        if (!user) {
          await signOutLocally();
          return { ok: false, reason: 'invalid' };
        }
        observers.publishSession(user);
        return { ok: true, user };
      });
    },
    async updateMyProfile({ name, phone }) {
      const outcome = await writeChoice('update_my_profile', { p_name: name.trim(), p_phone: phone.trim() }, PROFILE_OUTCOMES);
      if (outcome !== 'ok') return { ok: false, reason: outcome };
      const activeSession = await session();
      const user = activeSession && await readProfile(activeSession);
      if (!user) throw new DataError('not-signed-in');
      observers.publishSession(user);
      return { ok: true, user };
    },
    async getLicenseFile(kind, id) {
      const path = await privateRead('license_file', { p_kind: kind, p_id: id });
      if (typeof path !== 'string' || !path) return null;
      const revision = accountRevision;
      const { data, error } = await call(() => getClient().storage.from('licenses').createSignedUrl(path, 600));
      if (error) throw failure(error);
      if (!data?.signedUrl) throw new DataError('unknown');
      if (revision === accountRevision && !openedLicenses.has(`${kind}:${id}`)) openedLicenses.set(`${kind}:${id}`, path);
      return { url: data.signedUrl, mimeType: mimeOfName(path) };
    },
    async attachLicense() { return { fileName: 'licenca-pa-ngarkuar' }; },
    signOut() { return observers.duringAuth(signOutLocally); },
    async getDemoAccount() { return { name: '', email: '', password: '' }; },
    async deleteAccount() {
      return observers.duringAuth(async () => {
        const active = await session();
        if (!active) return 'not-allowed';
        // The photo's file can only be deleted while the doctor still has an account.
        const user = await readProfile(active);
        if (user?.role === 'doctor' && user.linkedId) {
          await action('remove_doctor_photo', { p_doctor_id: user.linkedId });
          await deletePhotoFiles(user.linkedId);
        }
        const outcome = await action('delete_my_account');
        if (outcome === 'ok') await signOutLocally();
        return outcome;
      });
    },
    async updatePassword(password) {
      if (password.length < MIN_PASSWORD_LENGTH) return 'weak-password';
      if (!await session()) return 'not-allowed';
      const { error } = await call(() => getClient().auth.updateUser({ password }));
      if (error) {
        if (hasErrorCode(error, 'weak_password')) return 'weak-password';
        if (hasErrorCode(error, 'same_password', 'reauthentication_needed', 'reauthentication_not_valid')) return 'not-allowed';
        const mapped = failure(error);
        if (mapped.code === 'not-signed-in' || mapped.code === 'not-allowed') return 'not-allowed';
        throw mapped;
      }
      observers.changed();
      return 'ok';
    },
    async uploadLicense(file) {
      if (!validLicenseFile(file)) return 'invalid-file';
      const path = await storeLicense(file);
      return path ? action('set_license_file', { p_path: path }) : 'not-allowed';
    },
    async setDoctorPhoto({ data }, consent) {
      if (!consent) return 'needs-consent';
      const file = cleanPhoto(data);
      if (!file || file.data.byteLength > MAX_PHOTO_BYTES) return 'invalid-file';
      // The server notes the consent and says where the file goes. It takes the file nowhere else.
      const path = await write('agree_to_doctor_photo');
      if (typeof path !== 'string') return 'not-allowed';
      const { error } = await call(() => getClient().storage.from('doctor-photos').upload(
        path, file.data, { contentType: file.mimeType, upsert: false },
      ));
      if (error) throw failure(error);
      const outcome = await action('set_doctor_photo');
      if (outcome === 'ok') await deletePhotoFiles(path.split('/')[0], path);
      return outcome;
    },
    async removeDoctorPhoto(doctorId) {
      const outcome = await action('remove_doctor_photo', { p_doctor_id: doctorId });
      if (outcome === 'ok') await deletePhotoFiles(doctorId);
      return outcome;
    },
    async resubmitLicense(number, file) {
      // Checked before the upload: a file that is already in Storage can't be taken back from here.
      if (!validLicenseNumber(number)) return 'invalid-number';
      if (!validLicenseFile(file)) return 'invalid-file';
      const path = await storeLicense(file);
      return path ? writeChoice('resubmit_license', { p_number: number.trim(), p_path: path }, RESUBMISSIONS) : 'not-allowed';
    },

    async listVerifications(status = 'pending') {
      return rows<VerificationItem>(await privateRead('list_verifications', { p_status: status }));
    },
    async getVerification(kind, id) {
      return optionalRow<VerificationItem>(await privateRead('get_verification', { p_kind: kind, p_id: id }));
    },
    async approveVerification(kind, id, checks) {
      if (!checks.registry || !checks.address) return 'not-allowed';
      const outcome = await writeChoice('approve_verification', {
        p_kind: kind, p_id: id, p_registry: checks.registry, p_address: checks.address,
        p_file: openedLicenses.get(`${kind}:${id}`) ?? null,
      }, APPROVALS);
      // The next time the request is opened, its new file counts.
      if (outcome === 'ok' || outcome === 'license-changed') openedLicenses.delete(`${kind}:${id}`);
      return outcome;
    },
    async rejectVerification(kind, id, reason) {
      if (!reason.trim()) return 'not-allowed';
      const outcome = await action('reject_verification', { p_kind: kind, p_id: id, p_reason: reason.trim() });
      if (outcome === 'ok') openedLicenses.delete(`${kind}:${id}`);
      return outcome;
    },
    async suspendProvider(kind, id, reason) {
      if (!reason.trim()) return 'not-allowed';
      return action('suspend_provider', { p_kind: kind, p_id: id, p_reason: reason.trim() });
    },
    restoreProvider(kind, id) { return action('restore_provider', { p_kind: kind, p_id: id }); },
    async setProfileLocation(kind, id, lat, lng) {
      if (!validCoordinates(lat, lng)) return 'not-allowed';
      const revision = accountRevision;
      const outcome = await action('set_profile_location', { p_kind: kind, p_id: id, p_lat: lat, p_lng: lng });
      if (outcome === 'ok' && revision === accountRevision) rememberCoords(id, { latitude: lat, longitude: lng });
      return outcome;
    },
    async getAdminSummary() {
      return optionalRow<AdminSummary>(await privateRead('get_admin_summary')) ?? { ...ZERO_ADMIN };
    },
    addMedicine(input) {
      return writeResult<MedicineWrite>('add_medicine', medicineParams(input), 'medicine', ['missing-name', 'duplicate', 'not-found']);
    },
    updateMedicine(id, input) {
      return writeResult<MedicineWrite>('update_medicine',
        { p_id: id, ...medicineParams(input), ...(input.rxKnown ? { p_rx_known: true } : {}) },
        'medicine', ['missing-name', 'duplicate', 'not-found']);
    },
    removeMedicine(id) {
      return writeChoice<RemoveMedicineResult>('remove_medicine', { p_id: id }, ['ok', 'not-found', 'in-use']);
    },

    async listNotifications(recipientId) {
      return rows<AppNotification>(await privateRead('list_notifications', { p_recipient_id: recipientId }));
    },
    async getUnreadCount(recipientId) {
      const count = await privateRead('get_unread_count', { p_recipient_id: recipientId });
      return typeof count === 'number' ? count : 0;
    },
    markNotificationRead(id) { return action('mark_notification_read', { p_id: id }); },
    async markAllNotificationsRead(recipientId) {
      await write('mark_all_notifications_read', { p_recipient_id: recipientId });
      observers.changed();
    },

    async listFavorites() {
      return await session() ? rows<Favorite>(await rpc('list_favorites')) : guest.listFavorites();
    },
    async setFavorite(kind, targetId, on) {
      if (!await session()) return guest.setFavorite(kind, targetId, on);
      return action('set_favorite', { p_kind: kind, p_target_id: targetId, p_on: on });
    },
    async listSavedMedicines() {
      return await session() ? rows<SavedMedicine>(await rpc('list_saved_medicines')) : [];
    },
    async setSavedMedicine(medId, on) {
      if (!await session()) return 'not-allowed';
      return action('set_saved_medicine', { p_medicine_id: medId, p_on: on });
    },
    async setSavedNotify(medId, on) {
      if (!await session()) return 'not-allowed';
      return action('set_saved_notify', { p_medicine_id: medId, p_on: on });
    },
    async getMedicineAlerts() {
      if (!await session()) return { ...DEFAULT_MEDICINE_ALERTS };
      const row = optionalRow<Row>(await rpc('get_medicine_alerts'));
      const radiusKm = Number(row?.radiusKm);
      const settings: MedicineAlertSettings = {
        enabled: row?.enabled === true,
        radiusKm: ALERT_RADIUS_OPTIONS.includes(radiusKm) ? radiusKm : DEFAULT_MEDICINE_ALERTS.radiusKm,
      };
      if (typeof row?.latitude === 'number' && typeof row.longitude === 'number' && validCoordinates(row.latitude, row.longitude)) {
        settings.latitude = row.latitude;
        settings.longitude = row.longitude;
      }
      return settings;
    },
    async setMedicineAlerts(settings) {
      if (!await session()) return 'not-allowed';
      return action('set_medicine_alerts', {
        p_enabled: settings.enabled, p_radius_km: settings.radiusKm,
        p_lat: settings.latitude ?? null, p_lng: settings.longitude ?? null,
      });
    },
    async listRecentSearches() {
      if (!await session()) return guest.listRecentSearches();
      const value = await rpc('list_recent_searches');
      return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
    },
    async addRecentSearch(query) {
      if (!await session()) return guest.addRecentSearch(query);
      return action('add_recent_search', { p_query: query });
    },
    async clearRecentSearches() {
      if (!await session()) return guest.clearRecentSearches();
      await write('clear_recent_searches');
      observers.changed();
    },
    registerPushToken(token, platform) {
      return action('register_push_token', { p_token: token, p_platform: platform });
    },
    unregisterPushToken(token) { return action('unregister_push_token', { p_token: token }); },
  } satisfies DataSource;
}
