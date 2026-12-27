import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { startOfDay } from '@/data/api';
import { hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const weekdays = ['të dielën', 'të hënën', 'të martën', 'të mërkurën', 'të enjten', 'të premten', 'të shtunën'];
const dayFormat = new Intl.DateTimeFormat('sq', { weekday: 'long', day: 'numeric', month: 'long' });

export function bookingDays(today: number) {
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(today);
    date.setDate(date.getDate() + offset);
    return date.getTime();
  });
}

export function dayPhrase(time: number, today = startOfDay()) {
  const day = startOfDay(time);
  const days = bookingDays(today);
  if (day === days[0]) return 'sot';
  if (day === days[1]) return 'nesër';

  const date = new Date(time);
  const weekday = weekdays[date.getDay()];
  return days.includes(day) ? weekday : `${weekday}, ${date.toLocaleDateString('sq')}`;
}

export function bookingDate(time: number) {
  const label = dayFormat.format(time);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function bookingLabel(start: number) {
  return `Cakto ${dayPhrase(start)}, ${hhmm(start)}`;
}

export function moveLabel(start: number) {
  return `Zhvendose ${dayPhrase(start)}, ${hhmm(start)}`;
}

/** The appointment that is being moved, as route parameters: its id and the time it has now. */
export type MoveParams = { move?: string; from?: string };

export function SlotGrid({
  slots, selected, onSelect, doctorName,
}: {
  slots: number[];
  selected?: number | null;
  onSelect: (time: number) => void;
  doctorName?: string;
}) {
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  return (
    <View style={st.grid}>
      {slots.map((time) => {
        const active = time === selected;
        const label = hhmm(time);
        return (
          <View key={time} style={st.column}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={selected === undefined ? undefined : { selected: active }}
              accessibilityLabel={doctorName ? `${doctorName}, ${dayPhrase(time)}, ${label}` : `Ora ${label}`}
              onPress={() => {
                haptic.tick();
                onSelect(time);
              }}
              style={({ pressed }) => [
                st.slot, active && st.slotActive, pressed && st.pressed,
                pressed && !reducedMotion && st.scaled,
              ]}>
              <Text style={[st.slotText, active && st.slotTextActive]} maxFontSizeMultiplier={1.4}>{label}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

export function ReasonInput({ value, onChangeText, disabled }: {
  value: string;
  onChangeText: (value: string) => void;
  disabled?: boolean;
}) {
  const c = useColors();
  const st = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      accessibilityLabel="Arsyeja (opsionale)"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      value={value}
      onChangeText={onChangeText}
      editable={!disabled}
      placeholder="Arsyeja (opsionale)"
      placeholderTextColor={c.muted}
      style={[st.input, focused && { borderColor: c.blue }]}
      maxLength={120}
      multiline
    />
  );
}

/** Web only: there is no calendar app to open, so the appointment is handed over as a calendar file. */
export function downloadCalendar(event: { id: string; title: string; startDate: Date; endDate: Date; location: string; notes?: string }) {
  const timestamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/[;,]/g, '\\$&');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mjeku//Terminet//SQ', 'BEGIN:VEVENT',
    `UID:${escape(event.id)}@mjeku`,
    `DTSTAMP:${timestamp(new Date())}`,
    `DTSTART:${timestamp(event.startDate)}`, `DTEND:${timestamp(event.endDate)}`,
    `SUMMARY:${escape(event.title)}`, `LOCATION:${escape(event.location)}`,
    ...(event.notes ? [`DESCRIPTION:${escape(event.notes)}`] : []),
    'END:VEVENT', 'END:VCALENDAR', '',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'termini.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const useStyles = makeStyles((c) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: 8 },
  column: { width: '33.333%', minWidth: touch.min + 8, paddingHorizontal: 4 },
  slot: {
    flex: 1, minHeight: touch.min, borderWidth: 1.5, borderRadius: 12, borderCurve: 'continuous', borderColor: c.blue,
    alignItems: 'center', justifyContent: 'center', padding: 4,
  },
  slotActive: { backgroundColor: c.blue },
  slotText: { ...type.body, ...sys.bold, fontVariant: ['tabular-nums'], color: c.blueText },
  slotTextActive: { color: c.onBlue },
  pressed: { opacity: 0.8 },
  scaled: { transform: [{ scale: 0.97 }] },
  input: {
    ...type.body, minHeight: touch.primary, textAlignVertical: 'center', paddingHorizontal: 14,
    paddingVertical: 12, borderWidth: 2, borderRadius: radius.input, borderCurve: 'continuous', borderColor: c.field,
    backgroundColor: c.card, color: c.ink,
    ...(Platform.OS === 'web' ? { outlineWidth: 0 } : {}),
  },
}));
