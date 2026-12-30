import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { useAccountScreen } from '@/auth/gate';
import { FavoriteDoctor, priceLabel, type MoveParams } from '@/components/doctors/booking';
import { bookingDays, dayPhrase, longDate, whenTitle } from '@/components/doctors/dates';
import { stillAt, stillFree } from '@/components/doctors/day';
import { Waitlist } from '@/components/doctors/waitlist';
import { headerBack } from '@/components/nav';
import {
  Avatar, Button, dayItem, DayStrip, distanceLabel, EmptyState, ErrorState, Group, LoadingRows, Meta, NowBlock, OfflineNote, Row, Screen,
  Section, SlotGrid, Title, ValueRow,
} from '@/components/ui';
import { getDoctor, listFreeSlots, listPatientAppointments, startOfDay } from '@/data/api';
import { hhmm } from '@/lib/format';
import { distanceKm } from '@/lib/location';
import { call, directions } from '@/lib/native';
import { useOnline, useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { space, type } from '@/theme';

/** `reason` and `who`: what was already typed in the booking sheet, handed back to it with the new time. */
type Params = { id: string; day?: string; reason?: string; who?: string } & MoveParams;

export default function DoctorPage() {
  const params = useLocalSearchParams<Params>();
  return <DoctorScreen key={`${params.id}:${params.day ?? ''}:${params.move ?? ''}`} {...params} />;
}

function DoctorScreen({ id, day: dayParam, reason, who, move, from }: Params) {
  const { coords } = useLocation();
  const online = useOnline();
  const openAccountScreen = useAccountScreen();
  const now = useNow();
  const today = startOfDay(now);
  const [picked, setPicked] = useState(Number(dayParam));
  const patientId = usePatient()?.id;
  const moving = move && Number(from) > 0 ? { move, from } : undefined;
  // Back in the browser after the move: the old time on this page is no longer true, and it must not be moved again.
  const own = useQuery(async () => (move && patientId ? stillAt(await listPatientAppointments(patientId), { move, from }) : true), [move, from, patientId]);

  const details = useQuery(() => getDoctor(id), [id]);
  const times = useQuery(async () => ({
    today,
    week: await Promise.all(bookingDays(today).map(async (day) => ({ day, slots: await listFreeSlots(id, day) }))),
  }), [id, today]);
  const { refreshing, onRefresh } = useRefresh(() => Promise.all([details.refresh(), times.refresh()]));

  const doctor = details.data;
  const week = times.data?.today === today
    ? times.data.week.map(({ day, slots }) => ({ day, slots: stillFree(slots, now).filter((t) => t !== Number(moving?.from)) }))
    : undefined;
  const firstDay = week?.find(({ slots }) => slots.length);
  const first = firstDay?.slots[0];
  const chosen = week?.find(({ day }) => day === picked) ?? firstDay ?? week?.[0];
  const morning = chosen?.slots.filter((t) => new Date(t).getHours() < 12) ?? [];
  const afternoon = chosen?.slots.filter((t) => new Date(t).getHours() >= 12) ?? [];
  const works = !!chosen && !!doctor?.workingHours.days[new Date(chosen.day).getDay()];

  const book = (start: number) => openAccountScreen('book', {
    pathname: '/patient/book',
    params: { doctorId: id, start: String(start), ...(reason ? { reason } : {}), ...(who ? { who } : {}), ...moving },
  });
  const grid = (label: string, slots: number[]) => slots.length ? (
    <View style={styles.part}>
      <Meta>{label}</Meta>
      <SlotGrid accessibilityLabel={label} slots={slots.map((t) => ({ key: t, label: hhmm(t) }))} onSelect={book} />
    </View>
  ) : null;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{
        title: moving ? 'Ndrysho orën' : '', ...headerBack(moving ? '/patient/mine' : '/patient/doctors'),
        headerRight: doctor ? () => <FavoriteDoctor doctorId={doctor.id} name={doctor.name} /> : undefined,
      }} />
      {doctor && week && (details.error || times.error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      {doctor === undefined ? (
        details.error ? <ErrorState title="Mjeku nuk u ngarkua" text={details.failure?.message} onRetry={() => void Promise.all([details.retry(), times.retry()])} /> : <LoadingRows leading="avatar" />
      ) : doctor === null ? (
        <EmptyState tone="blue" title="Mjeku nuk u gjet" text="Ndoshta nuk pranon më termine këtu." actionLabel="Shfaq mjekët" onAction={() => router.replace('/patient/doctors')} />
      ) : moving && own.data === false ? (
        <EmptyState tone="blue" title="Ora ka ndryshuar tashmë" text="Terminin e gjen me orën e re te terminet e tua."
          actionLabel="Shiko terminin" onAction={() => router.dismissTo({ pathname: '/patient/visit/[id]', params: { id: moving.move } })} />
      ) : moving && own.data === undefined && !own.error ? <LoadingRows leading="avatar" /> : (
        <>
          <View style={styles.head}>
            <Avatar name={doctor.name} photo={doctor.photo} size={72} described />
            <View style={styles.words}>
              <Title style={type.blockTitle}>{doctor.name}</Title>
              <Meta>{doctor.specialty}</Meta>
              <Meta>{doctor.clinic}, {distanceLabel(distanceKm(coords, doctor))}</Meta>
            </View>
          </View>

          {!week ? (
            times.error ? <ErrorState title="Orët nuk u ngarkuan" text={times.failure?.message} onRetry={() => void times.retry()} /> : <LoadingRows count={2} />
          ) : (
            <>
              {first ? (
                <NowBlock tone="blue" kicker={moving ? `Tani e ke ${dayPhrase(Number(moving.from), today)} në ${hhmm(Number(moving.from))}` : 'Termini i parë i lirë'}
                  title={whenTitle(first, today)}
                  lines={[moving ? 'Ora e vjetër mbetet jotja derisa ta konfirmosh të renë.' : [priceLabel(doctor), `${doctor.workingHours.slotMinutes} minuta`].filter(Boolean).join(', ')]}
                  action={{ label: moving ? 'Zhvendose këtu' : 'Cakto këtë termin', onPress: () => book(first) }} />
              ) : null}
              <Waitlist doctorId={doctor.id} full={!first} onCall={() => call(doctor.phone)} />
              {first && chosen ? (
                <Section title={moving ? 'Ose zgjidh një orë tjetër' : 'Ose zgjidh ditën dhe orën'}>
                  <View style={styles.choice}>
                    <DayStrip selected={chosen.day} onSelect={setPicked}
                      days={week.map(({ day, slots }) => ({ ...dayItem(day, today), marked: slots.length > 0 }))} />
                    <Meta>{longDate(chosen.day, now)}</Meta>
                    {grid('Paradite', morning)}
                    {grid('Pasdite', afternoon)}
                    {chosen.slots.length ? null : <Meta>{works ? "S'ka orë të lirë këtë ditë." : 'Mjeku nuk punon këtë ditë.'} Pika tregon ditët me orë të lira.</Meta>}
                  </View>
                </Section>
              ) : null}
            </>
          )}

          <Section title={doctor.clinic}>
            <Group>
              <Row title={doctor.address} action={(
                <Button label="Rruga" variant="soft" tone="blue" size="small" icon={{ ios: 'arrow.triangle.turn.up.right.diamond', md: 'directions' }}
                  accessibilityLabel={`Rruga deri te ${doctor.clinic}`} onPress={() => directions(doctor.clinic, doctor.address)} />
              )} />
              <Row title={doctor.phone} action={(
                <Button label="Telefono" variant="soft" tone="blue" size="small" icon={{ ios: 'phone', md: 'call' }}
                  accessibilityLabel={`Telefono ${doctor.clinic}`} onPress={() => call(doctor.phone)} />
              )} />
              {doctor.price > 0 ? <ValueRow label="Vizita" value={`${doctor.price}\u00a0€, paguhet në ordinancë`} /> : null}
            </Group>
          </Section>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingBottom: space[12] },
  words: { flex: 1 },
  choice: { gap: space[16], paddingTop: space[8] },
  part: { gap: space[8] },
});
