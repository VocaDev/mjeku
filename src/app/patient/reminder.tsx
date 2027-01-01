// A reminder for a saved medicine: which hours, which days, and the person's own words. It lives on this phone.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { Field } from '@/components/Field';
import { LoginRequired } from '@/components/LoginRequired';
import { PageHeader } from '@/components/patient/parts';
import { TimeField } from '@/components/TimeField';
import {
  Body, Button, ButtonPair, EmptyState, ErrorState, Footnote, FormIcon, formLabel, Group, LoadingRows, Meta, Notice, Row, Screen, Section, SwitchRow, Title,
} from '@/components/ui';
import { Pressable } from '@/components/ui/press';
import { getMedicine } from '@/data/api';
import { alertPermission, openAlertSettings, type AlertPermissionState } from '@/lib/alertPush';
import { haptic } from '@/lib/haptics';
import { allowPhoneAlerts, canAskForAlerts } from '@/lib/medicineAlerts';
import { REMINDERS_WORK, reminderSync } from '@/lib/reminderPush';
import {
  DAY_NAMES, DAY_SHORT, draftProblem, EVERY_DAY, MAX_TIMES, nextTime, NOTE_MAX, WEEK,
} from '@/lib/reminders';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { reminders } from '@/lib/reminderStore';
import { silentReason } from '@/lib/reminderSync';
import { putRemindersOnPhone, useReminders, useSilentReason } from '@/lib/useReminders';
import { makeStyles, radius, space, touch, type } from '@/theme';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/patient/mine'));

export default function ReminderScreen() {
  const patientId = usePatient()?.id;
  const { id, medId } = useLocalSearchParams<{ id?: string; medId?: string }>();
  if (!patientId) return <LoginRequired reason="mine" />;
  if (!medId) return <ChooseMedicine />;
  return <ReminderForm key={`${patientId}:${medId}:${id ?? ''}`} patientId={patientId} medId={medId} id={id} />;
}

/** From "Të miat": which of the saved medicines. */
function ChooseMedicine() {
  const saved = useSavedMedicines();
  const { data, failure, retry } = useQuery(
    async () => (await Promise.all(saved.items.map((item) => getMedicine(item.medId)))).filter((medicine) => medicine !== null),
    [saved.items.map((item) => item.medId).join()],
  );
  const problem = saved.failure ?? failure;
  return (
    <Screen>
      <PageHeader title="Kujtesë e re" />
      <Title>Për cilin bar?</Title>
      {!data || !saved.loaded ? (problem ? <ErrorState text={problem.message} onRetry={() => void Promise.all([saved.refresh(), retry()])} /> : <LoadingRows leading="thumb" />) : data.length ? (
        <Group>
          {data.map((medicine) => (
            <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`} meta={formLabel(medicine.form)}
              chevron onPress={() => router.replace({ pathname: '/patient/reminder', params: { medId: medicine.id } })} />
          ))}
        </Group>
      ) : <EmptyState title="Ruaje një bar së pari" text="Kërkoje barin, hape dhe shtyp “Ruaje barin”." actionLabel="Kërko një bar" onAction={() => router.dismissTo('/patient')} />}
    </Screen>
  );
}

function usePhonePermission() {
  const [permission, setPermission] = useState<AlertPermissionState>();
  useEffect(() => {
    const read = () => void alertPermission().then(setPermission);
    read();
    // Back from the phone's Settings.
    const front = AppState.addEventListener('change', (state) => state === 'active' && read());
    return () => front.remove();
  }, []);
  return [permission, setPermission] as const;
}

function ReminderForm({ patientId, medId, id }: { patientId: string; medId: string; id?: string }) {
  const all = useReminders();
  // A new one that was saved but does not ring yet stays open: saving it again must not make a second one.
  const [savedId, setSavedId] = useState(id);
  const old = all.find((reminder) => reminder.id === savedId);
  const silent = useSilentReason();
  const [times, setTimes] = useState(old?.times ?? ['08:00']);
  const [days, setDays] = useState(old?.days ?? EVERY_DAY);
  const [everyDay, setEveryDay] = useState(!old || old.days.length === 7);
  const [note, setNote] = useState(old?.note ?? '');
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [permission, setPermission] = usePhonePermission();
  const { data, failure, retry } = useQuery(() => getMedicine(medId), [medId]);
  // A saved reminder carries its own name, so it opens without a connection.
  const medicine = data ? { name: `${data.name} ${data.strength}`.trim(), form: data.form } : old ? { name: old.medicine, form: old.form } : data;

  if (!medicine) {
    return (
      <Screen>
        <PageHeader title="Kujtesa" />
        {medicine === null ? <EmptyState title="Bari nuk u gjet" text="Mund të jetë hequr nga lista." actionLabel="Kthehu" onAction={leave} />
          : failure ? <ErrorState text={failure.message} onRetry={() => void retry()} /> : <LoadingRows leading="thumb" count={3} />}
      </Screen>
    );
  }

  /** Writes on this phone; false when there is no room or storage is off. */
  const write = (work: () => void) => {
    try {
      work();
      return true;
    } catch {
      setProblem('Kujtesa nuk u ruajt në këtë telefon. Provo përsëri.');
      return false;
    }
  };
  const save = async () => {
    const chosen = everyDay ? EVERY_DAY : days;
    const wrong = draftProblem({ times, days: chosen }, all.filter((reminder) => reminder.id !== old?.id));
    setProblem(wrong);
    if (wrong || saving) return;
    setSaving(true);
    const draft = { medId, medicine: medicine.name, form: medicine.form, note, times, days: chosen };
    let id = '';
    if (write(() => { id = reminders.save(patientId, draft, old?.id).id; })) {
      setSavedId(id);
      await ring(id);
    }
    setSaving(false);
  };
  /** Leaves only when the phone really has the reminder; otherwise the screen says what is missing. */
  const ring = async (id: string) => {
    if (REMINDERS_WORK) {
      // The first time the phone asks, now that the reason is on the screen.
      const answer = await allowPhoneAlerts(await alertPermission());
      setPermission(answer);
      await putRemindersOnPhone(patientId);
      if (answer.status !== 'granted') return;
      if (silentReason(reminderSync.silent(), patientId, { id, paused: false })) return haptic.error();
    }
    haptic.success();
    leave();
  };
  const tryAgain = async (id: string) => {
    setSaving(true);
    await ring(id);
    setSaving(false);
  };

  return (
    <Screen avoidKeyboard>
      <PageHeader title={old ? 'Kujtesa' : 'Kujtesë e re'} />
      <Group><Row leading={<FormIcon form={medicine.form} />} title={medicine.name} meta={formLabel(medicine.form)} /></Group>

      <Section title="Në cilat orë?">
        {times.map((time, index) => (
          <View key={index} style={styles.time}>
            <TimeField label={`Ora ${index + 1}`} value={time} onChange={(next) => setTimes(times.map((t, i) => (i === index ? next : t)))} />
            {times.length > 1 ? (
              <Button label="Hiqe" variant="text" tone="neutral" size="small" accessibilityLabel={`Hiqe orën ${time}`}
                onPress={() => setTimes(times.filter((_, i) => i !== index))} />
            ) : null}
          </View>
        ))}
        {times.length < MAX_TIMES ? (
          <Button label="Shto një orë" variant="text" size="small" style={styles.start} onPress={() => setTimes([...times, nextTime(times)])} />
        ) : null}
      </Section>

      <Section title="Cilat ditë?">
        <Group><SwitchRow title="Çdo ditë" value={everyDay} onChange={setEveryDay} /></Group>
        {everyDay ? null : <Days selected={days} onChange={setDays} />}
      </Section>

      <Section title="Çfarë të të shkruajmë?">
        <View style={styles.note}>
          <Field label="Shënimi yt (mund ta lësh bosh)" placeholder="P.sh. pas mëngjesit" value={note} maxLength={NOTE_MAX} onChangeText={setNote} />
          <Footnote>Merre barin siç të ka thënë mjeku ose farmacisti. Aplikacioni nuk jep këshilla për sasinë.</Footnote>
        </View>
      </Section>

      {!REMINDERS_WORK ? (
        <Notice tone="warn" text="Kujtesat bien vetëm në aplikacionin e telefonit, jo në shfletues." />
      ) : permission && permission.status !== 'granted' && !canAskForAlerts(permission) ? (
        <Notice tone="warn" text="Telefoni i ka të fikura njoftimet për aplikacionin, prandaj kujtesa nuk bie. Lejoji te Cilësimet." actionLabel="Hap Cilësimet" onAction={openAlertSettings} />
      ) : permission && permission.status !== 'granted' ? (
        <Meta>Kur ta ruash, telefoni të pyet a i lejon njoftimet. Pa to kujtesa nuk bie.</Meta>
      ) : null}
      {old && !saving && silent(old) === 'failed' ? (
        <Notice tone="error" text="Kujtesa u ruajt, por telefoni nuk e pranoi: ende nuk bie." actionLabel="Provo përsëri" onAction={() => void tryAgain(old.id)} />
      ) : null}
      {problem ? <Notice tone="error" text={problem} /> : null}
      <Button label="Ruaje kujtesën" variant="green" busy={saving} onPress={() => void save()} />

      {!old ? null : removing ? (
        <View style={styles.question}>
          <Body>Ta fshijmë kujtesën?</Body>
          <ButtonPair>
            <Button label="Jo, mbaje" variant="tonal" onPress={() => setRemoving(false)} />
            <Button label="Po, fshije" variant="outline" onPress={() => write(() => reminders.remove(patientId, old.id)) && leave()} />
          </ButtonPair>
        </View>
      ) : (
        <>
          <Button label={old.paused ? 'Vazhdoje kujtesën' : 'Pauzoje kujtesën'} variant="tonal"
            onPress={() => write(() => reminders.setPaused(patientId, old.id, !old.paused)) && leave()} />
          <Button label="Fshije kujtesën" variant="destructive" onPress={() => setRemoving(true)} />
        </>
      )}
    </Screen>
  );
}

/** Seven days, any number of them. `DayStrip` is for choosing one. */
function Days({ selected, onChange }: { selected: number[]; onChange: (next: number[]) => void }) {
  const st = useStyles();
  return (
    <View role="group" aria-label="Ditët" style={st.week}>
      {WEEK.map((day) => {
        const on = selected.includes(day);
        return (
          <Pressable key={day} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={DAY_NAMES[day]}
            onPress={() => {
              haptic.tick();
              onChange(on ? selected.filter((d) => d !== day) : [...selected, day]);
            }}
            style={({ pressed }) => [st.day, on && st.dayOn, pressed && st.pressed]}>
            <Text style={[st.dayText, on && st.dayTextOn]} maxFontSizeMultiplier={1.2}>{DAY_SHORT[day]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  time: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space[8] },
  start: { alignSelf: 'flex-start' },
  note: { gap: space[8], marginTop: space[4] },
  question: { gap: space[12] },
});

const useStyles = makeStyles((c) => StyleSheet.create({
  week: { flexDirection: 'row', gap: space[4], marginTop: space[12] },
  day: {
    flex: 1, minHeight: touch.row, alignItems: 'center', justifyContent: 'center', borderRadius: radius.rowButton, borderCurve: 'continuous',
    backgroundColor: c.raised,
  },
  dayOn: { backgroundColor: c.green },
  dayText: { ...type.meta, fontWeight: '600', color: c.ink },
  dayTextOn: { color: c.onGreen },
  pressed: { opacity: 0.7 },
}));
