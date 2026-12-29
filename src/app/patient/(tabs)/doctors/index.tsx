import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAccountScreen } from '@/auth/gate';
import { dayWord, inSentence, priceLabel, useFavoriteDoctors } from '@/components/doctors/booking';
import { stillFree } from '@/components/doctors/day';
import { LocationNote } from '@/components/LocationNote';
import { TopTitle } from '@/components/nav';
import {
  Avatar, Button, distanceLabel, EmptyState, ErrorState, FilterBar, FilterButton, Group, LoadingRows, Meta, OfflineNote, Row, Screen,
  SearchField, Section, SlotRow,
} from '@/components/ui';
import { listDoctors, listFreeSlots, startOfDay, type DoctorListing } from '@/data/api';
import { fold } from '@/data/data-contract';
import { hhmm } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { call, directions, showActions } from '@/lib/native';
import { useOnline, useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

const SHOWN = 3;

type Listed = { doctor: DoctorListing; slots: number[] };

/** Every doctor with the free times of the first day that has any. */
async function loadDoctors(): Promise<Listed[]> {
  return Promise.all((await listDoctors()).map(async (doctor) => ({
    doctor, slots: doctor.nextFree === null ? [] : await listFreeSlots(doctor.id, startOfDay(doctor.nextFree)),
  })));
}

export default function DoctorsTab() {
  const doctors = useQuery(loadDoctors, []);
  const { refreshing, onRefresh } = useRefresh(doctors.refresh);
  const online = useOnline();
  const now = useNow();
  const { coords } = useLocation();
  const favorites = useFavoriteDoctors();
  const [spec, setSpec] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [soonest, setSoonest] = useState(false);

  const term = fold(search.trim());
  const all = (doctors.data ?? []).map(({ doctor, slots }) => ({ doctor, slots: stillFree(slots, now) }));
  const specialties = [...new Set(all.map(({ doctor }) => doctor.specialty))];
  const near = sortByDistance(
    all.filter(({ doctor }) => (!spec || doctor.specialty === spec) && fold(`${doctor.name} ${doctor.specialty} ${doctor.clinic}`).includes(term)),
    coords, ({ doctor }) => doctor,
  );
  const list = soonest ? [...near].sort((a, b) => (a.slots[0] ?? Infinity) - (b.slots[0] ?? Infinity)) : near;
  const mine = spec || term ? [] : list.filter(({ doctor }) => favorites?.has(doctor.id));
  const rest = list.filter((item) => !mine.includes(item));
  const reset = () => {
    setSpec(null);
    setSearch('');
  };
  const rows = (items: Listed[]) => (
    <Group>
      {items.map(({ doctor, slots }) => <DoctorRow key={doctor.id} doctor={doctor} slots={slots} km={distanceKm(coords, doctor)} today={startOfDay(now)} />)}
    </Group>
  );

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Mjekët" />
      <SearchField value={search} onChangeText={setSearch} label="Emri ose specializimi" autoCapitalize="none" />
      {specialties.length > 1 ? (
        <FilterBar accessibilityLabel="Specializimi">
          <FilterButton label="Të gjithë" active={!spec} onPress={() => setSpec(null)} />
          {specialties.map((name) => <FilterButton key={name} label={name} active={spec === name} onPress={() => setSpec(name)} />)}
        </FilterBar>
      ) : null}
      {doctors.data && (doctors.error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      {!doctors.data ? (
        doctors.error ? <ErrorState title="Mjekët nuk u ngarkuan" text={doctors.failure?.message} onRetry={() => void doctors.retry()} /> : <LoadingRows leading="avatar" />
      ) : !list.length ? (
        term || spec ? (
          <EmptyState tone="blue" title="Nuk u gjet asnjë mjek" text="Provo një emër tjetër, ose shiko të gjithë mjekët." actionLabel="Shfaq të gjithë" onAction={reset} />
        ) : (
          <EmptyState tone="blue" title="Ende s'ka mjekë në listë" text="Shfaqen këtu sapo të miratohen." actionLabel="Rifresko" onAction={onRefresh} />
        )
      ) : (
        <>
          {mine.length ? <Section title="Mjekët e tu" style={styles.first}>{rows(mine)}</Section> : null}
          {rest.length ? (
            <Section style={mine.length ? undefined : styles.first} title={mine.length ? 'Të tjerët' : soonest ? 'Më shpejt' : 'Më afër'} right={list.length > 1 ? (
              <Button label={soonest ? 'Rendit sipas largësisë' : 'Rendit sipas orës'} variant="text" tone="blue" size="small" onPress={() => setSoonest(!soonest)} />
            ) : undefined}>
              {rows(rest)}
            </Section>
          ) : null}
          <LocationNote />
        </>
      )}
    </Screen>
  );
}

function DoctorRow({ doctor, slots, km, today }: { doctor: DoctorListing; slots: number[]; km: number; today: number }) {
  const openAccountScreen = useAccountScreen();
  const open = () => router.push({ pathname: '/patient/doctor/[id]', params: { id: doctor.id } });
  const price = priceLabel(doctor);
  // With larger text three hours and the "+5" no longer fit on one line.
  const shown = useWindowDimensions().fontScale > 1.15 ? SHOWN - 1 : SHOWN;
  return (
    <Row leading={<Avatar name={doctor.name} />} title={doctor.name} chevron onPress={open}
      meta={[doctor.specialty, [distanceLabel(km), price && inSentence(price)].filter(Boolean).join(', ')]}
      onLongPress={Platform.OS === 'web' ? undefined : () => showActions(doctor.name, [
        { label: 'Telefono', onPress: () => call(doctor.phone) },
        { label: 'Rruga', onPress: () => directions(doctor.clinic, doctor.address) },
      ])}
      footer={slots.length ? (
        <SlotRow label={dayWord(slots[0], today)} of={doctor.name} slots={slots.slice(0, shown).map((t) => ({ key: t, label: hhmm(t) }))}
          onSelect={(start) => openAccountScreen('book', { pathname: '/patient/book', params: { doctorId: doctor.id, start: String(start) } })}
          more={slots.length > shown ? slots.length - shown : undefined} onMore={open} />
      ) : <View><Meta>Këtë javë s&rsquo;ka orë të lirë</Meta></View>} />
  );
}

const styles = StyleSheet.create({
  // Right under the filters.
  first: { marginTop: 0 },
});
