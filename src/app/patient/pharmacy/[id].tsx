// One pharmacy for a patient: is it open, how to reach it, and what it has now.
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin, useAccountScreen } from '@/auth/gate';
import { openMedicinePage } from '@/components/patient/focus';
import { Offline, PageHeader, StockWords } from '@/components/patient/parts';
import { pharmacyNow } from '@/components/patient/words';
import {
  Button, ButtonPair, distanceLabel, EmptyState, ErrorState, FormIcon, formLabel, Group, LoadingRows, Meta, Notice, Row, Screen,
  SearchField, Section, StatusText, Title, ValueRow,
} from '@/components/ui';
import { getPharmacy, listPharmacyAvailability, setFavorite, type Medicine } from '@/data/api';
import { useFavoritePharmacies } from '@/lib/favorites';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { call, directions } from '@/lib/native';
import { useMutation, useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { space } from '@/theme';

/** A pharmacy can have hundreds. More than this is found by name. */
const SHOWN = 12;
const SHOWN_IN_SEARCH = 40;

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const matches = (medicine: Medicine, words: string) =>
  [`${medicine.name} ${medicine.strength}`, ...medicine.aliases, ...(medicine.substances ?? [])].some((text) => fold(text).includes(words));

export default function PharmacyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PharmacyPage key={id} id={id} />;
}

function PharmacyPage({ id }: { id: string }) {
  const { coords } = useLocation();
  const now = useNow();
  const page = useQuery(() => getPharmacy(id), [id]);
  const stock = useQuery(() => listPharmacyAvailability(id), [id]);
  const { refreshing, onRefresh } = useRefresh(() => Promise.all([page.refresh(), stock.refresh()]));
  const pharmacy = page.data;

  if (!pharmacy) {
    return (
      <Screen refreshing={refreshing} onRefresh={onRefresh}>
        <PageHeader />
        {pharmacy === null ? (
          <EmptyState title="Barnatorja nuk u gjet" text="Mund të mos jetë më në Mjeku." actionLabel="Kërko një bar" onAction={() => router.replace('/patient')} />
        ) : page.failure ? <ErrorState text={page.failure.message} onRetry={onRefresh} busy={refreshing} /> : <LoadingRows />}
      </Screen>
    );
  }

  const { open, hours, opens } = pharmacyNow(pharmacy, now);
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} avoidKeyboard>
      <PageHeader />
      <View style={styles.heading}>
        <Title>{pharmacy.name}</Title>
        <StatusText tone={open ? 'ok' : 'neutral'} icon={null}
          label={open ? hours.charAt(0).toUpperCase() + hours.slice(1) : `Mbyllur. ${opens}`} />
        <Meta>{`${pharmacy.address}, ${distanceLabel(distanceKm(coords, pharmacy))}`}</Meta>
      </View>
      <Offline failed={!!page.failure || !!(stock.failure && stock.data)} onRetry={onRefresh} />
      <ButtonPair>
        <Button label="Telefono" variant="tonal" icon={{ ios: 'phone', md: 'call' }} accessibilityLabel={`Telefono ${pharmacy.name}`} onPress={() => call(pharmacy.phone)} />
        <Button label="Rruga" variant="tonal" icon={{ ios: 'arrow.triangle.turn.up.right.diamond', md: 'directions' }}
          accessibilityLabel={`Rruga te ${pharmacy.name}`} onPress={() => directions(pharmacy.name, pharmacy.address)} />
      </ButtonPair>
      <Group>
        <ValueRow label="Orari" value={pharmacy.hours === '24 orë' ? '24 orë' : pharmacy.hours.replace('–', ' deri ')} />
        {pharmacy.onDuty ? <ValueRow label="Kujdestare" value="Tani, edhe jashtë orarit" /> : null}
        <ValueRow label="Telefoni" value={pharmacy.phone} />
        <Favorite id={id} />
      </Group>
      <Section title="Barnat që i ka tani">
        {!stock.data ? (
          stock.failure ? <ErrorState text={stock.failure.message} onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="thumb" />
        ) : !stock.data.length ? (
          <Meta>{"Kjo barnatore s'ka shënuar barna këtu. Telefoni për të pyetur."}</Meta>
        ) : <Medicines pharmacyId={id} lines={stock.data} open={open} />}
      </Section>
    </Screen>
  );
}

function Medicines({ pharmacyId, lines, open }: {
  pharmacyId: string;
  lines: { medicine: Medicine; qty: number }[];
  open: boolean;
}) {
  const openAccountScreen = useAccountScreen();
  const [query, setQuery] = useState('');
  const words = fold(useDeferredValue(query).trim());
  const found = words ? lines.filter(({ medicine }) => matches(medicine, words)) : lines;
  const shown = found.slice(0, words ? SHOWN_IN_SEARCH : SHOWN);
  return (
    <>
      {lines.length > SHOWN ? (
        <View style={styles.search}><SearchField value={query} onChangeText={setQuery} label="A e ka këtë bar?" autoCapitalize="none" /></View>
      ) : null}
      {found.length ? (
        <Group>
          {shown.map(({ medicine, qty }) => {
            const name = `${medicine.name} ${medicine.strength}`;
            return (
              <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={name} meta={formLabel(medicine.form)} status={<StockWords qty={qty} />}
                onPress={() => openMedicinePage(medicine.id)}
                action={open ? (
                  <Button label="Rezervo" variant="soft" size="small" accessibilityLabel={`Rezervo ${name}`}
                    onPress={() => openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: medicine.id, pharmacyId } })} />
                ) : undefined} />
            );
          })}
        </Group>
      ) : <EmptyState title={`S'e ka “${query.trim()}”`} text="Shiko cila barnatore tjetër e ka." actionLabel="Kërko kudo" onAction={() => router.dismissTo('/patient')} />}
      {found.length > shown.length ? <Meta style={styles.more}>{`Edhe ${found.length - shown.length} të tjera. Shkruaj emrin për t'i gjetur.`}</Meta> : null}
    </>
  );
}

function Favorite({ id }: { id: string }) {
  const signedIn = !!usePatient();
  const { pharmacies, loaded } = useFavoritePharmacies();
  const { run, pending, failure } = useMutation(setFavorite);
  const on = pharmacies.some((pharmacy) => pharmacy.id === id);
  const toggle = async () => {
    if (!signedIn) {
      openLogin('favorite');
      return;
    }
    if ((await run('pharmacy', id, !on)).ok) haptic.light();
  };
  return (
    <>
      <Row title={on ? 'Te barnatoret e mia' : 'Shtoje te barnatoret e mia'} meta={on ? 'Prek për ta hequr' : 'E gjen shpejt te “Të miat”'}
        busy={pending} disabled={!loaded} onPress={() => void toggle()}
        trailing={on ? <StatusText tone="ok" label="Shtuar" /> : undefined} />
      {failure ? <Notice tone="error" text="Nuk u ruajt. Provo përsëri." /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 2, marginBottom: space[8] },
  search: { marginVertical: space[8] },
  more: { marginTop: space[12] },
});
