import { Platform, StyleSheet, Text, View } from 'react-native';

import { space, type, useColors, type Palette } from '@/theme';

/** `now`: going on. `booked`: still to come. `done`: it was held. `missed`: nobody came. `blocked`: the doctor is off. */
export type DayBarState = 'done' | 'now' | 'booked' | 'free' | 'missed' | 'blocked';
export type DayBarSlot = {
  /** The start time is a good one. */
  key: string | number;
  state: DayBarState;
};

const NAMES: Record<DayBarState, [one: string, many: string]> = {
  done: ['e kryer', 'të kryera'],
  now: ['tani', 'tani'],
  booked: ['në vijim', 'në vijim'],
  free: ['e lirë', 'të lira'],
  missed: ['nuk erdhi', 'nuk erdhën'],
  blocked: ['e bllokuar', 'të bllokuara'],
};

const cell = (c: Palette, state: DayBarState) =>
  state === 'now' ? { backgroundColor: c.blue }
  : state === 'done' ? { backgroundColor: c.field, opacity: 0.55 }
  : state === 'booked' ? { backgroundColor: c.blueSoft, borderWidth: 1.5, borderColor: c.blueText }
  : state === 'free' ? { borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: c.field }
  : { backgroundColor: c.raised };

/**
 * The doctor's day as one strip, a cell per visit: grey is done, solid blue is now, outlined is to come, dashed is free.
 * It is a picture to read in a second, not a control: the visits themselves are the rows under it.
 */
export function DayBar({ slots, from, to, note }: {
  slots: DayBarSlot[];
  /** Under the left end: "09:00". */
  from: string;
  /** Under the right end: "13:30". */
  to: string;
  /** Between them, the one thing worth saying: "11:00 e lirë". */
  note?: string;
}) {
  const c = useColors();
  if (!slots.length) return null;
  // A long day of short visits still fits: the cells get thinner, never a second row.
  const tight = slots.length > 14;
  const spoken = (Object.keys(NAMES) as DayBarState[])
    .map((state) => [state, slots.filter((slot) => slot.state === state).length] as const)
    .filter(([, count]) => count)
    .map(([state, count]) => (state === 'now' ? 'një vizitë tani' : `${count} ${NAMES[state][count === 1 ? 0 : 1]}`))
    .join(', ');
  return (
    <View role="img" accessible={Platform.OS !== 'web'} aria-label={`Dita nga ${from} deri në ${to}: ${spoken}${note ? `. ${note}` : ''}`}
      accessibilityLabel={`Dita nga ${from} deri në ${to}: ${spoken}${note ? `. ${note}` : ''}`}>
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.cells, { gap: tight ? 2 : space[4] }]}>
          {slots.map(({ key, state }) => <View key={key} style={[styles.cell, { borderRadius: tight ? 4 : 8 }, cell(c, state)]} />)}
        </View>
        <View style={styles.labels}>
          {[from, note, to].map((label, i) => (label ? (
            <Text key={i} style={[type.meta, styles.label, { color: c.secondary }]} maxFontSizeMultiplier={1.4}>{label}</Text>
          ) : null))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cells: { flexDirection: 'row', height: 40 },
  cell: { flex: 1, borderCurve: 'continuous' },
  labels: { flexDirection: 'row', justifyContent: 'space-between', gap: space[8], marginTop: space[4] },
  label: { fontVariant: ['tabular-nums'], flexShrink: 1 },
});
