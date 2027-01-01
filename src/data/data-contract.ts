import { looksLikeEmail, type Role, type TestUser } from '../config/test-users';
import type { Coords } from './geo';

/**
 * What the info sheet shows besides the name. Every field is optional: a value is filled only when an official source
 * (EMA, AKPPM, AKBPM or the manufacturer's leaflet) says it, and `sourceUrl` is that source. Nothing is invented, and
 * there is no dosing advice here.
 */
export type MedicineInfo = {
  /** Active substance(s) with strength, as the official document writes them. */
  substances?: string[];
  /** "Prodhuesi": the manufacturer or marketing authorisation holder. */
  manufacturer?: string;
  /** "Vendi": the country of that manufacturer. */
  country?: string;
  /** What it is for, in one or two plain Albanian sentences. */
  purpose?: string;
  /** How to store it, in Albanian. */
  storage?: string;
  /** The official patient leaflet. */
  leafletUrl?: string;
  /** The official page or document the facts above come from. */
  sourceUrl?: string;
  /** A real photo of the pack, uploaded later by a pharmacy or the admin. Without it the app draws the pack. */
  imageUrl?: string;
};

export type Medicine = MedicineInfo & {
  id: string;
  name: string;
  strength: string;
  form: string;
  rx: boolean;
  /** false: nobody has said whether it needs a prescription. `rx` is then true, and the screens say "Pyet farmacistin". */
  rxKnown?: boolean;
  aliases: string[];
};

/** What the screens may say about a medicine's prescription: "me recetë", "pa recetë" or "pyet farmacistin". */
export type RxStatus = 'yes' | 'no' | 'unknown';
export const rxStatus = (m: { rx: boolean; rxKnown?: boolean }): RxStatus =>
  m.rxKnown === false ? 'unknown' : m.rx ? 'yes' : 'no';

/** The most medicines one search returns (the database does the same). */
export const MEDICINE_SEARCH_LIMIT = 50;

/** A pharmacy or doctor profile is public only after the admin has checked the licence (MVP 9, 14). */
export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';

/** The licence a pharmacy or doctor uploaded when registering. The file itself is a demo name; Supabase Storage keeps the real one. */
export type License = {
  number: string;
  /** Name of the uploaded file (demo: nothing is really uploaded). */
  fileName: string;
  /** Pharmacist in charge, or the doctor's own name. */
  responsible: string;
  submittedAt: number;
  decidedAt?: number;
  /** Why the admin refused it. */
  note?: string;
};

export type Pharmacy = {
  latitude?: number;
  longitude?: number;
  id: string;
  name: string;
  address: string;
  km: number;
  hours: string;
  onDuty: boolean;
  phone: string;
  verification: VerificationStatus;
  license?: License;
};

/** One working day: from and to are minutes after midnight (09:00 = 540). */
export type DayHours = { from: number; to: number };

/**
 * When a doctor works: one interval per weekday (`days[0]` is Sunday, like `Date.getDay()`, `null` = not working)
 * and how long an appointment lasts. Free slots are computed from this (MVP 13).
 */
export type WorkingHours = { slotMinutes: number; days: (DayHours | null)[] };

/** Appointment lengths a doctor can choose, in minutes. */
export const SLOT_OPTIONS = [15, 20, 30, 45, 60];

const MIN_OF_DAY = 24 * 60;

/** Monday to Saturday, 09:00-16:00, 30-minute appointments: what every doctor had before they could set their own. */
export const defaultWorkingHours = (): WorkingHours => ({
  slotMinutes: 30,
  days: [null, ...Array.from({ length: 6 }, () => ({ from: 9 * 60, to: 16 * 60 }))],
});

/** Whether the hours make sense: a known length, and every working day starts before it ends and fits at least one appointment. */
export function validWorkingHours(w: WorkingHours): boolean {
  if (!SLOT_OPTIONS.includes(w.slotMinutes) || w.days.length !== 7) return false;
  return w.days.every(
    (d) =>
      d === null ||
      (Number.isInteger(d.from) &&
        Number.isInteger(d.to) &&
        d.from >= 0 &&
        d.to <= MIN_OF_DAY &&
        d.from % 5 === 0 &&
        d.to % 5 === 0 &&
        d.to - d.from >= w.slotMinutes),
  );
}

export type Doctor = {
  latitude?: number;
  longitude?: number;
  id: string;
  name: string;
  specialty: string;
  clinic: string;
  address: string;
  phone: string;
  km: number;
  price: number;
  rating: number;
  verification: VerificationStatus;
  license?: License;
  workingHours: WorkingHours;
  /** Only while the profile is approved, and always with the doctor's consent. Without it: the initials. */
  photo?: DoctorPhoto;
  /** When the doctor agreed that patients see the photo. Only the doctor gets it. */
  photoConsentAt?: number;
};

/** `id` stays the same while the photo does; the link in `url` is short-lived. */
export type DoctorPhoto = { id: string; url: string };

/**
 * Medicine reservation, as agreed in docs/PROPOZIMI-001.md (section 3):
 * pending -> confirmed (the pharmacy confirms and one box is held for 2 hours, or until it closes) -> picked (handed over with the code).
 * Or: rejected by the pharmacy, cancelled by the patient before handover, expired when nobody picked it up in time,
 * or unanswered when the pharmacy did not confirm within 60 minutes.
 */
export type ReservationStatus = 'pending' | 'confirmed' | 'picked' | 'rejected' | 'cancelled' | 'expired' | 'unanswered';
export type Reservation = {
  id: string;
  /**
   * The 4-digit pickup code. Only the patient sees it, and only once the pharmacy has confirmed; everyone else gets ''.
   * The pharmacy learns it from the patient at the counter and looks the reservation up with findReservationByCode.
   */
  code: string;
  /** What the QR carries instead of the code: long and random, so scanning has no attempt limit. Same visibility as `code`. */
  pickupToken?: string;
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
  /** Who comes to the doctor. */
  patientName: string;
  /** The name of the account, when the visit was booked for somebody else. */
  bookedBy?: string;
  start: number;
  /** How long it lasts. Appointments from before doctors set their hours are 30. */
  minutes?: number;
  reason: string;
  status: AppointmentStatus;
  /** Only in the patient's own list. `profile`: the doctor was suspended or left. Missing: nobody recorded who it was. */
  cancelledBy?: 'patient' | 'doctor' | 'profile';
  /** What the doctor wrote to the patient. */
  cancelReason?: string;
};

/** Why the stock of a medicine changed: the pharmacy set it, a handover took one box, or an "E kemi" answer put one box in. */
export type StockReason = 'manual' | 'handover' | 'request';

/** One change of a pharmacy's stock: who, when and old -> new (MVP 12). */
export type StockMovement = {
  id: string;
  pharmacyId: string;
  medId: string;
  before: number;
  after: number;
  reason: StockReason;
  /** Who did it: the pharmacist's name, or what caused it ("Dorëzim, kodi 6602"). */
  by: string;
  at: number;
};

/** What an in-app notification is about. `stock` = a saved medicine is back in a pharmacy near the patient. `info` is anything else (a welcome, a reminder). */
export type NotificationKind = 'reservation' | 'request' | 'appointment' | 'verification' | 'stock' | 'info';

/**
 * A notification for one person (MVP 8). `recipientId` is the account id for a patient or the admin, and the pharmacy or
 * doctor record id for a pharmacy or doctor account: the same ids the other functions use. `route` is the screen it opens.
 */
export type AppNotification = {
  id: string;
  recipientId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  at: number;
  read: boolean;
  route?: string;
};

export type ConfirmResult = 'ok' | 'no-stock' | 'not-pending';

export type BookResult = { ok: true; appointment: Appointment } | { ok: false; reason: 'slot-taken' };

export type RescheduleResult = { ok: true; appointment: Appointment } | { ok: false; reason: 'slot-taken' | 'not-allowed' };

/** A patient can move an appointment until this long before it starts. Later it can only be cancelled. */
export const RESCHEDULE_NOTICE_MS = 2 * 60 * 60_000;

export type SetHoursResult = { ok: true; outsideHours: number } | { ok: false; reason: 'invalid' | 'not-found' };

export type VerificationKind = 'pharmacy' | 'doctor';

export type MedicineInput = {
  name: string;
  strength: string;
  form: string;
  rx: boolean;
  aliases: string[];
  /** true: the admin confirms `rx` for a medicine whose status was unknown. Without it an unknown "me recetë" stays unknown. */
  rxKnown?: true;
};

export type MedicineWrite =
  | { ok: true; medicine: Medicine }
  | { ok: false; reason: 'missing-name' | 'duplicate' | 'not-found' };

export type RemoveMedicineResult = 'ok' | 'not-found' | 'in-use';

export type ActionResult = 'ok' | 'not-allowed';

/**
 * `too-many-attempts`: 10 wrong codes at this pharmacy, typed codes wait 15 minutes.
 * `code-blocked`: 5 wrong codes for this reservation, it no longer accepts a typed code. The QR works in both cases.
 */
export type HandOverResult = ActionResult | 'too-many-attempts' | 'code-blocked';

export type MedicineHit = Medicine & {
  /** How many pharmacies have at least one free box. */
  pharmacyCount: number;
};

export type PharmacyAvailability = {
  updatedAt?: number;
  pharmacy: Pharmacy;
  /** Boxes a patient can still reserve there: on the shelf minus the ones held for confirmed reservations. */
  qty: number;
};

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

export type BroadcastInput = { medId: string; patientId: string; patientName: string; lat?: number; lng?: number };

export type PatientRequest = MedRequest & { medicine: Medicine; haveIt: Pharmacy[] };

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

export type StockLine = {
  updatedAt?: number;
  medicine: Medicine;
  /** Boxes on the shelf, as reported by the pharmacy. */
  qty: number;
  /** Boxes held for confirmed reservations. `qty` can't go below this. */
  held: number;
  /** Open patient requests for this medicine right now. */
  demand: number;
};

export type StockMovementDetail = StockMovement & { medicine: Medicine };

export type DoctorListing = Doctor & {
  /** Start of the first free slot in the next 7 days, or null. */
  nextFree: number | null;
};

export type AppointmentDetail = Appointment & { doctor: Doctor };

export type BookInput = {
  doctorId: string;
  patientId: string;
  patientName: string;
  /** Who comes, when it is not the patient of the account (a child, a parent). 1 to 120 characters. */
  forName?: string;
  /** Start of the slot, in ms since 1970. */
  start: number;
  reason: string;
};

export type User = TestUser;

export type Credentials = {
  email: string;
  password: string;
  /** The role the person picked on the first screen. If given, the account must have that role. */
  role?: Role;
};

export type SignInResult = { ok: true; user: User } | { ok: false; reason: 'invalid' };

export type RegisterInput = { name: string; email: string; password: string };

export type AccountProblem = 'missing-name' | 'invalid-email' | 'weak-password' | 'email-taken';

export type RegisterResult = { ok: true; user: User } | { ok: false; reason: AccountProblem };

export type RegisterProviderResult =
  | { ok: true; user: User }
  | { ok: false; reason: AccountProblem | 'missing-details' | 'missing-license' };

export type RegisterPharmacyInput = {
  latitude?: number;
  longitude?: number;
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
  latitude?: number;
  longitude?: number;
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

export type PasswordResetResult = { ok: true } | { ok: false; reason: 'invalid-email' };

/** The new-password screen's way in: the link from the email. `invalid`: not a recovery link, used or expired. */
export type RecoveryResult = { ok: true; user: User } | { ok: false; reason: 'invalid' };

export type ProfileInput = { name: string; phone: string };
export type ProfileProblem = 'not-allowed' | 'missing-name' | 'invalid-phone';
export type UpdateProfileResult = { ok: true; user: User } | { ok: false; reason: ProfileProblem };

/**
 * The uploaded licence of a pharmacy or doctor, for the admin who checks it and for its owner. `url` is null when the
 * file is there but can't be opened (the demo's sample registrations have no real file).
 */
export type LicenseFile = { url: string | null; mimeType: string };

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
  /** Why it was refused or suspended. */
  note?: string;
  /** The same licence was suspended on another profile, maybe one that has been deleted. Shown before the admin decides. */
  suspendedBefore?: { name?: string; reason: string; at: number };
  /** Why and when it was refused the last time. Only while a licence that was sent again waits for the admin. */
  refusedBefore?: { reason: string; at: number };
  /** Whether the admin has confirmed the map location. Approval waits for it. */
  locationConfirmed: boolean;
  /** The confirmed point, or the one suggested at signup. Missing when there is neither. */
  latitude?: number;
  longitude?: number;
};

export type VerificationChecks = { registry: boolean; address: boolean };

/**
 * `needs-location`: the admin must confirm the map location (setProfileLocation) before approving. `needs-license`: the
 * owner has not uploaded the licence yet. `license-changed`: the owner replaced the file after `getLicenseFile`
 * first gave it, or it was never read. The admin opens the request again and looks at the new one.
 */
export type ApproveResult = ActionResult | 'needs-location' | 'needs-license' | 'license-changed';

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

export type PharmacyMedicineAvailability = { medicine: Medicine; qty: number; updatedAt?: number };
export type PharmacyContact = { phone: string; hours: string };
export type FavoriteKind = 'medicine' | VerificationKind;
export type Favorite = { kind: FavoriteKind; targetId: string; createdAt: number };
/** A medicine a patient saved ("Të ruajturat"), for the ones they buy every month. `notify` asks for a message when it is back in stock. */
export type SavedMedicine = { medId: string; savedAt: number; notify: boolean };
/** How far a pharmacy can be for the patient to count it as "afër", in km. The patient picks one in the Profile (default 5). */
export const ALERT_RADIUS_OPTIONS = [2, 5, 10];
export const DEFAULT_ALERT_RADIUS_KM = 5;
/**
 * The patient's account-level setting for "Njoftimet për barnat e ruajtura". OFF by default: nothing is sent until the
 * patient turns it on. `latitude`/`longitude` is where the patient is, rounded to 3 decimals (about 100 m), so the
 * backend can tell which pharmacies are within `radiusKm` without following the phone.
 */
export type MedicineAlertSettings = { enabled: boolean; radiusKm: number; latitude?: number; longitude?: number };
export const DEFAULT_MEDICINE_ALERTS: MedicineAlertSettings = { enabled: false, radiusKm: DEFAULT_ALERT_RADIUS_KM };
/** Rounds a coordinate to 3 decimals before it leaves the phone. */
export const roundCoordinate = (value: number) => Math.round(value * 1000) / 1000;
export type TimeOff = { id: string; doctorId: string; start: number; end: number; note?: string };
export type AddTimeOffResult =
  | { ok: true; id: string }
  | { ok: false; reason: 'invalid' | 'not-allowed' | 'has-appointments' };
export type PushPlatform = 'ios' | 'android' | 'web';
export type UpdatePasswordResult = ActionResult | 'weak-password';
export type LicenseUpload = {
  name: string;
  mimeType: string;
  data: ArrayBuffer | Blob;
  /** Where the picked file is on this phone. Only the demo uses it, to show the file back. */
  uri?: string;
};
export type UploadLicenseResult = ActionResult | 'invalid-file';
/** A small square picture from `smallPhoto`. `uri` is where it is on this device: the preview, and the demo's photo. */
export type PhotoUpload = { data: ArrayBuffer; uri: string };
export type SetPhotoResult = ActionResult | 'invalid-file' | 'needs-consent';
export type ResubmitLicenseResult = UploadLicenseResult | 'invalid-number';
export type DataErrorCode = 'limit-reached' | 'too-many-attempts' | 'code-blocked' | 'not-signed-in' | 'not-allowed' | 'network' | 'unknown' | 'confirm-email' | 'pharmacy-closed';

export const MIN_PASSWORD_LENGTH = 6;

/** A phone number as typed, or empty (no number): digits with spaces, +, ( ) / . -, at least six digits after the zeros in front, not one digit repeated, 40 long. */
export function validPhone(phone: string): boolean {
  const text = phone.trim();
  // Groups of digits, some in brackets, with a few signs between them: "044 123 456", "(028) 000-101", "+383 (0)44/123-456".
  const groups = /^\+?(?:\(\d+\)|\d)(?:[ /.-]{0,3}(?:\(\d+\)|\d))*$/;
  const digits = text.replace(/\D/g, '');
  const own = digits.replace(/^0+/, '');
  return !text || (text.length <= 40 && own.length >= 6 && digits.length <= 15 && new Set(digits).size > 1 && groups.test(text));
}

/**
 * What is wrong with a number typed from under a barcode, in words for the person, or nothing. Medicine packs carry EAN-13,
 * EAN-8 or UPC-A, and the last digit of each is worked out from the others: one wrong or swapped digit does not pass.
 */
export function barcodeProblem(code: string): string | undefined {
  if (!/^(\d{8}|\d{12,13})$/.test(code)) return 'Barkodi ka 8, 12 ose 13 shifra.';
  const sum = [...code].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
  return sum % 10 ? 'Një shifër nuk përputhet. Krahasoje numrin me paketën.' : undefined;
}

/** The same pack reads as 12 digits on Android and 13 on iOS (UPC-A is an EAN-13 that starts with 0). Always keep 13. */
export const wholeBarcode = (code: string) => (/^\d{12}$/.test(code) ? `0${code}` : code);

export const mimeOfName = (name: string): string =>
  /\.pdf$/i.test(name) ? 'application/pdf' : /\.png$/i.test(name) ? 'image/png' : 'image/jpeg';

/** Fields that can be checked before asking either backend to create the account. */
export function accountFieldProblem(name: string, email: string, password: string): AccountProblem | null {
  if (!name.trim()) return 'missing-name';
  if (!looksLikeEmail(email)) return 'invalid-email';
  if (password.length < MIN_PASSWORD_LENGTH) return 'weak-password';
  return null;
}

export const recipientOf = (user: User): string => user.linkedId ?? user.id;

/** The text of the QR, or null when this person may not show it (not the patient, or not confirmed yet). */
export function pickupQrPayload({ id, pickupToken }: Pick<Reservation, 'id' | 'pickupToken'>): string | null {
  return pickupToken ? `mjeku:pickup:${id}:${pickupToken}` : null;
}

/** `code` is the token from the QR. Pass it to handOverReservation as it is. */
export function parsePickupQr(text: string): { id: string; code: string } | null {
  const match = /^mjeku:pickup:([a-zA-Z0-9][a-zA-Z0-9-]{0,127}):([0-9a-f]{32})(?![\s\S])/.exec(text);
  return match ? { id: match[1], code: match[2] } : null;
}

export function validCoordinates(lat: unknown, lng: unknown): boolean {
  return typeof lat === 'number' && lat >= -90 && lat <= 90 &&
    typeof lng === 'number' && lng >= -180 && lng <= 180;
}

export function registrationCoords(latitude?: number, longitude?: number): Coords | undefined {
  if (latitude === undefined && longitude === undefined) return undefined;
  if (latitude === undefined || longitude === undefined || !validCoordinates(latitude, longitude)) {
    throw new DataError('not-allowed', 'Koordinatat e profilit nuk janë të vlefshme.');
  }
  return { latitude, longitude };
}

export const validLicenseNumber = (number: string) => !!number.trim() && [...number.trim()].length <= 100;

export function validLicenseFile(file: LicenseUpload): boolean {
  const size = 'byteLength' in file.data ? file.data.byteLength : file.data.size;
  return !!file.name.trim() && size > 0 && size <= 5 * 1024 * 1024 &&
    ['image/jpeg', 'image/png', 'application/pdf'].includes(file.mimeType);
}

export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const errorMessages: Record<DataErrorCode, string> = {
  'limit-reached': 'Ke arritur kufirin. Provo përsëri më vonë.',
  'too-many-attempts': 'Shumë prova të gabuara. Provo pas 15 minutash.',
  'code-blocked': 'Kodi u bllokua pas 5 provave të gabuara. Pacienti mund ta anulojë dhe ta rezervojë përsëri.',
  'not-signed-in': 'Hyr në llogari për të vazhduar.',
  'not-allowed': 'Ky veprim nuk lejohet.',
  network: 'Nuk pati lidhje me serverin. Kontrollo internetin dhe provo përsëri.',
  unknown: 'Ndodhi një gabim. Provo përsëri.',
  'confirm-email': 'Konfirmo adresën e emailit, pastaj hyr në llogari.',
  'pharmacy-closed': 'Barnatorja është e mbyllur tani. Rezervo kur të hapet ose zgjidh një tjetër.',
};

export class DataError extends Error {
  constructor(readonly code: DataErrorCode, message = errorMessages[code]) {
    super(message);
    this.name = 'DataError';
  }
}

const HOUR = 60 * 60_000;
/** The most medicines one stock search returns (the database does the same). */
export const STOCK_SEARCH_LIMIT = 50;

/** How long a pending reservation waits for the pharmacy. Then it closes as `unanswered`. */
export const ANSWER_MS = HOUR;
/** The longest a confirmed reservation holds the box. It ends earlier when the pharmacy closes before that. */
export const HOLD_MS = 2 * HOUR;
/** How long a request to the pharmacies nearby stays open. */
export const REQUEST_MS = 24 * HOUR;

export function startOfDay(t = Date.now()) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export interface DataSource {
  onDataChange(listener: () => void): () => void;
  listMedicines(): Promise<Medicine[]>;
  getMedicine(id: string): Promise<Medicine | null>;
  searchMedicines(query: string): Promise<MedicineHit[]>;
  /** For a search that found nothing: at most three names that look like what was typed, the closest first. */
  suggestMedicines(query: string): Promise<string[]>;
  pharmaciesWithMedicine(medId: string): Promise<PharmacyAvailability[]>;
  listOnDutyPharmacies(): Promise<Pharmacy[]>;
  getPharmacy(id: string): Promise<Pharmacy | null>;
  /**
   * Throws DataError 'pharmacy-closed' outside the pharmacy's hours, unless it is on duty, and 'limit-reached' over the
   * patient's limits.
   * The reservation starts as `pending`, or as `confirmed` when this pharmacy answered "E kemi" to the patient's open
   * request in the last 60 minutes and a box is free. It closes that request.
   */
  reserve(input: ReserveInput): Promise<Reservation>;
  confirmReservation(id: string): Promise<ConfirmResult>;
  rejectReservation(id: string): Promise<ActionResult>;
  cancelReservation(id: string, by?: 'patient' | 'pharmacy'): Promise<ActionResult>;
  /** Hands a reservation over only with the 4-digit code the patient told the pharmacist, or the `code` from parsePickupQr. */
  handOverReservation(id: string, code: string): Promise<HandOverResult>;
  expireReservations(now?: number): Promise<number>;
  getReservation(id: string): Promise<ReservationDetail | null>;
  listPatientReservations(patientId: string): Promise<ReservationDetail[]>;
  listPharmacyReservations(pharmacyId: string): Promise<ReservationDetail[]>;
  broadcastRequest(input: BroadcastInput): Promise<MedRequest>;
  answerRequest(requestId: string, pharmacyId: string, answer: 'has' | 'no'): Promise<ActionResult>;
  closeRequest(requestId: string): Promise<ActionResult>;
  listPatientRequests(patientId: string): Promise<PatientRequest[]>;
  listPharmacyRequests(pharmacyId: string): Promise<PharmacyRequest[]>;
  getPatientSummary(patientId: string): Promise<PatientSummary>;
  getPharmacySummary(pharmacyId: string): Promise<PharmacySummary>;
  /** Without words: the pharmacy's own stock list. With words: up to `STOCK_SEARCH_LIMIT` medicines of the whole catalogue. */
  getStock(pharmacyId: string, query?: string): Promise<StockLine[]>;
  setStock(pharmacyId: string, medId: string, qty: number, by?: string): Promise<number>;
  listStockHistory(pharmacyId: string, medId?: string): Promise<StockMovementDetail[]>;
  listDoctors(): Promise<DoctorListing[]>;
  getDoctor(id: string): Promise<Doctor | null>;
  listFreeSlots(doctorId: string, dayStart: number): Promise<number[]>;
  bookAppointment(input: BookInput): Promise<BookResult>;
  /** Throws DataError 'limit-reached' after 10 moves in an hour. */
  rescheduleAppointment(id: string, start: number): Promise<RescheduleResult>;
  getWorkingHours(doctorId: string): Promise<WorkingHours | null>;
  setWorkingHours(doctorId: string, hours: WorkingHours): Promise<SetHoursResult>;
  /**
   * The signed-in, approved doctor's own photo, new or in place of the old one. Without `consent` nothing is sent.
   * Location and other file data are taken out first (`cleanPhoto`).
   */
  setDoctorPhoto(photo: PhotoUpload, consent: boolean): Promise<SetPhotoResult>;
  /** Takes the photo and the consent back. The doctor for their own, the admin for an unsuitable one. */
  removeDoctorPhoto(doctorId: string): Promise<ActionResult>;
  cancelAppointment(id: string): Promise<ActionResult>;
  cancelAppointmentByDoctor(id: string, reason: string): Promise<ActionResult>;
  /** booked → arrived or noshow, arrived → done, and noshow → arrived on the day of the visit. */
  setAppointmentStatus(
    id: string,
    status: 'arrived' | 'noshow' | 'done',
  ): Promise<ActionResult>;
  joinWaitlist(doctorId: string, patientId: string): Promise<ActionResult>;
  leaveWaitlist(doctorId: string, patientId: string): Promise<ActionResult>;
  isOnWaitlist(doctorId: string, patientId: string): Promise<boolean>;
  countWaitlist(doctorId: string): Promise<number>;
  listDoctorAppointments(doctorId: string, from: number, to: number): Promise<Appointment[]>;
  /**
   * For the doctor of this visit: the finished visits of the same person at this doctor in the year before it, newest
   * first. Somebody the account booked for is a different person from its owner.
   */
  listEarlierVisits(appointmentId: string): Promise<Appointment[]>;
  listPatientAppointments(patientId: string): Promise<AppointmentDetail[]>;
  signIn(credentials: Credentials): Promise<SignInResult>;
  register(input: RegisterInput): Promise<RegisterResult>;
  registerPharmacy(input: RegisterPharmacyInput): Promise<RegisterProviderResult>;
  registerDoctor(input: RegisterDoctorInput): Promise<RegisterProviderResult>;
  /** `redirectTo`: the new-password screen of this build; EXPO_PUBLIC_PASSWORD_RESET_URL wins over it. */
  requestPasswordReset(email: string, redirectTo?: string): Promise<PasswordResetResult>;
  /** Signs in with the link from the reset email, so `updatePassword` can follow. */
  openRecoveryLink(url: string): Promise<RecoveryResult>;
  /** The signed-in person's name and phone. A doctor's name can't change, a pharmacy uses `updatePharmacyContact`. */
  updateMyProfile(input: ProfileInput): Promise<UpdateProfileResult>;
  /** Null when nothing was uploaded, or when this person may not see it. */
  getLicenseFile(kind: VerificationKind, id: string): Promise<LicenseFile | null>;
  attachLicense(kind: VerificationKind): Promise<{ fileName: string }>;
  signOut(): Promise<void>;
  getDemoAccount(role: Role): Promise<{ name: string; email: string; password: string }>;
  listVerifications(status?: VerificationStatus): Promise<VerificationItem[]>;
  getVerification(kind: VerificationKind, id: string): Promise<VerificationItem | null>;
  approveVerification(
    kind: VerificationKind,
    id: string,
    checks: VerificationChecks,
  ): Promise<ApproveResult>;
  rejectVerification(kind: VerificationKind, id: string, reason: string): Promise<ActionResult>;
  suspendProvider(kind: VerificationKind, id: string, reason: string): Promise<ActionResult>;
  restoreProvider(kind: VerificationKind, id: string): Promise<ActionResult>;
  getAdminSummary(): Promise<AdminSummary>;
  addMedicine(input: MedicineInput): Promise<MedicineWrite>;
  updateMedicine(id: string, input: MedicineInput): Promise<MedicineWrite>;
  removeMedicine(id: string): Promise<RemoveMedicineResult>;
  listNotifications(recipientId: string): Promise<AppNotification[]>;
  getUnreadCount(recipientId: string): Promise<number>;
  markNotificationRead(id: string): Promise<ActionResult>;
  markAllNotificationsRead(recipientId: string): Promise<void>;
  setDataLocation(coords: Coords | null): void;
  listPharmacyAvailability(pharmacyId: string): Promise<PharmacyMedicineAvailability[]>;
  adjustStock(pharmacyId: string, medId: string, delta: number, by?: string): Promise<number>;
  setOnDuty(pharmacyId: string, onDuty: boolean): Promise<ActionResult>;
  updatePharmacyContact(pharmacyId: string, contact: PharmacyContact): Promise<ActionResult>;
  /** Null when no confirmed reservation has this code. Throws DataError 'too-many-attempts' after 10 wrong codes in 15 minutes. */
  findReservationByCode(pharmacyId: string, code: string): Promise<ReservationDetail | null>;
  findMedicineByBarcode(barcode: string): Promise<Medicine | null>;
  /** Only the admin. */
  addMedicineBarcode(medicineId: string, barcode: string): Promise<ActionResult>;
  listFavorites(): Promise<Favorite[]>;
  setFavorite(kind: FavoriteKind, targetId: string, on: boolean): Promise<ActionResult>;
  /** The signed-in patient's saved medicines, newest first. A guest has none. */
  listSavedMedicines(): Promise<SavedMedicine[]>;
  /** Saves or removes a saved medicine. `not-allowed` for a guest or an unknown medicine. */
  setSavedMedicine(medId: string, on: boolean): Promise<ActionResult>;
  /** The per-medicine "Më njofto kur ka në stok" switch. It only has an effect while the account setting is on. */
  setSavedNotify(medId: string, on: boolean): Promise<ActionResult>;
  /** The account setting for saved-medicine notifications. A guest gets the defaults (off). */
  getMedicineAlerts(): Promise<MedicineAlertSettings>;
  /** Turns the account setting on or off and sets the radius. `not-allowed` for a guest, an unknown radius or bad coordinates. */
  setMedicineAlerts(settings: MedicineAlertSettings): Promise<ActionResult>;
  listRecentSearches(): Promise<string[]>;
  addRecentSearch(query: string): Promise<ActionResult>;
  clearRecentSearches(): Promise<void>;
  addTimeOff(doctorId: string, start: number, end: number, note?: string): Promise<AddTimeOffResult>;
  removeTimeOff(id: string): Promise<ActionResult>;
  listTimeOff(doctorId: string, from: number, to: number): Promise<TimeOff[]>;
  registerPushToken(token: string, platform: PushPlatform): Promise<ActionResult>;
  unregisterPushToken(token: string): Promise<ActionResult>;
  deleteAccount(): Promise<ActionResult>;
  updatePassword(newPassword: string): Promise<UpdatePasswordResult>;
  uploadLicense(file: LicenseUpload): Promise<UploadLicenseResult>;
  /** A refused pharmacy or doctor sends the number and the file again. The profile goes back to `pending`. */
  resubmitLicense(number: string, file: LicenseUpload): Promise<ResubmitLicenseResult>;
  setProfileLocation(kind: VerificationKind, id: string, lat: number, lng: number): Promise<ActionResult>;
  restoreSession(): Promise<User | null>;
  onSessionChange(listener: (user: User | null) => void): () => void;
}
