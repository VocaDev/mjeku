// "Të ruajturat": the medicines a patient saved, each with live availability near them and a one-tap Rezervo.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAccountScreen } from '@/auth/gate';
import { SaveButton } from '@/components/SaveButton';
import { SwitchRow } from '@/components/SwitchRow';
import { Button, Card, Chip, LinkText, MedLabel, Notice, SectionTitle, Skeleton } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine, rxStatus, setSavedNotify, type SavedMedicine } from '@/data/api';
import { km } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { useMedicineAlerts } from '@/lib/medicineAlerts';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { makeStyles, space, useColors } from '@/theme';

const openInfo = (id: string) => router.push({ pathname: '/patient/medicine-info', params: { id } });

/** "Ka në 3 barnatore afër · më e afërta 0,3 km", or why there is nothing to reserve. */
export function availabilityLine(near: { km: number }[], elsewhere: number): string {
  if (near.length) {
    const count = near.length === 1 ? '1 barnatore' : `${near.length} barnatore`;
    return `Ka në ${count} afër · më e afërta ${km(near[0].km)}`;
  }
  return elsewhere > 0 ? 'Ka vetëm larg teje' : "S'ka në stok afër tani";
}

export function SavedMedicinesSection({ items }: { items: SavedMedicine[] }) {
  const { settings } = useMedicineAlerts();
  if (!items.length) return null;
  return (
    <>
      <SectionTitle>Të ruajturat</SectionTitle>
      {items.map((item) => (
        <SavedCard key={item.medId} item={item} radiusKm={settings.radiusKm} alertsOn={settings.enabled} />
      ))}
    </>
  );
}

function SavedCard({ item, radiusKm, alertsOn }: { item: SavedMedicine; radiusKm: number; alertsOn: boolean }) {
  const c = useColors();
  const st = useStyles();
  const { coords } = useLocation();
  const openAccountScreen = useAccountScreen();
  const { data } = useQuery(async () => {
    const [medicine, found] = await Promise.all([getMedicine(item.medId), pharmaciesWithMedicine(item.medId)]);
    return { medicine, found };
  }, [item.medId]);
  // The switch moves at once and goes back when the save fails. `base` is what the server said when it was tapped:
  // once the server's value changes, the server's value wins.
  const [asked, setAsked] = useState<{ value: boolean; base: boolean }>();
  const [notifyFailed, setNotifyFailed] = useState(false);
  const notifyShown = asked && asked.base === item.notify ? asked.value : item.notify;
  const changeNotify = async (next: boolean) => {
    setNotifyFailed(false);
    setAsked({ value: next, base: item.notify });
    try {
      if (await setSavedNotify(item.medId, next) !== 'ok') throw new Error('not-saved');
    } catch {
      setAsked(undefined);
      setNotifyFailed(true);
    }
  };

  if (!data) return <Skeleton lines={2} />;
  const { medicine, found } = data;
  if (!medicine) return null;
  const sorted = sortByDistance(found, coords, (line) => line.pharmacy)
    .map((line) => ({ line, km: distanceKm(coords, line.pharmacy) }));
  const near = sorted.filter((entry) => entry.km <= radiusKm);
  const nearest = near[0]?.line.pharmacy;

  return (
    <Card style={st.card}>
      <MedLabel name={medicine.name} strength={medicine.strength} form={medicine.form} rx={rxStatus(medicine) === 'yes'}
        stripe={near.length ? c.green : c.grey}
        note={[
          availabilityLine(near, sorted.length),
          rxStatus(medicine) === 'unknown' ? 'recetë: pyet farmacistin' : null,
        ].filter(Boolean).join(' · ')}
        onPress={() => openInfo(medicine.id)}
        action={<SaveButton medId={medicine.id} name={medicine.name} saved />} />
      {nearest ? (
        <Button label={`Rezervo te ${nearest.name}`} variant="green" small
          onPress={() => openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: medicine.id, pharmacyId: nearest.id } })} />
      ) : null}
      <SwitchRow
        label="Më njofto kur ka në stok"
        hint={alertsOn ? undefined : 'Ndiz njoftimet për barnat e ruajtura te Profili për ta përdorur.'}
        value={notifyShown}
        onChange={(next) => void changeNotify(next)} />
      {notifyFailed ? <Notice tone="error" text="Nuk u ruajt. Provo përsëri." /> : null}
      {alertsOn ? null : (
        <LinkText label="Hap Profilin" onPress={() => router.navigate('/patient/profile')} />
      )}
    </Card>
  );
}

/** A row of chips on the home screen: one tap opens the medicine's sheet, with availability and Rezervo. */
export function SavedChips({ items }: { items: SavedMedicine[] }) {
  const st = useStyles();
  const { data } = useQuery(
    async () => Promise.all(items.map(async (item) => getMedicine(item.medId))),
    [items.map((item) => item.medId).join(',')],
  );
  const medicines = (data ?? []).filter((medicine) => !!medicine);
  if (!medicines.length) return null;
  return (
    <>
      <SectionTitle right={<LinkText label="Të gjitha" onPress={() => router.navigate('/patient/mine')} />}>Të ruajturat</SectionTitle>
      <View style={st.chips}>
        {medicines.map((medicine) => (
          <Chip key={medicine.id} label={medicine.name} onPress={() => openInfo(medicine.id)} />
        ))}
      </View>
    </>
  );
}

const useStyles = makeStyles(() => StyleSheet.create({
  card: { gap: space[12] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
