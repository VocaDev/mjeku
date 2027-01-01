import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { addDays, longDate } from '@/components/doctors/dates';
import { fitsHours } from '@/components/doctors/day';
import { TimeOffList } from '@/components/doctors/time-off';
import { TimeRow } from '@/components/doctors/time-row';
import { TopTitle } from '@/components/nav';
import { showToast, usePendingKeys } from '@/components/Toast';
import {
  Button, ErrorState, Group, LoadingRows, Meta, Notice, OfflineNote, Row, Screen, Section, Segmented, SwitchRow,
} from '@/components/ui';
import {
  getWorkingHours, listDoctorAppointments, setWorkingHours, SLOT_OPTIONS, startOfDay, type DayHours, type WorkingHours,
} from '@/data/api';
import { attempt } from '@/lib/errors';
import { hhmm, minutesLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useOnline, useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { space } from '@/theme';

const DAY_NAMES = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const OPEN: DayHours = { from: 9 * 60, to: 16 * 60 };
const DAY_MINUTES = 24 * 60;
/** How far ahead to look for visits that the new hours leave outside. */
const LOOK_AHEAD_DAYS = 90;

/** Every working day fits at least one visit. */
function fitting(hours: WorkingHours): WorkingHours {
  return {
    ...hours,
    days: hours.days.map((day) => {
      if (!day || day.to - day.from >= hours.slotMinutes) return day;
      const to = Math.min(DAY_MINUTES, day.from + Math.ceil(hours.slotMinutes / 30) * 30);
      return { from: Math.min(day.from, to - hours.slotMinutes), to };
    }),
  };
}

export default function DoctorHours() {
  const docId = useUser().linkedId ?? 'd1';
  const now = useNow();
  const online = useOnline();
  const today = startOfDay(now);
  const pendingKey = `doctor:hours:${docId}`;
  const waiting = usePendingKeys().has(pendingKey);
  const loaded = useQuery(async () => {
    const [stored, visits] = await Promise.all([
      getWorkingHours(docId), listDoctorAppointments(docId, today, addDays(today, LOOK_AHEAD_DAYS)),
    ]);
    return { docId, stored, visits };
  }, [docId, today]);
  const { refreshing, onRefresh } = useRefresh(loaded.refresh);
  const [draft, setDraft] = useState<WorkingHours | null>(null);
  const [failed, setFailed] = useState<string>();
  const [expanded, setExpanded] = useState<number | null>(null);
  // Two quick changes are saved in the order they were made.
  const [enqueue] = useState(() => {
    let last: Promise<unknown> = Promise.resolve();
    return <T,>(write: () => Promise<T>) => {
      const result = last.then(write);
      last = result.catch(() => undefined);
      return result;
    };
  });

  const data = loaded.data?.docId === docId ? loaded.data : undefined;
  const hours = draft ?? data?.stored;
  if (!hours) {
    return (
      <Screen large refreshing={refreshing} onRefresh={onRefresh}>
        <TopTitle title="Orari" />
        {loaded.error || data ? <ErrorState title="Orari nuk u ngarkua" text={loaded.failure?.message} onRetry={() => void loaded.retry()} /> : <LoadingRows count={7} />}
      </Screen>
    );
  }

  async function persist(next: WorkingHours) {
    const saved = await enqueue(() => attempt(() => setWorkingHours(docId, next)));
    if (saved.ok && saved.value.ok) {
      await loaded.refresh();
      // A newer change keeps its own draft.
      setDraft((current) => (current === next ? null : current));
      return;
    }
    haptic.error();
    setFailed(saved.ok ? 'Kontrollo ditët dhe orët.' : saved.message);
  }

  function edit(changed: WorkingHours) {
    const next = fitting(changed);
    setDraft(next);
    setFailed(undefined);
    showToast({ message: 'Orari u ndryshua', pendingKeys: [pendingKey], commit: () => persist(next), undo: () => setDraft(draft) });
  }

  const setDay = (index: number, day: DayHours | null) => edit({ ...hours, days: hours.days.map((old, i) => (i === index ? day : old)) });
  const outside = data?.visits.filter((a) => a.status === 'booked' && a.start > now && !fitsHours(hours, a)) ?? [];

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Orari" />
      {data && (loaded.error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      {failed ? (
        <Notice tone="error" text={`Orari nuk u ruajt. ${failed}`} actionLabel="Provo përsëri" onAction={() => edit(hours)} onClose={() => { setFailed(undefined); setDraft(null); }} />
      ) : null}
      {outside.length ? (
        <Section title="Jashtë orarit" count={outside.length} footnote="Mbeten të vlefshme derisa t’i anulosh." style={styles.first}>
          <Group>
            {outside.map((a) => (
              <Row key={a.id} title={a.patientName} meta={`${longDate(a.start, now)}, ${hhmm(a.start)}`} chevron
                onPress={() => router.push({ pathname: '/doctor/visit', params: { id: a.id, day: String(startOfDay(a.start)) } })} />
            ))}
          </Group>
        </Section>
      ) : null}

      <Section title="Ditët e punës" style={outside.length ? undefined : styles.first}
        footnote={waiting ? 'Ndryshimi po ruhet.' : 'Prek një ditë për ta ndryshuar. Ruhet vetë.'}>
        <Group>
          {ORDER.map((index) => {
            const day = hours.days[index];
            const open = expanded === index;
            return (
              <Row key={index} quiet={!day} title={DAY_NAMES[index]} expanded={open}
                trailing={day ? `${minutesLabel(day.from)} deri ${minutesLabel(day.to)}` : 'Pushim'}
                onPress={() => setExpanded(open ? null : index)}
                footer={open ? (
                  <View>
                    <SwitchRow title="Punoj këtë ditë" tone="blue" value={!!day} onChange={(on) => setDay(index, on ? { ...OPEN } : null)} />
                    {day ? (
                      <>
                        <TimeRow of={DAY_NAMES[index]} label="Nga" value={day.from} min={0} max={day.to - hours.slotMinutes} onChange={(from) => setDay(index, { ...day, from })} />
                        <TimeRow of={DAY_NAMES[index]} label="Deri" value={day.to} min={day.from + hours.slotMinutes} max={DAY_MINUTES} onChange={(to) => setDay(index, { ...day, to })} />
                        <Button label="Njësoj për çdo ditë pune" variant="soft" tone="blue" size="small" style={styles.copy}
                          accessibilityLabel={`Orët e njëjta si ${DAY_NAMES[index].toLowerCase()} për çdo ditë pune`}
                          onPress={() => { haptic.tick(); edit({ ...hours, days: hours.days.map((old) => (old ? { ...day } : null)) }); }} />
                      </>
                    ) : null}
                  </View>
                ) : undefined} />
            );
          })}
        </Group>
      </Section>

      <Section title="Sa zgjat një vizitë" right={<Meta>{hours.slotMinutes} minuta</Meta>} footnote="Vlen për terminet e reja. Të caktuarat nuk ndryshojnë.">
        <View style={styles.length}>
          <Segmented accessibilityLabel="Sa minuta zgjat një vizitë" values={SLOT_OPTIONS.map(String)} index={SLOT_OPTIONS.indexOf(hours.slotMinutes)}
            onChange={(i) => edit({ ...hours, slotMinutes: SLOT_OPTIONS[i] })} />
        </View>
      </Section>

      <TimeOffList doctorId={docId} today={today} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Right under the title of the screen.
  first: { marginTop: space[8] },
  copy: { marginTop: space[4] },
  length: { paddingTop: space[8] },
});
