import { Pill } from '@/components/ui';
import type { AppointmentStatus, ReservationStatus } from '@/data/demo';
import { useColors, type Palette } from '@/theme';

type Look = { label: string; color: string; bg: string };

const res = (c: Palette): Record<ReservationStatus, Look> => ({
  pending: { label: 'PRET KONFIRMIMIN', color: c.ink, bg: c.amberSoft },
  confirmed: { label: 'E KONFIRMUAR', color: c.green, bg: c.greenSoft },
  picked: { label: 'U MOR', color: c.muted, bg: c.line },
  rejected: { label: 'E REFUZUAR', color: c.red, bg: c.redSoft },
  cancelled: { label: 'E ANULUAR', color: c.muted, bg: c.line },
  expired: { label: 'E SKADUAR', color: c.red, bg: c.redSoft },
});

const appt = (c: Palette): Record<AppointmentStatus, Look> => ({
  booked: { label: 'I CAKTUAR', color: c.blue, bg: c.blueSoft },
  arrived: { label: 'NË PRITJE', color: c.ink, bg: c.amberSoft },
  done: { label: 'KRYER', color: c.green, bg: c.greenSoft },
  noshow: { label: 'NUK ERDHI', color: c.red, bg: c.redSoft },
  cancelled: { label: 'ANULUAR', color: c.muted, bg: c.line },
});

export function ReservationPill({ status }: { status: ReservationStatus }) {
  const c = useColors();
  return <Pill {...res(c)[status]} />;
}

export function AppointmentPill({ status }: { status: AppointmentStatus }) {
  const c = useColors();
  return <Pill {...appt(c)[status]} />;
}
