import { router } from 'expo-router';
import { useState } from 'react';

import { TopTitle } from '@/components/nav';
import { byExpiry, byOldest, PharmacyLabel, PharmacyMedicine, PharmacyReservationCard, reservationKey, usePharmacyWork } from '@/components/PharmacyActions';
import { usePendingKeys } from '@/components/Toast';
import { Button, Empty, ErrorState, Icon, Muted, Pill, Screen, Segmented, Skeleton } from '@/components/ui';
import { isOpenReservation, type ReservationStatus } from '@/data/api';
import { hhmm } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { useColors } from '@/theme';

const statuses: Record<ReservationStatus, string> = {
  pending: 'Pret konfirmimin',
  confirmed: 'E konfirmuar',
  picked: 'U dorëzua',
  rejected: 'E refuzuar',
  cancelled: 'E anuluar',
  expired: 'E skaduar',
  unanswered: 'Pa përgjigje',
};

export default function PharmacyReservations() {
  const c = useColors();
  const now = useNow(30_000);
  const { reservations: { data, error, refresh } } = usePharmacyWork();
  const { refreshing, onRefresh } = useRefresh(refresh);
  const pendingKeys = usePendingKeys();
  const [segment, setSegment] = useState(0);
  const rows = data ?? [];
  const groups = [
    rows.filter((r) => r.status === 'pending').sort(byOldest),
    rows.filter((r) => r.status === 'confirmed').sort(byExpiry),
    rows.filter((r) => !isOpenReservation(r)).sort((a, b) => (b.closedAt ?? b.createdAt) - (a.closedAt ?? a.createdAt)),
  ];
  const visible = groups[segment].some((r) => !pendingKeys.has(reservationKey(r.id)));
  const handover = () => router.push('/pharmacy/handover');

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Rezervimet" />
      <Button label="Dorëzo me kod" onPress={handover}
        icon={<Icon ios="number" md="pin" size={20} color={c.paper} />} />
      <Segmented values={['Për konfirmim', 'Të mbajtura', 'Të mbyllura']} index={segment} onChange={setSegment} />
      {!data ? (error ? <ErrorState onRetry={onRefresh} /> : <><Skeleton /><Skeleton lines={2} /></>) : (
        <>
          {groups[segment].map((r) => segment !== 2 ? (
            <PharmacyReservationCard key={r.id} reservation={r} now={now} manage />
          ) : (
            <PharmacyLabel key={r.id} stripe={r.status === 'picked' ? c.green : c.field}>
              <PharmacyMedicine>{r.medicine.name} {r.medicine.strength}</PharmacyMedicine>
              <Muted>{r.patientName} · {hhmm(r.closedAt ?? r.createdAt)}</Muted>
              <Pill label={statuses[r.status]} color={c.muted} bg={c.card2} />
            </PharmacyLabel>
          ))}
          {!visible && (segment === 0 ? (
            <Empty title="Asnjë rezervim për konfirmim" text="Kërkesat e reja për barna i gjen te Sot."
              actionLabel="Hap Sot" onAction={() => router.navigate('/pharmacy')} />
          ) : segment === 1 ? (
            <Empty title="Asnjë rezervim i mbajtur" text="Konfirmo një rezervim që t'ia mbash kutinë pacientit."
              actionLabel="Shih për konfirmim" onAction={() => setSegment(0)} />
          ) : (
            <Empty title="Asnjë rezervim i mbyllur" text="Rezervimet e përfunduara shfaqen këtu."
              actionLabel="Shih të mbajturat" onAction={() => setSegment(1)} />
          ))}
        </>
      )}
    </Screen>
  );
}
