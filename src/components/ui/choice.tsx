// Everything a person picks from: filters, segments, a quantity, a day, a time.
import { SegmentedControl as NativeSegmented } from '@expo/ui/community/segmented-control';
import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { TickNumber } from '@/components/motion';
import { dayLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { makeStyles, palettes, radius, space, sys, touch, type, useColors, useIsDark } from '@/theme';
import { Button } from './button';
import { Icon } from './icon';
import { AnimatedPressable, Pressable, usePressScale } from './press';

// ---------- filters ----------

/**
 * On iOS the platform's own segmented control. On Android and on the web a built-in one in the app's colours, which can wrap
 * at larger text sizes: Android's own takes its colours from the phone's wallpaper. For 2 to 4 short options.
 */
export function Segmented({
  values,
  index,
  onChange,
  forceDark,
  accessibilityLabel,
}: {
  values: string[];
  index: number;
  onChange: (i: number) => void;
  /** For use on dark surfaces (news feed) regardless of the system theme. */
  forceDark?: boolean;
  /** What is being chosen: "Për kë?". */
  accessibilityLabel: string;
}) {
  const st = useStyles();
  const theme = useColors();
  const c = forceDark ? palettes.dark : theme;
  const dark = useIsDark() || !!forceDark;
  if (Platform.OS === 'ios') {
    return (
      <NativeSegmented
        values={values}
        selectedIndex={index}
        appearance={dark ? 'dark' : 'light'}
        accessibilityLabel={accessibilityLabel}
        onChange={(e) => {
          haptic.tick();
          onChange(e.nativeEvent.selectedSegmentIndex);
        }}
        style={{ height: 36 }}
      />
    );
  }
  return (
    <View role="radiogroup" aria-label={accessibilityLabel} style={[st.segmented, { backgroundColor: c.raised }]}>
      {values.map((label, i) => (
        <Pressable
          key={i}
          accessibilityRole="radio"
          aria-checked={i === index}
          onPress={() => {
            if (i === index) return;
            haptic.tick();
            onChange(i);
          }}
          style={[st.segment, i === index && { backgroundColor: dark ? c.field : c.surface }]}>
          <Text style={[st.segmentText, { color: i === index ? (dark ? palettes.light.surface : c.ink) : c.secondary }]} maxFontSizeMultiplier={1.4}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export type FilterTab<K extends string> = {
  key: K;
  /** One or two words: "Të reja", "Gati". */
  label: string;
  /** Beside the word, when it helps to choose. */
  count?: number;
};

/**
 * The parts of one list as words with counts, the chosen one underlined: "Të reja 1  Gati 4  Të marra". It goes right
 * under the title of the screen, and scrolls sideways when it must. For filtering by kind (specialities) use `FilterBar`.
 */
export function FilterTabs<K extends string>({ tabs, selected, onSelect, tone = 'green', accessibilityLabel }: {
  tabs: FilterTab<K>[];
  selected: K;
  onSelect: (key: K) => void;
  tone?: 'green' | 'blue';
  /** What is being filtered: "Rezervimet". */
  accessibilityLabel: string;
}) {
  const c = useColors();
  const st = useStyles();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      role="tablist" aria-label={accessibilityLabel} style={st.tabs} contentContainerStyle={st.tabsContent}>
      {tabs.map(({ key, label, count }) => {
        const on = key === selected;
        return (
          <Pressable key={key} accessibilityRole="tab" aria-selected={on}
            accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
            onPress={() => {
              if (on) return;
              haptic.tick();
              onSelect(key);
            }}
            style={({ pressed }) => [st.tab, pressed && st.pressed]}>
            <Text style={[type.buttonSmall, { color: on ? c.ink : c.secondary }]} maxFontSizeMultiplier={1.4}>
              {count === undefined ? label : `${label} ${count}`}
            </Text>
            {on ? <View style={[st.tabLine, { backgroundColor: tone === 'blue' ? c.blue : c.green }]} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** One filter in a `FilterBar`: grey, and ink when it is on. For more than four options, or names that don't fit a segment. */
export function FilterButton({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const c = useColors();
  const st = useStyles();
  const { pressStyle, ...pressEvents } = usePressScale();
  return (
    <AnimatedPressable
      {...pressEvents}
      onPress={() => {
        haptic.tick();
        onPress();
      }}
      accessibilityRole="radio"
      aria-checked={!!active}
      style={[st.filterHit, pressStyle]}>
      <View style={[st.filter, { backgroundColor: active ? c.ink : c.raised }]}>
        <Text style={[st.filterText, { color: active ? c.page : c.ink }]} maxFontSizeMultiplier={1.4}>{label}</Text>
      </View>
    </AnimatedPressable>
  );
}

/** A row of `FilterButton`s that scrolls sideways to the edges of the screen. */
export function FilterBar({ children, accessibilityLabel }: { children: ReactNode; accessibilityLabel: string }) {
  const st = useStyles();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      role="radiogroup" aria-label={accessibilityLabel} style={st.filterBar} contentContainerStyle={st.filterBarContent}>
      {children}
    </ScrollView>
  );
}

// ---------- quantity ----------

/** One control: − 40 +. Give `onPressValue` to open a keypad from the number. */
export function Stepper({ value, onChange, min = 0, max = Infinity, of = 'sasinë', onPressValue, disabled }: {
  value: number;
  /** `delta` is −1 or +1, for a stock change that must not overwrite somebody else's. */
  onChange: (next: number, delta: number) => void;
  min?: number;
  max?: number;
  /** What is counted, for screen readers, as it follows "Shto": "sasinë për Paracetamol". */
  of?: string;
  onPressValue?: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  const st = useStyles();
  const number = <TickNumber value={value} style={[st.stepperValue, { color: disabled ? c.onDisabled : c.ink }]} />;
  const step = (delta: 1 | -1) => {
    haptic.tick();
    onChange(value + delta, delta);
  };
  return (
    <View style={st.stepper}>
      <StepButton label={`Pakëso ${of}`} minus disabled={disabled || value <= min} onPress={() => step(-1)} />
      {onPressValue ? (
        <Pressable onPress={onPressValue} disabled={disabled} accessibilityRole="button" aria-disabled={!!disabled}
          accessibilityLabel={`Vendos ${of}, tani ${value}`} style={({ pressed }) => [st.stepperCell, pressed && st.pressed]}>
          {number}
        </Pressable>
      ) : (
        <View style={st.stepperCell} accessible={Platform.OS !== 'web'} accessibilityLabel={Platform.OS === 'web' ? undefined : `${value}`}
          accessibilityLiveRegion="polite">
          {number}
        </View>
      )}
      <StepButton label={`Shto ${of}`} disabled={disabled || value >= max} onPress={() => step(1)} />
    </View>
  );
}

function StepButton({ label, minus, disabled, onPress }: { label: string; minus?: boolean; disabled?: boolean; onPress: () => void }) {
  const c = useColors();
  const st = useStyles();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} aria-disabled={!!disabled}
      style={({ pressed }) => [st.step, pressed && st.pressed]}>
      <Icon ios={minus ? 'minus' : 'plus'} md={minus ? 'remove' : 'add'} size={20} color={disabled ? c.onDisabled : c.ink} />
    </Pressable>
  );
}

// ---------- day and time ----------

export type DayItem<K extends string | number = number> = {
  key: K;
  /** "Hën" */
  weekday: string;
  /** 7 */
  day: number;
  /** Read aloud: "E hënë, 7 dhj". */
  label: string;
  /** A dot under the number: it has free times, or visits. Say which in `markedLabel`. */
  marked?: boolean;
  today?: boolean;
  disabled?: boolean;
};

const WEEKDAYS = ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'];

/** A `DayItem` for the start of a day (ms). Spread it to add `marked` or `disabled`. */
export function dayItem(start: number, today?: number): DayItem {
  const date = new Date(start);
  return { key: start, weekday: WEEKDAYS[date.getDay()], day: date.getDate(), label: dayLabel(start), today: start === today };
}

/** Letters and numbers, the chosen day filled. Up to 7 days fit; more scroll sideways. */
export function DayStrip<K extends string | number>({ days, selected, onSelect, tone = 'blue', markedLabel = 'ka termine të lira' }: {
  days: DayItem<K>[];
  selected?: K;
  onSelect: (key: K) => void;
  tone?: 'blue' | 'green';
  /** What the dot means, for screen readers. */
  markedLabel?: string;
}) {
  const c = useColors();
  const st = useStyles();
  const fill = tone === 'blue' ? c.blue : c.green;
  const onFill = tone === 'blue' ? c.onBlue : c.onGreen;
  const accent = tone === 'blue' ? c.blueText : c.greenText;
  const scrolls = days.length > 7;
  const cells = days.map(({ key, weekday, day, label, marked, today, disabled }) => {
    const on = key === selected;
    return (
      <Pressable key={key} disabled={disabled} accessibilityRole="radio" aria-checked={on} aria-disabled={!!disabled}
        accessibilityLabel={[today ? `Sot, ${label}` : label, marked ? markedLabel : ''].filter(Boolean).join(', ')}
        onPress={() => {
          if (on) return;
          haptic.tick();
          onSelect(key);
        }}
        style={({ pressed }) => [st.day, scrolls ? st.dayFixed : st.dayFluid, pressed && st.pressed]}>
        <Text style={st.weekday} maxFontSizeMultiplier={1.3}>{weekday}</Text>
        <View style={[st.dayCircle, on && { backgroundColor: fill }]}>
          <Text style={[st.dayNumber, { color: on ? onFill : disabled ? c.muted : today ? accent : c.ink }]} maxFontSizeMultiplier={1.3}>{day}</Text>
        </View>
        <View style={[st.dot, marked && { backgroundColor: on ? fill : c.muted }]} />
      </Pressable>
    );
  });
  if (!scrolls) return <View role="radiogroup" aria-label="Dita" style={st.week}>{cells}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} role="radiogroup" aria-label="Dita" style={st.filterBar}
      contentContainerStyle={st.weekScroll}>
      {cells}
    </ScrollView>
  );
}

type Slot<K extends string | number> = { key: K; label: string; disabled?: boolean };

/** Free times as filled blocks, four in a row (three at a large text size). The chosen one is solid. */
export function SlotGrid<K extends string | number>({ slots, selected, onSelect, tone = 'blue', accessibilityLabel = 'Ora' }: {
  slots: Slot<K>[];
  selected?: K;
  onSelect: (key: K) => void;
  tone?: 'blue' | 'green';
  accessibilityLabel?: string;
}) {
  const st = useStyles();
  const { fontScale } = useWindowDimensions();
  return (
    <View role="radiogroup" aria-label={accessibilityLabel} style={st.slots}>
      {slots.map(({ key, ...slot }) => (
        <View key={key} style={[st.slotCell, { width: fontScale > 1.2 ? '33.33%' : '25%' }]}>
          <SlotButton {...slot} role="radio" on={key === selected} tone={tone} onPress={() => onSelect(key)} />
        </View>
      ))}
    </View>
  );
}

const SLOT_SCALE = 1.4;

/** The next free times of one doctor, for the `footer` of a row: "Sot  [11:00] [12:00] [13:00]  +5". */
export function SlotRow<K extends string | number>({ label, slots, onSelect, more, onMore, tone = 'blue', of }: {
  /** The day: "Sot", "Nesër". */
  label: string;
  /** At most 3. */
  slots: Slot<K>[];
  onSelect: (key: K) => void;
  /** How many more there are that day, besides `slots`. Hours that don't fit are added to it. */
  more?: number;
  onMore?: () => void;
  tone?: 'blue' | 'green';
  /** Whose times, for screen readers: "Dr. Arta Krasniqi". */
  of?: string;
}) {
  const st = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const who = of ? `, ${of}` : '';
  // The day, the hours and the "+5" stay on one line: on a narrow phone or with large text fewer hours are shown.
  const scale = Math.min(fontScale, SLOT_SCALE);
  const beside = Math.max(40, label.length * 8 * scale) + space[8] + (onMore ? touch.row : 0);
  const fit = Math.floor((width - 2 * space[20] - beside) / (Math.max(60, 16 + 44 * scale) + space[8]));
  const shown = onMore ? slots.slice(0, Math.max(1, fit)) : slots;
  const left = (more ?? 0) + slots.length - shown.length;
  return (
    <View style={st.slotRow}>
      <Text style={st.slotDay} maxFontSizeMultiplier={SLOT_SCALE}>{label}</Text>
      {shown.map(({ key, ...slot }) => (
        <SlotButton key={key} {...slot} compact tone={tone} accessibilityLabel={`${label} në ${slot.label}${who}`} onPress={() => onSelect(key)} />
      ))}
      {left && onMore ? (
        <Button label={`+${left}`} variant="text" tone={tone} size="small" onPress={onMore} accessibilityLabel={`Edhe ${left} ${left === 1 ? 'orë e lirë' : 'orë të lira'}${who}`} />
      ) : null}
    </View>
  );
}

function SlotButton({ label, on, disabled, compact, tone, role = 'button', accessibilityLabel, onPress }: {
  label: string;
  on?: boolean;
  disabled?: boolean;
  compact?: boolean;
  tone: 'blue' | 'green';
  role?: 'radio' | 'button';
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const { pressStyle, ...pressEvents } = usePressScale();
  const solid = tone === 'blue' ? { bg: c.blue, fg: c.onBlue } : { bg: c.green, fg: c.onGreen };
  const soft = tone === 'blue' ? { bg: c.blueSoft, fg: c.blueText } : { bg: c.greenSoft, fg: c.greenText };
  const look = disabled ? { bg: c.disabled, fg: c.onDisabled } : on ? solid : soft;
  return (
    <AnimatedPressable {...pressEvents} disabled={disabled} accessibilityRole={role} aria-checked={role === 'radio' ? !!on : undefined}
      aria-disabled={!!disabled} accessibilityLabel={accessibilityLabel}
      onPress={() => {
        haptic.tick();
        onPress();
      }}
      style={[st.slot, compact && st.slotCompact, { backgroundColor: look.bg }, pressStyle]}>
      <Text style={[st.slotText, { color: look.fg }]} maxFontSizeMultiplier={SLOT_SCALE}>{label}</Text>
    </AnimatedPressable>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    pressed: { opacity: 0.6 },

    segmented: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: radius.control, borderCurve: 'continuous', padding: 2, gap: 2 },
    segment: {
      flexGrow: 1,
      flexBasis: touch.hit,
      minWidth: touch.hit,
      minHeight: touch.hit,
      paddingHorizontal: space[4],
      justifyContent: 'center',
      borderRadius: radius.control - 2,
      borderCurve: 'continuous',
    },
    segmentText: { ...type.meta, ...sys.bold, flexShrink: 1, textAlign: 'center' },

    filterBar: { flexGrow: 0, marginHorizontal: -space[20] },
    filterBarContent: { paddingHorizontal: space[20], gap: space[8] },
    filterHit: { minHeight: touch.hit, minWidth: touch.hit, justifyContent: 'center' },
    filter: { minHeight: 36, paddingHorizontal: 14, paddingVertical: space[4], justifyContent: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
    filterText: { ...type.meta, ...sys.bold, textAlign: 'center' },

    tabs: { flexGrow: 0, marginHorizontal: -space[20], borderBottomWidth: 1, borderColor: c.hairline },
    tabsContent: { paddingHorizontal: space[20], gap: 22 },
    tab: { minHeight: touch.row, justifyContent: 'center' },
    tabLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },

    stepper: {
      flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: touch.hit,
      backgroundColor: c.raised, borderRadius: radius.control, borderCurve: 'continuous',
    },
    step: { minWidth: touch.hit, minHeight: touch.hit, alignItems: 'center', justifyContent: 'center' },
    stepperCell: { minWidth: touch.hit, minHeight: touch.hit, alignItems: 'center', justifyContent: 'center' },
    stepperValue: { ...type.number, textAlign: 'center' },

    week: { flexDirection: 'row' },
    weekScroll: { paddingHorizontal: space[12] },
    day: { alignItems: 'center', gap: space[4], minHeight: touch.hit, paddingVertical: space[4] },
    dayFluid: { flex: 1 },
    dayFixed: { width: 50 },
    weekday: { ...type.footnote, color: c.secondary },
    dayCircle: { minWidth: 40, minHeight: 40, borderRadius: radius.rowButton, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
    dayNumber: { ...sys.bold, fontSize: 19, lineHeight: 24 },
    dot: { width: 5, height: 5, borderRadius: 3 },

    slots: { flexDirection: 'row', flexWrap: 'wrap', margin: -space[4] },
    slotCell: { padding: space[4] },
    slot: { minHeight: touch.row, alignItems: 'center', justifyContent: 'center', borderRadius: radius.rowButton, borderCurve: 'continuous' },
    slotCompact: { minWidth: 60, paddingHorizontal: space[8] },
    slotText: { ...type.buttonSmall },
    slotRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8] },
    slotDay: { ...type.meta, color: c.secondary, minWidth: 40 },
  }),
);
