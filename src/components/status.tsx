import { Pill } from '@/components/ui';
import type { AppointmentStatus, ReservationStatus } from '@/data/api';
import { useColors, type Palette } from '@/theme';

type Look = { label: string; color: string; bg: string };

const res = (c: Palette): Record<ReservationStatus, Look> => ({
  pending: { label: 'Pret konfirmimin', color: c.amberText, bg: c.amberSoft },
  confirmed: { label: 'Gati', color: c.greenText, bg: c.greenSoft },
  picked: { label: 'U mor', color: c.muted, bg: c.line },
  rejected: { label: 'E refuzuar', color: c.red, bg: c.redSoft },
  cancelled: { label: 'E anuluar', color: c.muted, bg: c.line },
  expired: { label: 'Skadoi', color: c.red, bg: c.redSoft },
  unanswered: { label: 'Pa përgjigje', color: c.red, bg: c.redSoft },
});

const appt = (c: Palette): Record<AppointmentStatus, Look> => ({
  booked: { label: 'I caktuar', color: c.blueText, bg: c.blueSoft },
  arrived: { label: 'Erdhi', color: c.amberText, bg: c.amberSoft },
  done: { label: 'Kryer', color: c.greenText, bg: c.greenSoft },
  noshow: { label: 'Nuk erdhi', color: c.red, bg: c.redSoft },
  cancelled: { label: 'I anuluar', color: c.muted, bg: c.line },
});

export function ReservationPill({ status }: { status: ReservationStatus }) {
  const c = useColors();
  return <Pill {...res(c)[status]} />;
}

export function AppointmentPill({ status }: { status: AppointmentStatus }) {
  const c = useColors();
  return <Pill {...appt(c)[status]} />;
}
