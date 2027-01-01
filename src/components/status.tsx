// The words for every status in the app, in one place: a status reads the same on every screen and for every role.
import { LOW_STOCK_MAX, stockLabel, StatusText, type StatusTone } from '@/components/ui';
import type { Appointment, AppointmentStatus, ReservationStatus } from '@/data/api';

type Look = { tone: StatusTone; label: string };

/** `unanswered` is new in the backend (nobody confirmed within 60 minutes). Older data never has it. */
export type AnyReservationStatus = ReservationStatus | 'unanswered';

export const RESERVATION_STATUS: Record<AnyReservationStatus, Look> = {
  pending: { tone: 'low', label: 'Pret konfirmimin' },
  confirmed: { tone: 'ok', label: 'Gati' },
  picked: { tone: 'neutral', label: 'U mor' },
  rejected: { tone: 'out', label: 'E refuzuar' },
  cancelled: { tone: 'neutral', label: 'E anuluar' },
  expired: { tone: 'out', label: 'Skadoi' },
  unanswered: { tone: 'out', label: 'Pa përgjigje' },
};

export const APPOINTMENT_STATUS: Record<AppointmentStatus, Look> = {
  booked: { tone: 'info', label: 'I caktuar' },
  arrived: { tone: 'info', label: 'Erdhi' },
  done: { tone: 'ok', label: 'Kryer' },
  noshow: { tone: 'neutral', label: 'Nuk erdhi' },
  cancelled: { tone: 'neutral', label: 'U anulua' },
};

const waiting = { ios: 'clock.fill', md: 'schedule' } as const;

export function ReservationStatusText({ status }: { status: AnyReservationStatus }) {
  return <StatusText {...RESERVATION_STATUS[status]} {...(status === 'pending' ? { icon: waiting } : {})} />;
}

export function AppointmentStatusText({ status, cancelledBy }: Pick<Appointment, 'status' | 'cancelledBy'>) {
  // Cancelled by somebody else: the patient has to know.
  const lost = status === 'cancelled' && (cancelledBy === 'doctor' || cancelledBy === 'profile');
  return <StatusText {...APPOINTMENT_STATUS[status]} {...(lost ? { tone: 'out' } : {})} />;
}

/** "Ka në stok", "Pak të mbetura" or "S'ka", from the number of free boxes. */
export function StockStatus({ qty }: { qty: number }) {
  return <StatusText tone={qty <= 0 ? 'out' : qty <= LOW_STOCK_MAX ? 'low' : 'ok'} label={stockLabel(qty)} />;
}

/** @deprecated Use `ReservationStatusText`. */
export const ReservationPill = ReservationStatusText;
/** @deprecated Use `AppointmentStatusText`. */
export const AppointmentPill = AppointmentStatusText;
