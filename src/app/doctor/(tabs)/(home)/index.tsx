import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { addDays, dayMonth, longDate } from '@/components/doctors/dates';
import { closedIn, dayCells, endOf, isClosedAllDay, isOpen, mergeSlots, shiftOf, stillFree, visitNow, type Gap } from '@/components/doctors/day';
import { closeTime, justChanged, markVisit, openTime, visitCount, withPending, type Mark } from '@/components/doctors/visits';
import { NotificationsButton } from '@/components/NotificationsButton';
import { AppointmentStatusText } from '@/components/status';
import { usePendingKeys } from '@/components/Toast';
import {
  Button, ButtonPair, CountRow, DayBar, dayItem, DayStrip, ErrorState, Group, LoadingRows, Meta, NowBlock, OfflineNote, Row, RowTime,
  Screen, Section, Title, TopBar,
} from '@/components/ui';
import { VerificationBanner } from '@/components/VerificationBanner';
import {
  countWaitlist, getDoctor, getWorkingHours, listDoctorAppointments, listEarlierVisits, listFreeSlots, listTimeOff, startOfDay,
  type Appointment,
} from '@/data/api';
import { freeCount, hhmm, timeLeft } from '@/lib/format';
import { useOnline, useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { space } from '@/theme';

const STRIP_DAYS = 14;
const MIN = 60_000;

const openVisit = (a: Appointment) =>
  router.push({ pathname: '/doctor/visit', params: { id: a.id, day: String(startOfDay(a.start)) } });
const reasonOf = (a: Appointment) => a.reason || 'Pa arsye të shënuar';

/** "Dita": the visit of this moment in the block, then what is still to come, then what is over. */
export default function DoctorDay() {
  const docId = useUser().linkedId ?? 'd1';
  const now = useNow(15_000);
  const online = useOnline();
  const today = startOfDay(now);
  const params = useLocalSearchParams<{ day?: string }>();
  const wanted = Number(params.day);
  const day = params.day && Number.isFinite(wanted) && startOfDay(wanted) === wanted ? wanted : today;
  const isToday = day === today;
  const [picking, setPicking] = useState(false);
  const pending = usePendingKeys();

  const loaded = useQuery(async () => {
    const next = addDays(day, 1);
    const [visits, slots, hours, off, doctor, waiting] = await Promise.all([
      listDoctorAppointments(docId, day, next), listFreeSlots(docId, day), getWorkingHours(docId), listTimeOff(docId, day, next),
      getDoctor(docId), countWaitlist(docId),
    ]);
    return { docId, day, visits, slots, hours, off, doctor, waiting };
  }, [docId, day]);
  const { refreshing, onRefresh } = useRefresh(loaded.refresh);

  const data = loaded.data?.docId === docId && loaded.data.day === day ? loaded.data : undefined;
  const visits = (data?.visits ?? []).map((a) => withPending(a, pending));
  const current = isToday ? visitNow(visits, now) : undefined;
  // A visit that is over and was never marked is finished in one tap. A late patient ("Nuk erdhi") is only coming in now.
  const mark = (a: Appointment, status: Mark) => markVisit(a, status, loaded.refresh, a.status === 'booked' && endOf(a) <= now);

  return (
    <Screen tone="blue" refreshing={refreshing} onRefresh={onRefresh}
      bar={(
        <DayPicker docId={docId} day={day} today={today} open={picking || !isToday} onToggle={() => setPicking((was) => !was)}
          onPick={(next) => {
            setPicking(next !== today);
            router.setParams({ day: String(next) });
          }} />
      )}
      block={current ? <CurrentVisit key={current.id} visit={current} now={now} onMark={(status) => mark(current, status)} /> : null}>
      {data && (loaded.error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      <VerificationBanner status={data?.doctor?.verification} license={data?.doctor?.license} refresh={loaded.refresh} who="doctor" />
      {!data ? (
        loaded.error ? <ErrorState title="Dita nuk u ngarkua" text={loaded.failure?.message} onRetry={() => void loaded.retry()} /> : <LoadingRows count={5} />
      ) : (
        <Day key={day} data={data} visits={visits} current={current} now={now} isToday={isToday} onMark={mark} />
      )}
    </Screen>
  );
}

/** The date at the top. A tap folds out the next two weeks. */
function DayPicker({ docId, day, today, open, onToggle, onPick }: {
  docId: string;
  day: number;
  today: number;
  open: boolean;
  onToggle: () => void;
  onPick: (day: number) => void;
}) {
  // A day from the week view may lie outside the two weeks.
  const first = day < today || day >= addDays(today, STRIP_DAYS) ? day : today;
  const { data } = useQuery(async () => {
    if (!open) return null;
    const visits = await listDoctorAppointments(docId, first, addDays(first, STRIP_DAYS));
    return new Set(visits.map((a) => startOfDay(a.start)));
  }, [docId, first, open]);
  const title = longDate(day);
  return (
    <>
      <TopBar title={title} accessibilityLabel={`${title}. Zgjidh ditën`} expanded={open} onPress={onToggle} right={<NotificationsButton />} />
      {open ? (
        <View style={styles.strip}>
          <DayStrip selected={day} onSelect={onPick} markedLabel="ka vizita"
            days={Array.from({ length: STRIP_DAYS }, (_, i) => addDays(first, i)).map((start) => ({
              ...dayItem(start, today), marked: data?.has(start),
            }))} />
        </View>
      ) : null}
    </>
  );
}

/** The patient of this moment. Before the visit and after "Erdhi" the second button opens the visit itself. */
function CurrentVisit({ visit, now, onMark }: { visit: Appointment & { saving: boolean }; now: number; onMark: (mark: Mark) => void }) {
  const { data } = useQuery(() => listEarlierVisits(visit.id), [visit.id, visit.start]);
  const last = data?.[0];
  const time = `${hhmm(visit.start)} deri ${hhmm(endOf(visit))}`;
  const here = visit.status === 'arrived';
  const kicker = here ? `Erdhi, ${time}`
    : visit.start > now ? `Pas ${timeLeft(visit.start - now)}, ${time}`
    : endOf(visit) > now ? `Tani, ${time}`
    : `${time}, ende pa shënuar`;
  const details = { label: 'Detajet', accessibilityLabel: `Detajet e vizitës, ${visit.patientName}`, onPress: () => openVisit(visit) };
  return (
    <NowBlock kicker={kicker} title={visit.patientName}
      lines={[reasonOf(visit), last && `Herën e fundit më ${dayMonth(last.start, now)}`]}
      action={here
        ? { label: 'Përfundo', accessibilityLabel: `Përfundo vizitën, ${visit.patientName}`, disabled: visit.saving, onPress: () => onMark('done') }
        : { label: 'Erdhi', accessibilityLabel: `${visit.patientName} erdhi`, onPress: () => onMark('arrived') }}
      secondary={here || visit.start > now ? details
        : { label: 'Nuk erdhi', accessibilityLabel: `${visit.patientName} nuk erdhi`, onPress: () => onMark('noshow') }} />
  );
}

type Loaded = {
  docId: string; day: number; slots: number[]; waiting: number;
  hours: Awaited<ReturnType<typeof getWorkingHours>>; off: Awaited<ReturnType<typeof listTimeOff>>;
};
type Visit = Appointment & { saving: boolean };

function Day({ data, visits, current, now, isToday, onMark }: {
  data: Loaded;
  visits: Visit[];
  current?: Visit;
  now: number;
  isToday: boolean;
  onMark: (a: Appointment, mark: Mark) => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const [showMissed, setShowMissed] = useState(false);
  const minutes = data.hours?.slotMinutes ?? 30;
  const shift = shiftOf(data.hours, data.day);
  const free = stillFree(data.slots, now);
  const closed = closedIn(data.off, data.hours, data.day);
  const allDay = isClosedAllDay(closed, shift);

  const rest = visits.filter((a) => isOpen(a) && a.id !== current?.id);
  const unmarked = rest.filter((a) => endOf(a) <= now);
  const ahead = rest.filter((a) => endOf(a) > now);
  const done = visits.filter((a) => a.status === 'done');
  const missed = visits.filter((a) => a.status === 'noshow');
  const timeline = [
    ...ahead.map((visit) => ({ start: visit.start, visit })),
    ...mergeSlots(free, minutes).map((gap) => ({ start: gap.start, gap })),
    ...(allDay ? [] : closed.filter((o) => o.to > now).map((off) => ({ start: off.from, off }))),
  ].sort((a, b) => a.start - b.start);

  const cells = dayCells({ visits, free, closed: allDay ? [] : closed, slotMinutes: minutes, current: current?.id });
  const list = (
    <Group>
      {timeline.map((entry) => 'visit' in entry ? (
        <VisitRow key={entry.visit.id} visit={entry.visit} now={now} onMark={onMark} />
      ) : 'gap' in entry ? (
        <FreeRows key={`free-${entry.start}`} doctorId={data.docId} gap={entry.gap} minutes={minutes} />
      ) : (
        <Row key={entry.off.id} align="top" quiet leading={<RowTime quiet>{hhmm(entry.off.from)}</RowTime>} title="E mbyllur"
          meta={[`deri ${hhmm(entry.off.to)}`, entry.off.note]}
          action={entry.off.longer ? undefined : (
            <HourButton label="Hape" tone="neutral" start={entry.off.from} end={entry.off.to} accessibilityLabel={`Hape kohën nga ${hhmm(entry.off.from)}`}
              onPress={() => void openTime(entry.off)} />
          )} />
      ))}
    </Group>
  );

  return (
    <>
      {current ? null : <DayTitle visits={visits} ahead={ahead} now={now} isToday={isToday} works={!!shift && !allDay} note={allDay ? closed[0]?.note : undefined} />}
      {cells.length > 1 ? (
        <View style={styles.bar}>
          <DayBar slots={cells} from={hhmm(cells[0].key)} to={hhmm(Math.max(...cells.map((cell) => cell.end)))}
            note={!free.length ? undefined : isToday ? `${hhmm(free[0])} e lirë` : freeCount(free.length)} />
        </View>
      ) : null}

      {unmarked.length ? (
        <Section title="Erdhën apo jo?">
          <Group>
            {unmarked.map((a) => (
              <Row key={a.id} align="top" leading={<RowTime>{hhmm(a.start)}</RowTime>} title={a.patientName} meta={reasonOf(a)}
                onPress={() => openVisit(a)}
                footer={a.status === 'arrived' ? (
                  <Button label="Përfundo vizitën" variant="soft" tone="blue" size="small" disabled={a.saving}
                    accessibilityLabel={`Përfundo vizitën, ${a.patientName}`} onPress={() => onMark(a, 'done')} />
                ) : (
                  <ButtonPair>
                    <Button label="Erdhi" variant="soft" tone="blue" size="small" accessibilityLabel={`${a.patientName} erdhi`} onPress={() => onMark(a, 'arrived')} />
                    <Button label="Nuk erdhi" variant="soft" tone="neutral" size="small" accessibilityLabel={`${a.patientName} nuk erdhi`} onPress={() => onMark(a, 'noshow')} />
                  </ButtonPair>
                )} />
            ))}
          </Group>
        </Section>
      ) : null}

      {timeline.length ? (
        isToday ? (
          <Section title="Në vijim" right={ahead.length ? <Meta>{current ? 'edhe ' : ''}{visitCount(ahead.length)}</Meta> : undefined}>{list}</Section>
        ) : list
      ) : null}

      {done.length || missed.length || data.waiting ? (
        <Group>
          {done.length ? (
            <CountRow label={isToday ? 'Të kryera sot' : 'Të kryera'} count={done.length} expanded={showDone} onPress={() => setShowDone((was) => !was)} />
          ) : null}
          {showDone ? done.map((a) => <PastRow key={a.id} visit={a} />) : null}
          {missed.length ? (
            <CountRow label="Nuk erdhën" count={missed.length} expanded={showMissed} onPress={() => setShowMissed((was) => !was)} />
          ) : null}
          {showMissed ? missed.map((a) => (
            <PastRow key={a.id} visit={a} action={isToday ? (
              <Button label="Erdhi me vonesë" variant="soft" tone="blue" size="small" disabled={a.saving}
                accessibilityLabel={`${a.patientName} erdhi me vonesë`} onPress={() => onMark(a, 'arrived')} />
            ) : undefined} />
          )) : null}
          {data.waiting ? (
            <Row title={data.waiting === 1 ? '1 pacient pret për një orë' : `${data.waiting} pacientë presin për një orë`}
              meta={data.waiting === 1 ? 'Njoftohet vetë kur ka orë të lira.' : 'Njoftohen vetë kur ka orë të lira.'} />
          ) : null}
        </Group>
      ) : null}
    </>
  );
}

/** Without a block the day still says in one line how it stands. */
function DayTitle({ visits, ahead, now, isToday, works, note }: {
  visits: Visit[]; ahead: Visit[]; now: number; isToday: boolean; works: boolean; note?: string;
}) {
  const next = isToday ? ahead[0] : undefined;
  const title = next ? `Vizita tjetër në ${hhmm(next.start)}`
    : !visits.length ? (works ? (isToday ? "Sot s'ke vizita" : 'Asnjë vizitë') : 'Ditë pushimi')
    : isToday ? "Sot s'ka më vizita" : visitCount(visits.length);
  const text = next ? `${next.patientName}, pas ${timeLeft(next.start - now)}`
    : !visits.length && !works ? note ?? 'Pacientët nuk mund të caktojnë termin.'
    : undefined;
  return (
    <View style={styles.title}>
      <Title>{title}</Title>
      {text ? <Meta>{text}</Meta> : null}
      {!works && !visits.length ? (
        <Button label="Shiko orarin" variant="soft" tone="blue" size="small" style={styles.toHours} onPress={() => router.navigate('/doctor/hours')} />
      ) : null}
    </View>
  );
}

function VisitRow({ visit, now, onMark }: { visit: Visit; now: number; onMark: (a: Appointment, mark: Mark) => void }) {
  return (
    <Row align="top" leading={<RowTime>{hhmm(visit.start)}</RowTime>} title={visit.patientName} meta={reasonOf(visit)}
      status={visit.status === 'arrived' ? <AppointmentStatusText status="arrived" /> : undefined} onPress={() => openVisit(visit)}
      // Its time has come while the one before is still inside.
      action={visit.status === 'booked' && visit.start <= now ? (
        <Button label="Erdhi" variant="soft" tone="blue" size="small" accessibilityLabel={`${visit.patientName} erdhi`} onPress={() => onMark(visit, 'arrived')} />
      ) : undefined} />
  );
}

/** "Blloko" or "Hape": the one stands where the other was, so it lets a second tap pass. */
function HourButton({ start, end, onPress, ...button }: {
  label: string; tone: 'blue' | 'neutral'; start: number; end: number; accessibilityLabel: string; onPress: () => void;
}) {
  const [shown] = useState(() => Date.now());
  return <Button {...button} variant="soft" size="small" onPress={() => { if (!justChanged(start, end, shown)) onPress(); }} />;
}

/** A free stretch. A long one folds out, to block only one of its hours. */
function FreeRows({ doctorId, gap, minutes }: { doctorId: string; gap: Gap; minutes: number }) {
  const [open, setOpen] = useState(false);
  const many = gap.slots.length > 1;
  const row = (start: number, end: number, whole: boolean) => (
    <Row key={start + (whole ? '-all' : '')} align="top" quiet leading={<RowTime quiet>{hhmm(start)}</RowTime>} title="E lirë"
      meta={whole ? `deri\u00a0${hhmm(end)}, ${gap.slots.length}\u00a0termine` : `${minutes} min`}
      expanded={whole ? open : undefined} onPress={whole ? () => setOpen(!open) : undefined}
      action={whole && open ? undefined : (
        <HourButton label="Blloko" tone="blue" start={start} end={end} accessibilityLabel={`Blloko ${hhmm(start)} deri ${hhmm(end)}`}
          onPress={() => void closeTime(doctorId, start, end)} />
      )} />
  );
  return (
    <>
      {row(gap.start, gap.end, many)}
      {many && open ? gap.slots.map((start) => row(start, start + minutes * MIN, false)) : null}
    </>
  );
}

function PastRow({ visit, action }: { visit: Visit; action?: ReactNode }) {
  return (
    <Row align="top" quiet leading={<RowTime quiet>{hhmm(visit.start)}</RowTime>} title={visit.patientName} meta={reasonOf(visit)}
      action={action} onPress={() => openVisit(visit)} />
  );
}

const styles = StyleSheet.create({
  strip: { paddingHorizontal: space[20], paddingBottom: space[12] },
  bar: { paddingTop: space[4] },
  title: { gap: space[4], paddingBottom: space[8] },
  toHours: { alignSelf: 'flex-start', marginTop: space[8] },
});
