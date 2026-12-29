// The doctor closes a day, several days in a row, or the same hours of one or many days (a training, a lunch break).
// Visits are never cancelled from here: a time with a visit in it stays open, and the screen lists those visits.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { inSentence } from '@/components/doctors/booking';
import { addDays, atMinute, longDate } from '@/components/doctors/dates';
import { endOf, isOpen } from '@/components/doctors/day';
import { closedLabel, DayRangePicker, HORIZON_DAYS } from '@/components/doctors/time-off';
import { TimeRow } from '@/components/doctors/time-row';
import { Field } from '@/components/Field';
import { showToast } from '@/components/Toast';
import { Body, Button, Footnote, Group, Meta, Notice, Row, Screen, Section, Segmented } from '@/components/ui';
import { addTimeOff, getWorkingHours, listDoctorAppointments, listTimeOff, startOfDay } from '@/data/api';
import { attempt } from '@/lib/errors';
import { hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { space } from '@/theme';

const STEP = 15;
const DAY_MINUTES = 24 * 60;
/** A break starts out as the next four weeks. */
const BREAK_DAYS = 28;
/** The longest run of days whose hours are closed one by one. */
const MAX_HOUR_DAYS = 62;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/doctor/hours'));

type Period = { start: number; end: number };
const overlaps = (a: Period, b: Period) => a.start < b.end && b.start < a.end;

export default function AddTimeOff() {
  const isBreak = useLocalSearchParams<{ kind?: string }>().kind === 'break';
  const docId = useUser().linkedId ?? 'd1';
  const now = useNow();
  const today = startOfDay(now);
  const [start, setStart] = useState<number | null>(isBreak ? today : null);
  const [last, setLast] = useState<number | null>(isBreak ? addDays(today, BREAK_DAYS - 1) : null);
  const [byHours, setByHours] = useState(isBreak);
  const [from, setFrom] = useState(12 * 60);
  const [to, setTo] = useState(isBreak ? 12 * 60 + 30 : 14 * 60);
  const [note, setNote] = useState(isBreak ? 'Pushim' : '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string>();

  const picked = start !== null && last !== null ? { start, last } : null;
  const oneDay = !!picked && picked.start === picked.last;
  const key = picked ? `${picked.start}:${picked.last}:${byHours ? `${from}-${to}` : 'all'}` : '';

  // What is already in that time, so the doctor knows before trying.
  const { data, failure, retry } = useQuery(async () => {
    if (!picked) return null;
    const until = addDays(picked.last, 1);
    const [visits, closed, hours] = await Promise.all([
      listDoctorAppointments(docId, picked.start, until), listTimeOff(docId, picked.start, until), getWorkingHours(docId),
    ]);
    const days: number[] = [];
    for (let day = picked.start; day <= picked.last; day = addDays(day, 1)) days.push(day);
    const periods: Period[] = byHours
      ? days.filter((day) => oneDay || hours?.days[new Date(day).getDay()]).map((day) => ({ start: atMinute(day, from), end: atMinute(day, to) }))
      : [{ start: picked.start, end: until }];
    const left = periods.filter((p) => !closed.some((o) => o.start <= p.start && o.end >= p.end));
    const busy = visits.filter((a) => isOpen(a) && left.some((p) => overlaps(p, { start: a.start, end: endOf(a) })));
    return { key, left, busy };
  }, [docId, key]);
  const found = data?.key === key ? data : null;
  const busy = found?.busy ?? [];
  const ahead = found?.left.filter((p) => p.end > now) ?? [];
  const todo = ahead.filter((p) => !busy.some((a) => overlaps(p, { start: a.start, end: endOf(a) })));
  const tooMany = byHours && todo.length > MAX_HOUR_DAYS;

  const save = async () => {
    if (saving || !todo.length) return;
    setSaving(true);
    setFailed(undefined);
    let done = 0;
    let message: string | undefined;
    for (const period of todo) {
      const result = await attempt(() => addTimeOff(docId, period.start, period.end, note.trim() || undefined));
      if (!result.ok) message = result.message;
      else if (!result.value.ok) message = 'Një pacient sapo caktoi termin në këtë kohë.';
      if (message) break;
      done++;
    }
    setSaving(false);
    if (!message) {
      haptic.success();
      showToast({ message: isBreak ? 'Pushimi u ruajt' : 'Koha u mbyll për pacientët' });
      return leave();
    }
    haptic.error();
    setFailed(done ? `U ${done === 1 ? 'mbyll' : 'mbyllën'} ${done} nga ${todo.length} ditë. ${message}` : message);
  };

  const label = picked ? closedLabel({ first: picked.start, last: picked.last, hours: byHours ? { from, to } : null }) : null;
  const problem = !picked || !found ? undefined
    : !found.left.length ? 'Kjo kohë është tashmë e mbyllur.'
    : !ahead.length ? 'Kjo kohë ka kaluar. Zgjidh orë të tjera.'
    : tooMany ? 'Për disa orë zgjidh deri në dy muaj.'
    : undefined;

  return (
    <Screen avoidKeyboard>
      <Stack.Screen options={{ title: isBreak ? 'Pushim ditor' : 'Mbyll kohën' }} />
      <Body>{isBreak ? 'E njëjta orë mbyllet çdo ditë pune, nga dita e parë te e fundit.' : 'Prek një ditë. Për disa ditë rresht, prek edhe ditën e fundit.'}</Body>
      <DayRangePicker today={today} start={start} last={last}
        onChange={(first, end) => { setStart(first); setLast(end); setFailed(undefined); }} />

      {picked ? (
        <>
          <View style={styles.hours}>
            {isBreak ? null : (
              <Segmented accessibilityLabel="Sa kohë" values={['Tërë ditën', 'Disa orë']} index={byHours ? 1 : 0}
                onChange={(i) => { setByHours(i === 1); setFailed(undefined); }} />
            )}
            {byHours ? (
              <View>
                <TimeRow label="Nga" value={from} min={0} max={DAY_MINUTES - STEP} step={STEP}
                  onChange={(next) => { setFrom(next); setTo(Math.max(to, next + STEP)); setFailed(undefined); }} />
                <TimeRow label="Deri" value={to} min={from + STEP} max={DAY_MINUTES} step={STEP} onChange={(next) => { setTo(next); setFailed(undefined); }} />
              </View>
            ) : null}
            <Field label="Shënim (vetëm për ty)" value={note} onChangeText={setNote} placeholder="P.sh. pushim vjetor" maxLength={250} returnKeyType="done" />
          </View>

          {busy.length ? (
            <Section title={busy.length === 1 ? 'Ke një vizitë në këtë kohë' : `Ke ${busy.length} vizita në këtë kohë`}
              footnote={todo.length ? 'Ato ditë mbeten të hapura, të tjerat mbyllen.' : 'Koha mbyllet vetëm kur nuk ka vizita. Hape vizitën për ta anuluar.'}>
              <Group>
                {busy.slice(0, 6).map((a) => (
                  <Row key={a.id} title={a.patientName} meta={`${longDate(a.start, now)}, ${hhmm(a.start)}`} chevron
                    onPress={() => router.push({ pathname: '/doctor/visit', params: { id: a.id, day: String(startOfDay(a.start)) } })} />
                ))}
              </Group>
              {busy.length > 6 ? <Meta>{busy.length === 7 ? 'dhe 1 tjetër' : `dhe ${busy.length - 6} të tjera`}</Meta> : null}
            </Section>
          ) : null}
          {problem ? <Notice tone="warn" text={problem} /> : null}
          {!found && failure ? <Notice tone="error" text={failure.message} actionLabel="Provo përsëri" onAction={() => void retry()} /> : null}
          {failed ? <Notice tone="error" text={failed} /> : null}

          <View style={styles.save} accessibilityLiveRegion="polite">
            {label ? <Meta>{label[0]}, {inSentence(label[1])}</Meta> : null}
            <Button label={isBreak ? 'Ruaje pushimin' : 'Mbylle këtë kohë'} variant="blue" busy={saving}
              disabled={!found || !!problem || !todo.length} onPress={() => void save()} />
            <Footnote>E hap përsëri te Orari.</Footnote>
          </View>
        </>
      ) : <Footnote>Mund të mbyllësh deri {HORIZON_DAYS} ditë përpara.</Footnote>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hours: { gap: space[16], paddingTop: space[16] },
  save: { gap: space[8], paddingTop: space[16] },
});
