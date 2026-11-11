import { Pill } from '@/components/ui';
import type { AppointmentStatus, ReservationStatus } from '@/data/demo';
import { useColors, type Palette } from '@/theme';

type Look = { label: string; color: string; bg: string };

const res = (c: Palette): Record<ReservationStatus, Look> => ({
  pending: { label: 'NË PËRGATITJE', color: c.ink, bg: c.amberSoft },
  ready: { label: 'GATI PËR MARRJE', color: c.green, bg: c.greenSoft },
  picked: { label: 'U MOR', color: c.muted, bg: c.line },
  cancelled: { label: 'ANULUAR', color: c.red, bg: c.redSoft },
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
