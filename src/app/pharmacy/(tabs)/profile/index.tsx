import { router } from 'expo-router';
import { useState } from 'react';

import { useAuth, useUser } from '@/auth/AuthContext';
import { openStatus } from '@/components/hours';
import { TopTitle } from '@/components/nav';
import { PhoneNotifications } from '@/components/NotificationSettings';
import { usePharmacyWork } from '@/components/PharmacyActions';
import { parseHours } from '@/components/pharmacy/logic';
import {
  Avatar, EmptyState, ErrorState, Group, LoadingRows, Notice, OfflineNote, Row, Screen, Section, SwitchRow, ValueRow,
} from '@/components/ui';
import { VerificationBanner } from '@/components/VerificationBanner';
import { DATA_SOURCE, getPharmacy, setOnDuty, type Pharmacy } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useMutation, useOnline, useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

export default function PharmacyProfile() {
  const user = useUser();
  const { signOut } = useAuth();
  const { phId, finishWork } = usePharmacyWork();
  const online = useOnline();
  const { data: ph, error, refresh } = useQuery(() => getPharmacy(phId), [phId]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    setFailed(false);
    try {
      // What still waits is written while the person is signed in.
      await finishWork();
      await signOut();
    } catch {
      setLeaving(false);
      setFailed(true);
    }
  };

  const openDelete = async () => {
    await finishWork().catch(() => undefined);
    router.push('/delete-account');
  };

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Profili" />
      <VerificationBanner status={ph?.verification} license={ph?.license} refresh={refresh} who="pharmacy" />
      {ph && (error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      {ph ? <PharmacyDetails pharmacy={ph} refresh={refresh} /> : ph === null
        ? <EmptyState title="Barnatorja nuk u gjet" text="Rifreskoje, ose shkruaji adminit." actionLabel="Rifresko" onAction={onRefresh} />
        : error ? <ErrorState onRetry={onRefresh} busy={refreshing} /> : <LoadingRows count={3} />}
      <Section title="Njoftimet">
        <PhoneNotifications what="Kërkesat dhe rezervimet e reja" />
      </Section>
      <Section title="Llogaria" footnote={DATA_SOURCE === 'demo' ? 'Provë: të dhënat janë demo dhe fshihen kur rihapet aplikacioni.' : undefined}>
        <Group>
          <Row leading={<Avatar name={user.name} />} title={user.name} meta={user.email} />
          <Row title="Privatësia dhe kushtet" chevron onPress={() => router.push('/legal')} />
          <Row title="Dil nga llogaria" busy={leaving} onPress={() => void leave()} />
          <Row title="Fshije llogarinë" destructive disabled={leaving} onPress={() => void openDelete()} />
        </Group>
        {failed ? <Notice tone="error" text="Nuk u bë dalja nga llogaria. Provo përsëri." /> : null}
      </Section>
    </Screen>
  );
}

function PharmacyDetails({ pharmacy: ph, refresh }: { pharmacy: Pharmacy; refresh: () => Promise<void> }) {
  const now = useNow(30_000);
  const duty = useMutation(setOnDuty);
  // The switch moves at once and goes back when it was not saved.
  const [wanted, setWanted] = useState<boolean>();
  const onDuty = wanted ?? ph.onDuty;
  const status = openStatus(ph.hours, new Date(now), onDuty);
  const edit = () => router.push('/pharmacy/contact');

  const change = async (next: boolean) => {
    setWanted(next);
    const result = await duty.run(ph.id, next);
    if (result.ok) await refresh();
    else haptic.error();
    setWanted(undefined);
  };

  return (
    <>
      <Group>
        <Row title={ph.name} meta={ph.address} />
        <SwitchRow title="Kujdestare sot" meta="Pacientët të shohin të hapur në çdo orë, derisa ta fikësh." value={onDuty} disabled={duty.pending}
          onChange={(next) => void change(next)} />
        <ValueRow label="Orari" value={ph.hours || 'Shtoje'} chevron onPress={edit} accessibilityHint="Ndrysho orarin" />
        <ValueRow label="Telefoni" value={ph.phone || 'Shtoje'} chevron onPress={edit} accessibilityHint="Ndrysho telefonin" />
      </Group>
      {duty.failure ? <Notice tone="error" text={`Kujdestaria nuk u ruajt. ${duty.failure.message}`} /> : null}
      {parseHours(ph.hours) ? <Notice tone="info" text={`Pacientët shohin: ${status.label}.`} /> : (
        <Notice tone="warn" text="Nga ky orar pacientët nuk e kuptojnë kur je hapur. Zgjidhi orët përsëri." actionLabel="Ndrysho orarin" onAction={edit} />
      )}
    </>
  );
}
