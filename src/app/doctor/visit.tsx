// One visit: who, when, why, what can be done with it, who booked it, and the earlier visits of the same person.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { CancelVisit } from '@/components/doctors/cancel-visit';
import { addDays, dayMonth, longDate } from '@/components/doctors/dates';
import { endOf } from '@/components/doctors/day';
import { markVisit, withPending, type Mark } from '@/components/doctors/visits';
import { AppointmentStatusText } from '@/components/status';
import { usePendingKeys } from '@/components/Toast';
import {
  Body, Button, ButtonPair, EmptyState, ErrorState, Group, LoadingRows, Meta, OfflineNote, Row, Screen, Section, Title,
} from '@/components/ui';
import { listDoctorAppointments, listEarlierVisits, startOfDay, type Appointment } from '@/data/api';
import { hhmm } from '@/lib/format';
import { useOnline, useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { space } from '@/theme';

export default function VisitScreen() {
  const { id, day: dayParam } = useLocalSearchParams<{ id: string; day: string }>();
  const docId = useUser().linkedId ?? 'd1';
  const now = useNow();
  const online = useOnline();
  const day = Number(dayParam);
  const pending = usePendingKeys();
  const loaded = useQuery(async () => {
    if (!Number.isFinite(day)) return null;
    const list = await listDoctorAppointments(docId, day, addDays(day, 1));
    return list.find((a) => a.id === id) ?? null;
  }, [docId, id, day]);
  const { refreshing, onRefresh } = useRefresh(loaded.refresh);
  const visit = loaded.data ? withPending(loaded.data, pending) : loaded.data;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} avoidKeyboard>
      <Stack.Screen options={{ title: 'Vizita' }} />
      {visit && (loaded.error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      {visit === undefined ? (
        loaded.error ? <ErrorState title="Vizita nuk u ngarkua" text={loaded.failure?.message} onRetry={() => void loaded.retry()} /> : <LoadingRows count={3} />
      ) : visit === null ? (
        <EmptyState tone="blue" title="Ky termin nuk është më" text="U anulua, ose pacienti e zhvendosi në një orë tjetër." actionLabel="Shiko ditën"
          onAction={() => router.dismissTo({ pathname: '/doctor', params: Number.isFinite(day) ? { day: String(day) } : {} })} />
      ) : (
        <Visit visit={visit} now={now} refresh={loaded.refresh} />
      )}
    </Screen>
  );
}

function Visit({ visit, now, refresh }: { visit: Appointment & { saving: boolean }; now: number; refresh: () => Promise<void> }) {
  const over = endOf(visit) <= now;
  const today = startOfDay(visit.start) === startOfDay(now);
  const booked = visit.status === 'booked';
  // An early patient may come in, but only on the day of the visit.
  const canArrive = booked && (visit.start <= now || today);
  const mark = (status: Mark) => markVisit(visit, status, refresh, booked && over);

  return (
    <>
      <View style={styles.head}>
        <Title>{visit.patientName}</Title>
        <Body>{longDate(visit.start, now)}, {hhmm(visit.start)} deri {hhmm(endOf(visit))}</Body>
        <AppointmentStatusText status={visit.status} />
        {visit.bookedBy ? <Meta>E caktoi {visit.bookedBy}</Meta> : null}
      </View>
      {canArrive ? (
        <ButtonPair>
          <Button label="Erdhi" variant="blue" onPress={() => mark('arrived')} />
          {visit.start <= now ? <Button label="Nuk erdhi" variant="tonal" onPress={() => mark('noshow')} /> : null}
        </ButtonPair>
      ) : visit.status === 'arrived' ? (
        <Button label="Përfundo vizitën" variant="blue" disabled={visit.saving} onPress={() => mark('done')} />
      ) : visit.status === 'noshow' && today ? (
        <Button label="Erdhi me vonesë" variant="blue" disabled={visit.saving} onPress={() => mark('arrived')} />
      ) : null /* A finished visit has no action yet: "Shkruaj raportin" belongs here, as the one filled button. */}

      <Section title="Arsyeja">
        <Body>{visit.reason || 'Pacienti nuk shkroi arsye.'}</Body>
      </Section>
      <Earlier visit={visit} now={now} />
      {booked && visit.start > now ? <CancelVisit appointment={visit} onCancelled={() => router.back()} /> : null}
    </>
  );
}

function Earlier({ visit, now }: { visit: Appointment; now: number }) {
  const { data, error, retry } = useQuery(() => listEarlierVisits(visit.id), [visit.id, visit.start]);
  return (
    <Section title="Vizitat e mëparshme">
      {!data ? (
        error ? <ErrorState onRetry={() => void retry()} /> : <LoadingRows count={2} />
      ) : data.length ? (
        <Group>{data.map((a) => <Row key={a.id} title={dayMonth(a.start, now)} meta={a.reason || 'Pa arsye të shënuar'} />)}</Group>
      ) : <Meta>Asnjë te ti në vitin e fundit.</Meta>}
    </Section>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[4], paddingBottom: space[12] },
});
