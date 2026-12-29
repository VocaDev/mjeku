import { router, useIsFocused } from 'expo-router';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Keyboard, Platform, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { NewsList, openNews, pickMedia } from '@/components/NewsCards';
import { NotificationsButton } from '@/components/NotificationsButton';
import { findFocus, FocusBlock, openMedicinePage, openReservations, openTicket } from '@/components/patient/focus';
import { Offline, WhoHasIt } from '@/components/patient/parts';
import { pharmaciesHaveIt, pharmacyLine } from '@/components/patient/words';
import { Scanner } from '@/components/Scanner';
import { ReservationStatusText } from '@/components/status';
import {
  Body, Button, EmptyState, ErrorState, FormIcon, formLabel, Group, Icon, LoadingRows, Meta, Notice, Row, rxLabel, Screen, SearchField,
  Section, Title, TopBar,
} from '@/components/ui';
import {
  addRecentSearch, clearRecentSearches, findMedicineByBarcode, getMedicine, listOnDutyPharmacies, listPatientAppointments,
  listPatientRequests, listPatientReservations, listRecentSearches, pharmaciesWithMedicine, searchMedicines, suggestMedicines,
  type Medicine, type Pharmacy, type ReservationDetail,
} from '@/data/api';
import { useNews } from '@/data/useNews';
import { attempt } from '@/lib/errors';
import { sortByDistance, type Coords } from '@/lib/location';
import { call } from '@/lib/native';
import { useSavedMedicines } from '@/lib/saved';
import { useMutation, useQuery } from '@/lib/useApi';
import { openLocationSettings, requestLocation, useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

/** Shown until the person has searched or saved something. By name, because ids differ between the demo and every database. */
const POPULAR = ['Paracetamol', 'Ibuprofen', 'Aspirin'];
const ROWS = 3;

/** Kept with the strength: Euthyrox 50 and Euthyrox 100 are not the same medicine. The search knows only the name. */
const recentText = ({ name, strength }: Medicine) => (strength ? `${name}, ${strength}` : name);

export default function PatientHome() {
  const patientId = usePatient()?.id;
  // A new account starts with a clean screen: no search text and no list of the previous one.
  return <Home key={patientId ?? 'guest'} patientId={patientId} />;
}

function Home({ patientId }: { patientId?: string }) {
  const now = useNow(15_000);
  const { coords } = useLocation();
  const [query, setQuery] = useState('');
  const [placeOpen, setPlaceOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const mine = useQuery(async () => {
    if (!patientId) return { reservations: [], requests: [], appointments: [] };
    const [reservations, requests, appointments] = await Promise.all([
      listPatientReservations(patientId), listPatientRequests(patientId), listPatientAppointments(patientId),
    ]);
    return { reservations, requests, appointments };
  }, [patientId]);
  const { refreshing, onRefresh } = useRefresh(mine.refresh);

  // Reserving ends the search: the home then shows the new reservation, not the old results.
  const reserved = mine.data?.reservations.length;
  const [reservedBefore, setReservedBefore] = useState(reserved);
  if (reserved !== reservedBefore) {
    setReservedBefore(reserved);
    if (reserved && reservedBefore !== undefined && reserved > reservedBefore) setQuery('');
  }

  const open = openReservations(mine.data?.reservations ?? [], now);
  const focus = mine.data ? findFocus(open, mine.data.requests, mine.data.appointments, now) : undefined;
  const waiting = open.filter((r) => focus?.kind !== 'ready' || r.id !== focus.reservation.id);
  const term = query.trim();

  const openMedicine = (medicine: Medicine) => {
    markHintSeen();
    Keyboard.dismiss();
    // Only a convenience: a guest in Supabase mode has no list, and that is fine.
    addRecentSearch(recentText(medicine)).catch(() => undefined);
    openMedicinePage(medicine.id);
  };

  /** A sentence back means the scanner stays open and says it. */
  const scanned = async (barcode: string) => {
    const found = await attempt(() => findMedicineByBarcode(barcode));
    if (!found.ok) return found.message;
    if (!found.value) return 'Këtë barkod nuk e kemi ende. Kërkoje barin me emër.';
    setScanning(false);
    openMedicine(found.value);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}
      bar={<PlaceBar open={placeOpen} onToggle={() => setPlaceOpen((was) => !was)} />}
      block={focus && !term ? <FocusBlock focus={focus} coords={coords} now={now} /> : null}>
      {focus ? null : <Title>Çfarë bari po kërkon?</Title>}
      {placeOpen ? <PlaceNote onClose={() => setPlaceOpen(false)} /> : null}
      <SearchField value={query} onChangeText={setQuery} autoCapitalize="none"
        label={focus ? 'Cilin bar po kërkon?' : 'Emri i barit, p.sh. Ventolin'} shortLabel={focus ? 'Kërko një bar' : 'Emri i barit'} onScan={() => setScanning(true)} />
      {scanning ? <Scanner mode="barcode" onScan={scanned} onClose={() => setScanning(false)} /> : null}
      <Offline failed={!!mine.error && !!mine.data} onRetry={onRefresh} />
      {term ? <SearchResults key={term} term={term} onSearch={setQuery} onOpen={openMedicine} /> : (
        <>
          {mine.error && !mine.data ? (
            <Notice tone="error" text="Rezervimet e tua nuk u ngarkuan." actionLabel="Provo përsëri" onAction={() => void mine.refresh()} />
          ) : null}
          {focus || patientId ? null : <FirstTime />}
          <Waiting reservations={waiting} />
          <Medicines onOpen={openMedicine} />
          <OnDuty coords={coords} now={now} />
          <News now={now} />
        </>
      )}
    </Screen>
  );
}

// ---------- the place ----------

function PlaceBar({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { source, status } = useLocation();
  const known = source === 'device' || status === 'checking';
  return (
    <TopBar title={source === 'device' ? 'Afër teje' : 'Mitrovicë, qendër'} right={<NotificationsButton />} expanded={open}
      accessibilityLabel={known ? undefined : 'Distancat maten nga qendra e Mitrovicës. Ndrysho'} onPress={known ? undefined : onToggle} />
  );
}

/** Says why the app wants the position before the system asks. */
function PlaceNote({ onClose }: { onClose: () => void }) {
  const { status, canAskAgain } = useLocation();
  if (status === 'granted' || status === 'checking') return null;
  const first = status === 'undetermined';
  const blocked = status === 'denied' && !canAskAgain;
  const web = Platform.OS === 'web';
  const text = first ? 'Aplikacioni e përdor vendndodhjen vetëm kur e ke hapur, për të treguar sa larg është çdo barnatore.'
    : !blocked ? "Telefoni s'na dha vendndodhjen. Distancat maten nga qendra e Mitrovicës."
    : `Vendndodhja është e fikur për aplikacionin. Distancat maten nga qendra e Mitrovicës.${web ? ' Lejoje te cilësimet e shfletuesit.' : ''}`;
  return (
    <View style={{ gap: 12, paddingTop: 10 }}>
      <Body>{text}</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {blocked && web ? null : (
          <Button label={first ? 'Lejo vendndodhjen' : blocked ? 'Hap Cilësimet' : 'Provo përsëri'} variant="soft" size="small"
            onPress={blocked ? openLocationSettings : () => void requestLocation()} />
        )}
        <Button label="Jo tani" variant="text" tone="neutral" size="small" onPress={onClose} />
      </View>
    </View>
  );
}

// ---------- search ----------

function SearchResults({ term, onSearch, onOpen }: { term: string; onSearch: (text: string) => void; onOpen: (medicine: Medicine) => void }) {
  const { data, error, refresh } = useQuery(async () => {
    const found = await searchMedicines(term);
    // Only a help after a typo: without it the page still says that nothing was found.
    return { found, names: found.length ? [] : await suggestMedicines(term).catch(() => []) };
  }, [term]);
  if (!data) return error ? <ErrorState onRetry={() => void refresh()} /> : <LoadingRows leading="thumb" />;
  if (data.names.length) {
    return (
      <Section title="Mos deshe…" footnote={`“${term}” nuk është te barnat.`}>
        <Group>
          {data.names.map((name) => (
            <Row key={name} leading={<Icon ios="magnifyingglass" md="search" size={24} />} title={name} chevron accessibilityLabel={`Kërko ${name}`} onPress={() => onSearch(name)} />
          ))}
        </Group>
      </Section>
    );
  }
  if (!data.found.length) {
    return (
      <EmptyState title={`Nuk e gjetëm “${term}”`} text="Shkruaje emrin si në kuti, ose emrin e substancës, p.sh. paracetamol."
        actionLabel="Pastro kërkimin" onAction={() => onSearch('')} />
    );
  }
  return (
    <Group>
      {data.found.map((medicine) => (
        <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`}
          meta={`${formLabel(medicine.form)}, ${rxLabel(medicine).toLowerCase()}`}
          status={<WhoHasIt count={medicine.pharmacyCount} />}
          chevron onPress={() => onOpen(medicine)} />
      ))}
    </Group>
  );
}

// ---------- the quiet part ----------

function Waiting({ reservations }: { reservations: ReservationDetail[] }) {
  if (!reservations.length) return null;
  return (
    <Section title={reservations.length === 1 ? 'Rezervimi yt' : 'Rezervimet e tua'}>
      <Group>
        {reservations.map((r) => (
          <Row key={r.id} leading={<FormIcon form={r.medicine.form} />} title={`${r.medicine.name} ${r.medicine.strength}`} meta={r.pharmacy.name}
            status={<ReservationStatusText status={r.status} />} chevron onPress={() => openTicket(r.id)} />
        ))}
      </Group>
    </Section>
  );
}

type Listed = { medicine: Medicine; count: number };

/** What this person looks for: saved and recent medicines, or the common ones for somebody new. */
function Medicines({ onOpen }: { onOpen: (medicine: Medicine) => void }) {
  const saved = useSavedMedicines();
  const savedIds = saved.items.slice(0, ROWS).map((item) => item.medId);
  const clear = useMutation(clearRecentSearches);
  const { data, error, refresh } = useQuery(async () => {
    const list = async (ids: string[]): Promise<Listed[]> => (await Promise.all(ids.map(async (id) => {
      const [medicine, found] = await Promise.all([getMedicine(id).catch(() => null), pharmaciesWithMedicine(id).catch(() => [])]);
      return medicine ? [{ medicine, count: found.length }] : [];
    }))).flat();
    // The best match for each name, not the whole catalogue of thousands.
    const byName = async (texts: string[]): Promise<Listed[]> => (await Promise.all(texts.map(async (text) => {
      const [name] = text.split(', ');
      const hits = await searchMedicines(name);
      const hit = hits.find((medicine) => recentText(medicine) === text) ?? hits.find((medicine) => medicine.name === name) ?? hits[0];
      return hit ? [{ medicine: hit, count: hit.pharmacyCount }] : [];
    }))).flat();
    const names = await listRecentSearches().catch(() => []);
    const [mine, recent] = await Promise.all([list(savedIds), byName(names.slice(0, ROWS))]);
    return { mine, recent, common: mine.length || recent.length ? [] : await byName(POPULAR) };
  }, [savedIds.join()]);

  if (!data) return error ? <ErrorState title="Barnat nuk u ngarkuan" onRetry={() => void refresh()} /> : <Section title="Barnat"><LoadingRows count={ROWS} leading="thumb" /></Section>;
  const clearFailed = clear.failure ? <Notice tone="error" text="Kërkimet nuk u fshinë. Provo përsëri." /> : null;
  const fresh = data.recent.filter(({ medicine }) => !data.mine.some((item) => item.medicine.id === medicine.id));
  return (
    <>
      <MedicineList title="Kërkuar së fundi" items={fresh} onOpen={onOpen}
        right={<Button label="Pastro" variant="text" tone="neutral" size="small" accessibilityLabel="Pastro kërkimet e fundit" busy={clear.pending} onPress={() => void clear.run()} />} />
      {clearFailed}
      <MedicineList title="Barnat e mia" items={data.mine} onOpen={onOpen}
        right={saved.items.length > ROWS ? <Button label="Të gjitha" variant="text" size="small" onPress={() => router.navigate('/patient/mine')} /> : undefined} />
      <MedicineList title="Kërkohen shpesh" items={data.common} onOpen={onOpen} />
    </>
  );
}

function MedicineList({ title, items, onOpen, right }: { title: string; items: Listed[]; onOpen: (medicine: Medicine) => void; right?: ReactNode }) {
  if (!items.length) return null;
  return (
    <Section title={title} right={right}>
      <Group>
        {items.map(({ medicine, count }) => (
          <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`}
            meta={count ? `${formLabel(medicine.form)}, ${pharmaciesHaveIt(count)}` : formLabel(medicine.form)}
            status={count ? undefined : <WhoHasIt count={0} />} chevron onPress={() => onOpen(medicine)} />
        ))}
      </Group>
    </Section>
  );
}

function OnDuty({ coords, now }: { coords: Coords; now: number }) {
  const { data, error, refresh } = useQuery(listOnDutyPharmacies, []);
  return (
    <Section title="Kujdestare tani">
      {!data ? (
        error ? <ErrorState onRetry={() => void refresh()} /> : <LoadingRows count={2} />
      ) : data.length ? (
        <Group>
          {sortByDistance(data, coords, (pharmacy) => pharmacy).map((pharmacy) => <DutyRow key={pharmacy.id} pharmacy={pharmacy} coords={coords} now={now} />)}
        </Group>
      ) : <Meta>Asnjë barnatore kujdestare në listë për momentin.</Meta>}
    </Section>
  );
}

function DutyRow({ pharmacy, coords, now }: { pharmacy: Pharmacy; coords: Coords; now: number }) {
  return (
    <Row title={pharmacy.name} onPress={() => router.push({ pathname: '/patient/pharmacy/[id]', params: { id: pharmacy.id } })}
      meta={[pharmacy.address, pharmacyLine(pharmacy, coords, now)]}
      action={<Button label="Telefono" variant="soft" size="small" icon={{ ios: 'phone', md: 'call' }}
        accessibilityLabel={`Telefono ${pharmacy.name}`} onPress={() => call(pharmacy.phone)} />} />
  );
}

function News({ now }: { now: number }) {
  const focused = useIsFocused();
  const { items, updatedAt, problem, loading, refresh } = useNews(focused);
  const [failed, setFailed] = useState(false);
  const stories = pickMedia(items, ROWS);
  return (
    <Section title="Nga lajmet" right={<Button label="Të gjitha" variant="text" size="small" accessibilityLabel="Të gjitha lajmet"
      onPress={() => router.push('/patient/(tabs)/(home)/news')} />}>
      {stories.length ? (
        <NewsList items={stories} now={now} onOpen={(item) => {
          setFailed(false);
          openNews(item).catch(() => setFailed(true));
        }} />
      ) : loading || !updatedAt ? <LoadingRows count={2} /> : (
        <Notice tone="info" text={problem === 'sources' ? 'Lajmet nuk u ngarkuan. Faqet e lajmeve nuk po përgjigjen.' : 'Lajmet nuk u ngarkuan. Kontrollo internetin.'} actionLabel="Provo përsëri" onAction={refresh} />
      )}
      {failed ? <Notice tone="error" text="Lajmi nuk u hap. Provo përsëri." /> : null}
    </Section>
  );
}

// ---------- the first visit ----------

const HINT_KEY = 'mjeku:patient-home-hint-seen';
const hintListeners = new Set<() => void>();
let hintSeen = false;

function subscribeToHint(listener: () => void) {
  hintListeners.add(listener);
  return () => { hintListeners.delete(listener); };
}

function getHintSeen() {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(HINT_KEY) === '1') return true;
    } catch {
      // Storage can be disabled in the browser.
    }
  }
  return hintSeen;
}

function markHintSeen() {
  hintSeen = true;
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(HINT_KEY, '1');
    } catch {
      // The hint is still dismissed for this app run.
    }
  }
  hintListeners.forEach((listener) => listener());
}

function FirstTime() {
  const seen = useSyncExternalStore(subscribeToHint, getHintSeen, () => false);
  if (seen) return null;
  return (
    <Notice tone="info" onClose={markHintSeen}
      text="Gjeje barin, rezervoje dhe merre me kod brenda 2 orëve. Për të kërkuar nuk të duhet llogari." />
  );
}
