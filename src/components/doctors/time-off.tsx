// "Kohë e mbyllur": the days, hours and daily breaks in which a doctor takes no appointments, listed under the weekly
// hours. They are added in src/app/doctor/time-off.tsx.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { showToast, usePendingKeys } from '@/components/Toast';
import { Button, ErrorState, Group, Icon, LoadingRows, Row, Section } from '@/components/ui';
import { Pressable } from '@/components/ui/press';
import { listTimeOff, removeTimeOff } from '@/data/api';
import { attempt } from '@/lib/errors';
import { minutesLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, radius, space, sys, touch, type, useColors } from '@/theme';
import { addDays, dateRange, longDate, MONTHS } from './dates';
import { closedRows, type ClosedRow } from './day';

/** How far ahead time can be closed, and how far the list looks. */
export const HORIZON_DAYS = 365;

/** What a closed time is, in two lines: the hours and their days, or the days alone. */
export function closedLabel({ first, last, hours }: Pick<ClosedRow, 'first' | 'last' | 'hours'>): [title: string, meta: string] {
  const days = first === last ? longDate(first) : dateRange(first, last);
  return hours ? [`${minutesLabel(hours.from)} deri ${minutesLabel(hours.to)}`, days] : [days, first === last ? 'Tërë ditën' : 'Ditë të tëra'];
}

export function TimeOffList({ doctorId, today }: { doctorId: string; today: number }) {
  const pending = usePendingKeys();
  const { data, error, retry, refresh } = useQuery(
    async () => ({ doctorId, rows: closedRows(await listTimeOff(doctorId, today, addDays(today, HORIZON_DAYS + 1))) }),
    [doctorId, today],
  );
  const key = (row: ClosedRow) => `doctor:time-off:${row.ids[0]}`;
  const rows = data?.doctorId === doctorId ? data.rows.filter((row) => !pending.has(key(row))) : undefined;

  const open = (row: ClosedRow) => {
    haptic.tick();
    showToast({
      message: 'Koha u hap përsëri',
      pendingKeys: [key(row)],
      commit: async () => {
        for (const id of row.ids) {
          const result = await attempt(() => removeTimeOff(id));
          if (result.ok) continue;
          await refresh();
          return `Koha mbeti e mbyllur. ${result.message}`;
        }
        await refresh();
      },
    });
  };

  return (
    <Section title="Kohë e mbyllur" footnote="Në këto orë pacientët nuk caktojnë termin.">
      {!rows ? (error ? <ErrorState onRetry={() => void retry()} /> : <LoadingRows count={1} />) : null}
      <Group>
        {rows?.map((row) => {
          const [title, meta] = closedLabel(row);
          return (
            <Row key={row.ids[0]} title={title} meta={[meta, row.note]}
              action={<Button label="Hape" variant="soft" tone="neutral" size="small" accessibilityLabel={`Hape: ${title}, ${meta}`} onPress={() => open(row)} />} />
          );
        })}
        <Row title="Shto pushim ditor" meta="P.sh. dreka, çdo ditë në të njëjtën orë" chevron
          onPress={() => router.push({ pathname: '/doctor/time-off', params: { kind: 'break' } })} />
        <Row title="Mbyll ditë ose orë" meta="Pushim vjetor, trajnim, urgjencë" chevron onPress={() => router.push('/doctor/time-off')} />
      </Group>
    </Section>
  );
}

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
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-disabled={disabled} disabled={disabled} onPress={() => setOffset(offset + step)}
      style={({ pressed }) => [st.arrow, pressed && st.pressed]}>
      <Icon ios={step < 0 ? 'chevron.left' : 'chevron.right'} md={step < 0 ? 'chevron_left' : 'chevron_right'} size={24} color={disabled ? c.hairline : c.ink} />
    </Pressable>
  );
  const name = MONTHS[month.getMonth()];

  return (
    <View>
      <View style={st.monthRow}>
        <Text style={st.month} accessibilityLiveRegion="polite" accessibilityRole="header">
          {name[0].toUpperCase() + name.slice(1)} {month.getFullYear()}
        </Text>
        <View style={st.arrows}>
          {arrow('Muaji i kaluar', -1, offset === 0)}
          {arrow('Muaji tjetër', 1, new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime() > max)}
        </View>
      </View>
      <View style={st.week} aria-hidden>
        {WEEK.map((weekday) => <Text key={weekday} style={st.weekName} maxFontSizeMultiplier={1.2}>{weekday}</Text>)}
      </View>
      {weeks.map((week, i) => (
        <View key={i} style={st.week}>
          {week.map((day, j) => {
            if (day === null) return <View key={j} style={st.cell} />;
            const disabled = day < today || day > max;
            const edge = day === start || day === last;
            const inside = start !== null && last !== null && day > start && day < last;
            return (
              <Pressable key={j} accessibilityRole="button" accessibilityLabel={longDate(day)}
                aria-pressed={edge || inside} aria-disabled={disabled} disabled={disabled} onPress={() => pick(day)}
                style={({ pressed }) => [st.cell, inside && st.inside, pressed && st.pressed, edge && st.edge]}>
                <Text maxFontSizeMultiplier={1.2}
                  style={[st.number, day === today && { color: c.blueText }, disabled && { color: c.field }, edge && { color: c.onBlue }]}>
                  {new Date(day).getDate()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    month: { ...type.section, color: c.ink, flexShrink: 1 },
    arrows: { flexDirection: 'row', marginRight: -space[12] },
    arrow: { width: touch.row, height: touch.row, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.6 },
    week: { flexDirection: 'row', marginBottom: 2 },
    weekName: { ...type.footnote, flex: 1, textAlign: 'center', color: c.secondary },
    cell: { flex: 1, height: touch.hit, alignItems: 'center', justifyContent: 'center' },
    inside: { backgroundColor: c.blueSoft },
    edge: { backgroundColor: c.blue, borderRadius: radius.rowButton, borderCurve: 'continuous' },
    number: { ...type.body, ...sys.medium, color: c.ink },
  }),
);
