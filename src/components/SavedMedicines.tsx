// "Barnat e mia": the medicines a patient saved, as rows in "Të miat", and what can be set for one of them on its own page.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { openMedicinePage } from '@/components/patient/focus';
import { WhoHasIt } from '@/components/patient/parts';
import { pharmacyNow } from '@/components/patient/words';
import { SaveButton } from '@/components/SaveButton';
import { distanceLabel, ErrorState, FormIcon, Group, LoadingRows, Meta, Notice, Row, Section, StatusText, SwitchRow } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine, setSavedMedicine, setSavedNotify, type Medicine, type SavedMedicine } from '@/data/api';
import { alertPermission } from '@/lib/alertPush';
import { haptic } from '@/lib/haptics';
import { distanceKm, sortByDistance } from '@/lib/location';
import { turnOnMedicineAlerts, useMedicineAlerts } from '@/lib/medicineAlerts';
import { reminderLabel, SILENT } from '@/lib/reminders';
import { useSavedMedicines } from '@/lib/saved';
import { useMutation, useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useReminders, useSilentReason } from '@/lib/useReminders';
import { space } from '@/theme';

export function SavedMedicinesSection({ items }: { items: SavedMedicine[] }) {
  const { coords } = useLocation();
  const now = useNow();
  const { data, failure, retry } = useQuery(async () => (await Promise.all(items.map(async ({ medId }) => {
    const [medicine, found] = await Promise.all([getMedicine(medId), pharmaciesWithMedicine(medId)]);
    return medicine ? [{ medicine, found }] : [];
  }))).flat(), [items.map((item) => item.medId).join()]);
  if (!items.length) return null;
  return (
    <Section title="Barnat e mia">
      {!data ? (failure ? <ErrorState text={failure.message} onRetry={() => void retry()} /> : <LoadingRows count={items.length} leading="thumb" />) : (
        <Group>
          {data.map(({ medicine, found }) => {
            const [nearest] = sortByDistance(found.filter((line) => pharmacyNow(line.pharmacy, now).open), coords, (line) => line.pharmacy);
            return (
              <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`} chevron
                onPress={() => openMedicinePage(medicine.id)}
                meta={nearest ? `${nearest.pharmacy.name}, ${distanceLabel(distanceKm(coords, nearest.pharmacy))}` : undefined}
                status={nearest ? <StatusText tone="ok" icon={null} label="Ka në stok" />
                  : found.length ? <StatusText tone="neutral" label="Barnatoret që e kanë janë mbyllur" /> : <WhoHasIt count={0} />} />
            );
          })}
        </Group>
      )}
    </Section>
  );
}

/** At the end of a medicine's page: save it, or what a saved one can do. */
export function MyMedicine({ medicine, available }: { medicine: Medicine; /** An open pharmacy has it now. */ available: boolean }) {
  const saved = useSavedMedicines();
  const item = saved.items.find((entry) => entry.medId === medicine.id);
  if (!saved.loaded) return null;
  if (item) return <SavedOptions medicine={medicine} item={item} available={available} />;
  return (
    <Section title="E merr çdo muaj?">
      <Meta style={styles.why}>Ruaje: e gjen me një prekje, dhe telefoni mund të të kujtojë ta marrësh.</Meta>
      <SaveButton medId={medicine.id} name={medicine.name} saved={false} />
    </Section>
  );
}

function SavedOptions({ medicine, item, available }: { medicine: Medicine; item: SavedMedicine; available: boolean }) {
  const place = useLocation();
  const { settings } = useMedicineAlerts();
  const mine = useReminders().filter((reminder) => reminder.medId === medicine.id);
  const silentReason = useSilentReason();
  const removal = useMutation(setSavedMedicine);
  // The switch moves at once and goes back when the save fails.
  const [asked, setAsked] = useState<boolean>();
  const notify = useMutation(async (on: boolean) => {
    // One switch does everything: it also turns on the account's setting (Profili) and asks the phone, once.
    if (on && !settings.enabled && !(await turnOnMedicineAlerts(settings.radiusKm, place, await alertPermission())).saved) return 'not-allowed';
    return setSavedNotify(medicine.id, on);
  });
  const on = asked ?? (item.notify && settings.enabled);
  const remind = (id?: string) => router.push({ pathname: '/patient/reminder', params: { medId: medicine.id, ...(id ? { id } : {}) } });
  return (
    <Section title="Bari yt">
      <Group>
        <SwitchRow title="Më njofto kur ka në stok" value={on}
          meta={available ? `Kur mungon dhe kthehet, brenda ${settings.radiusKm} km` : `Sapo ta ketë një barnatore brenda ${settings.radiusKm} km`}
          onChange={(next) => {
            setAsked(next);
            void notify.run(next).then(() => setAsked(undefined));
          }} />
        {mine.map((reminder) => ({ reminder, silent: silentReason(reminder) })).map(({ reminder, silent }) => (
          <Row key={reminder.id} title={reminder.paused ? 'Kujtesa, e pauzuar' : 'Kujtesa'} meta={reminderLabel(reminder)} chevron
            status={silent ? <StatusText tone="low" label={SILENT[silent]} /> : undefined} onPress={() => remind(reminder.id)} />
        ))}
        {mine.length ? null : <Row title="Më kujto ta marr" meta="Zgjidh orët dhe ditët" chevron onPress={() => remind()} />}
        <Row title="Hiqe nga barnat e mia" quiet busy={removal.pending}
          onPress={() => void removal.run(medicine.id, false).then((result) => {
            if (result.ok) haptic.light();
          })} />
      </Group>
      {notify.failure || removal.failure ? (
        <View style={styles.why}><Notice tone="error" text="Nuk u ruajt. Provo përsëri." /></View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({ why: { marginBottom: space[12] } });
