// The doctor closes a day, several days in a row, or some hours of one day (holidays, a training...).
// Appointments are never cancelled from here: when there are some in that time, nothing is saved and the screen lists them.
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { DayRangePicker, HORIZON_DAYS, addDays, timeOffLabel } from '@/components/doctors/time-off';
import { Field } from '@/components/Field';
import { showToast } from '@/components/Toast';
import { Button, Card, Muted, Notice, Screen, Segmented } from '@/components/ui';
import { addTimeOff, listDoctorAppointments, listTimeOff, startOfDay } from '@/data/api';
import { dayLabel, hhmm, minutesLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const STEP = 30;
const DAY_MINUTES = 24 * 60;
const SHOWN = 4;
const MIN = 60_000;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/doctor/hours'));

/** `minutes` after midnight on the clock of that day. */
const at = (day: number, minutes: number) => new Date(day).setHours(0, minutes, 0, 0);

export default function AddTimeOff() {
  const c = useColors();
  const st = useStyles();
  const docId = useUser().linkedId ?? 'd1';
  const now = useNow();
  const today = startOfDay(now);
  const [start, setStart] = useState<number | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [byHours, setByHours] = useState(false);
  const [from, setFrom] = useState(9 * 60);
  const [to, setTo] = useState(12 * 60);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const oneDay = start !== null && start === last;
  const hours = oneDay && byHours;
  const period = start === null || last === null ? null
    : hours ? { start: at(start, from), end: at(start, to) } : { start, end: addDays(last, 1) };

  // What is already in that time, so the doctor knows before trying.
  const { data, error, refresh } = useQuery(async () => {
    if (!period) return null;
    const [appointments, closed] = await Promise.all([
      listDoctorAppointments(docId, startOfDay(period.start), addDays(startOfDay(period.end - 1), 1)),
      listTimeOff(docId, period.start, period.end),
    ]);
    return {
      of: period,
      busy: appointments
        .filter((a) => (a.status === 'booked' || a.status === 'arrived') &&
          a.start < period.end && a.start + (a.minutes ?? 30) * MIN > period.start)
        .sort((a, b) => a.start - b.start),
      closed: closed.some((o) => o.start <= period.start && o.end >= period.end),
    };
  }, [docId, period?.start, period?.end]);
  const found = period && data?.of.start === period.start && data.of.end === period.end ? data : null;
  const busy = found?.busy ?? [];
  const past = !!period && period.end <= now;

  const save = async () => {
    if (!period || saving) return;
    setSaving(true);
    setFailed(null);
    try {
      const result = await addTimeOff(docId, period.start, period.end, note.trim() || undefined);
      if (result.ok) {
        haptic.success();
        showToast({ message: 'Koha u mbyll për pacientët' });
        leave();
        return;
      }
      setFailed(result.reason === 'has-appointments'
        ? 'Një pacient caktoi termin në këtë kohë. Koha nuk u mbyll.'
        : 'Koha nuk u mbyll. Kontrollo ditën dhe orët.');
    } catch {
      setFailed('Koha nuk u mbyll. Kontrollo lidhjen dhe provo përsëri.');
    }
    haptic.error();
    setSaving(false);
  };

  const stepButton = (label: string, next: number, off: boolean, set: (next: number) => void, sign: '−' | '+') => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${sign === '−' ? 'më herët' : 'më vonë'}`}
      disabled={off} onPress={() => { haptic.tick(); setFailed(null); set(next); }}
      style={({ pressed }) => [st.stepButton, pressed && { backgroundColor: c.blueSoft }, off && { opacity: 0.5 }]}>
      <Text style={st.stepSign}>{sign}</Text>
    </Pressable>
  );
  const stepper = (label: string, value: number, set: (next: number) => void, min: number, max: number) => (
    <View style={st.stepper}>
      <Muted>{label}</Muted>
      <View style={st.stepRow}>
        {stepButton(label, value - STEP, value - STEP < min, set, '−')}
        <Text style={st.stepTime}>{minutesLabel(value)}</Text>
        {stepButton(label, value + STEP, value + STEP > max, set, '+')}
      </View>
    </View>
  );

  const label = period ? timeOffLabel(period) : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Muted>Prek një ditë. Për disa ditë rresht, prek edhe ditën e fundit.</Muted>
        <DayRangePicker today={today} start={start} last={last}
          onChange={(first, end) => { setStart(first); setLast(end); setFailed(null); }} />

        {oneDay ? (
          <Segmented values={['Tërë ditën', 'Disa orë']} index={byHours ? 1 : 0}
            onChange={(i) => { setByHours(i === 1); setFailed(null); }} />
        ) : null}
        {hours ? (
          <Card style={st.hours}>
            {stepper('Nga', from, setFrom, 0, to - STEP)}
            {stepper('Deri', to, setTo, from + STEP, DAY_MINUTES)}
          </Card>
        ) : null}

        {label ? (
          <>
            <Field label="Shënim (vetëm për ty)" value={note} onChangeText={setNote} placeholder="P.sh. pushim vjetor"
              maxLength={250} returnKeyType="done" />
            <View accessibilityLiveRegion="polite">
              <Text style={st.summary}>{label[0]}</Text>
              <Muted>{label[1]}</Muted>
            </View>
          </>
        ) : null}

        {past ? <Notice tone="warn" text="Kjo kohë ka kaluar. Zgjidh orë të tjera." />
          : found?.closed ? <Notice tone="info" text="Kjo kohë është tashmë e mbyllur." />
          : busy.length ? (
            <Notice tone="warn" text={
              (busy.length === 1 ? 'Ke 1 termin në këtë kohë: ' : `Ke ${busy.length} termine në këtë kohë: `) +
              busy.slice(0, SHOWN).map((a) => `${dayLabel(a.start)}, ${hhmm(a.start)}`).join('; ') +
              (busy.length > SHOWN ? ` dhe ${busy.length - SHOWN} të tjera` : '') +
              '. Koha mbyllet vetëm kur nuk ka termine.'} />
          ) : null}
        {period && !found && error ? (
          <Notice tone="error" text="Terminet e kësaj kohe nuk u ngarkuan. Kontrollo lidhjen." actionLabel="Provo përsëri"
            onAction={() => void refresh()} />
        ) : null}
        {failed ? <Notice tone="error" text={failed} /> : null}

        <Button label={saving ? 'Po mbyllet…' : 'Mbylle këtë kohë'} variant="blue"
          disabled={!found || past || found.closed || !!busy.length || saving} onPress={() => void save()} />
        <Muted style={{ textAlign: 'center' }}>Mund të mbyllësh deri {HORIZON_DAYS} ditë përpara. E hap përsëri te Orari.</Muted>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    hours: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    stepper: { flexBasis: 151, flexGrow: 1, gap: 4 },
    stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
    stepButton: { width: touch.min, minHeight: touch.min, borderRadius: radius.button, borderCurve: 'continuous', borderWidth: 1,
      borderColor: c.field, alignItems: 'center', justifyContent: 'center' },
    stepSign: { ...type.section, color: c.ink },
    stepTime: { ...sys.heavy, fontSize: 20, color: c.blueText, textAlign: 'center', flexShrink: 1 },
    summary: { ...type.body, ...sys.bold, color: c.ink },
  }),
);
