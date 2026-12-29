import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { addDays, dateRange } from '@/components/doctors/dates';
import { closedIn, endOf, fitsHours, isClosedAllDay, shiftOf, stillFree } from '@/components/doctors/day';
import { visitCount, withPending } from '@/components/doctors/visits';
import { usePendingKeys } from '@/components/Toast';
import { TopTitle } from '@/components/nav';
import { ErrorState, Group, HeaderAction, LoadingRows, OfflineNote, Row, Screen, StatusText } from '@/components/ui';
import { getWorkingHours, listDoctorAppointments, listFreeSlots, listTimeOff, startOfDay } from '@/data/api';
import { dayLabel, hhmm, minutesLabel } from '@/lib/format';
import { useOnline, useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { makeStyles, space, sys, type } from '@/theme';

const WEEKDAYS = ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'];

type Span = { start: number; end: number };

/** "Java": seven days as seven strips on one clock, so a free afternoon is seen without reading. A tap opens the day. */
export default function DoctorWeek() {
  const st = useStyles();
  const docId = useUser().linkedId ?? 'd1';
  const now = useNow();
  const online = useOnline();
  const today = startOfDay(now);
  const [weeks, setWeeks] = useState(0);
  const first = addDays(today, weeks * 7);
  const pending = usePendingKeys();
  const loaded = useQuery(async () => {
    const end = addDays(first, 7);
    const starts = Array.from({ length: 7 }, (_, i) => addDays(first, i));
    const [visits, hours, off, slots] = await Promise.all([
      listDoctorAppointments(docId, first, end), getWorkingHours(docId), listTimeOff(docId, first, end),
      Promise.all(starts.map((day) => (day < today ? [] : listFreeSlots(docId, day)))),
    ]);
    return { docId, first, visits, hours, off, slots, starts };
  }, [docId, first, today]);
  const { refreshing, onRefresh } = useRefresh(loaded.refresh);
  const data = loaded.data?.docId === docId && loaded.data.first === first ? loaded.data : undefined;

  const days = data?.starts.map((day, i) => {
    const visits = data.visits.filter((a) => startOfDay(a.start) === day).map((a) => withPending(a, pending));
    const shift = shiftOf(data.hours, day);
    const closed = closedIn(data.off, data.hours, day);
    return {
      day, visits, shift, closed,
      allDay: isClosedAllDay(closed, shift),
      free: stillFree(data.slots[i], now).length,
      outside: data.hours ? visits.filter((a) => a.start > now && a.status === 'booked' && !fitsHours(data.hours!, a)).length : 0,
    };
  });
  // One clock for all seven days: from the earliest start to the latest end, on whole hours.
  const minuteOf = (day: number, t: number) => (t - day) / 60_000;
  const spans = days?.flatMap(({ day, visits, shift }) => [
    ...(shift ? [shift] : []), ...visits.map((a) => ({ start: a.start, end: endOf(a) })),
  ].map((span) => ({ from: minuteOf(day, span.start), to: minuteOf(day, span.end) }))) ?? [];
  const from = Math.floor(Math.min(...spans.map((span) => span.from)) / 60) * 60;
  const to = Math.ceil(Math.max(...spans.map((span) => span.to)) / 60) * 60;

  return (
    <Screen large tone="blue" refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Java" />
      <View style={st.range}>
        <Text style={st.rangeText} accessibilityLiveRegion="polite">
          {weeks === 0 ? `Sot deri ${dateRange(addDays(first, 6), addDays(first, 6))}` : dateRange(first, addDays(first, 6))}
        </Text>
        <View style={st.arrows}>
          <HeaderAction icon={{ ios: 'chevron.left', md: 'chevron_left' }} accessibilityLabel="Shtatë ditët e mëparshme" onPress={() => setWeeks(weeks - 1)} />
          <HeaderAction icon={{ ios: 'chevron.right', md: 'chevron_right' }} accessibilityLabel="Shtatë ditët e ardhshme" onPress={() => setWeeks(weeks + 1)} />
        </View>
      </View>
      {data && (loaded.error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      {!days ? (
        loaded.error ? <ErrorState title="Java nuk u ngarkua" text={loaded.failure?.message} onRetry={() => void loaded.retry()} /> : <LoadingRows count={7} />
      ) : (
        <Group>
          {spans.length ? (
            <View style={st.clock} aria-hidden>
              <Text style={st.legendText}>{minutesLabel(from)}</Text>
              <Text style={st.legendText}>{minutesLabel(to)}</Text>
            </View>
          ) : null}
          {days.map(({ day, visits, shift, closed, allDay, free, outside }) => {
            const off = allDay || !shift;
            const title = visits.length ? visitCount(visits.length) : off ? (allDay ? 'E mbyllur' : 'Pushim') : 'Asnjë vizitë';
            const meta = off ? (visits.length ? (allDay ? 'E mbyllur' : 'Pushim') : allDay ? closed[0]?.note : undefined)
              : day < today ? undefined : free ? `${free} të lira` : 'Plot';
            const shut = allDay ? '' : closed.map((o) => `E mbyllur ${hhmm(o.from)} deri ${hhmm(o.to)}`).join(', ');
            return (
              <Row key={day} chevron
                leading={(
                  <View style={st.date}>
                    <Text style={st.weekday} maxFontSizeMultiplier={1.3}>{day === today ? 'Sot' : WEEKDAYS[new Date(day).getDay()]}</Text>
                    <Text style={[st.number, day === today && st.today]} maxFontSizeMultiplier={1.3}>{new Date(day).getDate()}</Text>
                  </View>
                )}
                title={(
                  <View style={st.head}>
                    <Text style={[st.count, !visits.length && st.quiet]}>{title}</Text>
                    {meta ? <Text style={st.free}>{meta}</Text> : null}
                  </View>
                )}
                meta={off && !visits.length ? undefined : [
                  <Strip key="strip" at={(t) => (minuteOf(day, t) - from) / (to - from)} shift={allDay ? null : shift} closed={closed}
                    visits={visits.map((a) => ({ start: a.start, end: endOf(a), over: a.status === 'done' || a.status === 'noshow' }))} />,
                  shut,
                ]}
                status={outside ? <StatusText tone="low" label={outside === 1 ? '1 jashtë orarit' : `${outside} jashtë orarit`} /> : undefined}
                accessibilityLabel={[dayLabel(day), title, meta, shut, outside ? `${outside} jashtë orarit` : ''].filter(Boolean).join(', ')}
                onPress={() => router.navigate({ pathname: '/doctor', params: { day: String(day) } })} />
            );
          })}
        </Group>
      )}
      {days && spans.length ? (
        <View style={st.legend} aria-hidden>
          <View style={[st.key, st.visit]} /><Text style={st.legendWord}>vizitë</Text>
          <View style={[st.key, st.open]} /><Text style={st.legendWord}>e lirë</Text>
          <View style={[st.key, st.over]} /><Text style={st.legendWord}>e kryer</Text>
        </View>
      ) : null}
    </Screen>
  );
}

/** One day on the clock of the week: the working hours pale, the visits solid, the closed hours cut out. */
function Strip({ at, shift, closed, visits }: {
  at: (t: number) => number;
  shift: Span | null;
  closed: { from: number; to: number }[];
  visits: (Span & { over: boolean })[];
}) {
  const st = useStyles();
  const place = (start: number, end: number) => ({ left: `${at(start) * 100}%` as const, width: `${(at(end) - at(start)) * 100}%` as const });
  return (
    <View style={st.strip} aria-hidden importantForAccessibility="no-hide-descendants">
      {shift ? <View style={[st.part, st.open, place(shift.start, shift.end)]} /> : null}
      {closed.map((o) => <View key={o.from} style={[st.part, st.shut, place(o.from, o.to)]} />)}
      {visits.map((a) => (
        <View key={a.start} style={[st.part, place(a.start, a.end)]}>
          <View style={[st.cell, a.over ? st.over : st.visit]} />
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  range: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12] },
  rangeText: { ...type.body, color: c.secondary, flexShrink: 1 },
  arrows: { flexDirection: 'row', marginRight: -space[12] },
  date: { width: 38, alignItems: 'center' },
  weekday: { ...type.footnote, color: c.secondary },
  number: { ...sys.bold, fontSize: 19, lineHeight: 24, fontVariant: ['tabular-nums'], color: c.ink },
  today: { color: c.blueText },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[12] },
  count: { ...type.rowTitle, color: c.ink },
  quiet: { color: c.secondary },
  free: { ...type.meta, color: c.secondary },
  // Over the strips: past the date at the left, before the arrow at the right.
  clock: { flexDirection: 'row', justifyContent: 'space-between', marginLeft: 38 + 14, marginRight: 20 + 14 },
  strip: { height: 14, marginVertical: 5 },
  part: { position: 'absolute', top: 0, bottom: 0, borderRadius: 3 },
  // The gap between two visits in a row.
  cell: { flex: 1, marginRight: 1.5, borderRadius: 3 },
  open: { backgroundColor: c.blueSoft },
  shut: { backgroundColor: c.page },
  visit: { backgroundColor: c.blue },
  over: { backgroundColor: c.field, opacity: 0.55 },
  legend: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, paddingTop: space[8] },
  key: { width: 14, height: 14, borderRadius: 3 },
  legendText: { ...type.footnote, color: c.muted, fontVariant: ['tabular-nums'] },
  legendWord: { ...type.footnote, color: c.muted, marginRight: space[12] },
}));
