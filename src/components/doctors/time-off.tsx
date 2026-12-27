// "Kohë e mbyllur": the days or hours in which a doctor takes no appointments, listed under the weekly hours.
// They are added in src/app/doctor/time-off.tsx.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { showToast, usePendingKeys } from '@/components/Toast';
import { Button, Card, Divider, ErrorState, Icon, Muted, SectionTitle, Skeleton } from '@/components/ui';
import { listTimeOff, removeTimeOff, startOfDay, type TimeOff } from '@/data/api';
import { dayLabel, hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

/** Midnight `n` days after `day`. Counted on the calendar, so a daylight saving change does not move it. */
export function addDays(day: number, n: number) {
  const d = new Date(day);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

/** How far ahead time can be closed, and how far the list looks. */
export const HORIZON_DAYS = 365;

const wholeDays = (start: number, end: number) => startOfDay(start) === start && startOfDay(end) === end;

/** ["E hënë, 28 dhj", "10:00–12:00"], or the first and last day with "Tërë ditën" / "Ditë të tëra". */
export function timeOffLabel({ start, end }: Pick<TimeOff, 'start' | 'end'>): [day: string, time: string] {
  const last = startOfDay(end - 1);
  const first = startOfDay(start);
  const days = first === last ? dayLabel(start) : `${dayLabel(start)} – ${dayLabel(last)}`;
  if (wholeDays(start, end)) return [days, first === last ? 'Tërë ditën' : 'Ditë të tëra'];
  return [days, `${hhmm(start)}–${startOfDay(end) === end ? '24:00' : hhmm(end)}`];
}

export function TimeOffList({ doctorId, today }: { doctorId: string; today: number }) {
  const c = useColors();
  const st = useStyles();
  const pendingKeys = usePendingKeys();
  const { data, error, refresh } = useQuery(
    async () => ({ doctorId, list: await listTimeOff(doctorId, today, addDays(today, HORIZON_DAYS + 1)) }),
    [doctorId, today],
  );
  const key = (o: TimeOff) => 'doctor:time-off:' + o.id;
  const list = data?.doctorId === doctorId ? data.list.filter((o) => !pendingKeys.has(key(o))) : undefined;

  const remove = (o: TimeOff) => {
    haptic.tick();
    showToast({
      message: 'Koha u hap përsëri',
      pendingKeys: [key(o)],
      commit: async () => {
        try {
          if ((await removeTimeOff(o.id)) === 'ok') return;
        } catch {
          // The row comes back below.
        }
        return 'Koha mbeti e mbyllur. Kontrollo lidhjen dhe provo përsëri.';
      },
    });
  };

  return (
    <>
      <SectionTitle>Kohë e mbyllur</SectionTitle>
      <Muted>Për pushime ose punë tjetër. Në këto orë pacientët nuk caktojnë termin.</Muted>
      {!list ? (
        error ? <ErrorState actionVariant="blue" onRetry={() => void refresh()} /> : <Skeleton lines={1} />
      ) : list.length ? (
        <Card style={st.card}>
          {list.map((o, i) => {
            const [day, time] = timeOffLabel(o);
            return (
              <View key={o.id}>
                {i ? <Divider /> : null}
                <View style={st.row}>
                  <View style={st.text}>
                    <Text style={st.day}>{day}</Text>
                    <Muted>{o.note ? `${time} · ${o.note}` : time}</Muted>
                  </View>
                  <Button label="Hape" variant="ghost" small onPress={() => remove(o)} />
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}
      <Button label="Mbyll ditë ose orë" variant="ghost"
        icon={<Icon ios="calendar.badge.minus" md="event_busy" color={c.ink} />}
        onPress={() => router.push('/doctor/time-off')} />
    </>
  );
}

const MONTH_NAMES = ['Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor', 'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor'];
const WEEK = ['Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht', 'Die'];

/** One month at a time. The first tap picks a day, a later day makes it a range, and the next tap starts again. */
export function DayRangePicker({ today, start, last, onChange }: {
  today: number;
  start: number | null;
  last: number | null;
  onChange: (start: number, last: number) => void;
}) {
  const c = useColors();
  const st = useStyles();
  const [offset, setOffset] = useState(0);
  const now = new Date(today);
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const max = addDays(today, HORIZON_DAYS);
  const blanks = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1).getTime()),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const pick = (day: number) => {
    haptic.tick();
    if (start !== null && start === last && day > start) onChange(start, day);
    else onChange(day, day);
  };
  const arrow = (label: string, step: number, disabled: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={() => setOffset(offset + step)}
      style={({ pressed }) => [st.arrow, pressed && { backgroundColor: c.blueSoft }, disabled && { opacity: 0.3 }]}>
      <Icon ios={step < 0 ? 'chevron.left' : 'chevron.right'} md={step < 0 ? 'chevron_left' : 'chevron_right'} size={24} />
    </Pressable>
  );

  return (
    <Card style={st.calendar}>
      <View style={st.monthRow}>
        {arrow('Muaji i kaluar', -1, offset === 0)}
        <Text style={st.month} accessibilityLiveRegion="polite">{MONTH_NAMES[month.getMonth()]} {month.getFullYear()}</Text>
        {arrow('Muaji tjetër', 1, new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime() > max)}
      </View>
      <View style={st.week} aria-hidden>
        {WEEK.map((name) => <Text key={name} style={st.weekName} maxFontSizeMultiplier={1.2}>{name}</Text>)}
      </View>
      {weeks.map((week, i) => (
        <View key={i} style={st.week}>
          {week.map((day, j) => {
            if (day === null) return <View key={j} style={st.cell} />;
            const disabled = day < today || day > max;
            const edge = day === start || day === last;
            const inside = start !== null && last !== null && day > start && day < last;
            return (
              <Pressable key={j} accessibilityRole="button" accessibilityLabel={dayLabel(day)}
                accessibilityState={{ selected: edge || inside, disabled }} disabled={disabled} onPress={() => pick(day)}
                style={({ pressed }) => [st.cell, (inside || pressed) && { backgroundColor: c.blueSoft }, edge && { backgroundColor: c.blue }]}>
                <Text maxFontSizeMultiplier={1.2}
                  style={[st.number, day === today && { color: c.blueText }, disabled && st.off, edge && { color: c.onBlue }]}>
                  {new Date(day).getDate()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { paddingHorizontal: 16, paddingVertical: 4 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: touch.primary },
    text: { flex: 1, gap: 2 },
    day: { ...type.body, ...sys.bold, color: c.ink },
    calendar: { padding: 8, gap: 4 },
    monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    month: { ...type.body, ...sys.bold, color: c.ink },
    arrow: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
    week: { flexDirection: 'row' },
    weekName: { ...type.pill, flex: 1, textAlign: 'center', color: c.muted },
    cell: { flex: 1, height: touch.min, alignItems: 'center', justifyContent: 'center', borderRadius: radius.button, borderCurve: 'continuous' },
    number: { ...type.body, ...sys.bold, color: c.ink, fontVariant: ['tabular-nums'] },
    off: { color: c.muted, opacity: 0.45 },
  }),
);
