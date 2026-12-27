import { router, useIsFocused, type Href } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { Keyboard, Platform, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openStatus } from '@/components/hours';
import { NewsList, openNews, pickMedia } from '@/components/NewsCards';
import { NotificationsButton } from '@/components/NotificationsButton';
import { SaveButton } from '@/components/SaveButton';
import { ReservationStatusText } from '@/components/status';
import {
  Body, Button, distanceLabel, EmptyState, ErrorState, FormIcon, formLabel, Group, LoadingRows, Meta, Notice, NowBlock, Row,
  rxLabel, Screen, SearchField, Section, shortPharmacy, StatusText, ticketState, Title, TopBar,
} from '@/components/ui';
import {
  addRecentSearch, getMedicine, listOnDutyPharmacies, listPatientAppointments, listPatientRequests, listPatientReservations,
  listRecentSearches, pharmaciesWithMedicine, searchMedicines, startOfDay,
  type AppointmentDetail, type Medicine, type PatientRequest, type Pharmacy, type ReservationDetail,
} from '@/data/api';
import { useNews } from '@/data/useNews';
import { hhmm, timeLeft } from '@/lib/format';
import { distanceKm, sortByDistance, type Coords } from '@/lib/location';
import { call, directions } from '@/lib/native';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { openLocationSettings, requestLocation, useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

/** Shown until the person has searched or saved something. By name, because ids differ between the demo and every database. */
const POPULAR = ['Paracetamol', 'Ibuprofen', 'Aspirin'];
const ROWS = 3;

const openTicket = (id: string) => router.push({ pathname: '/patient/reservation/[id]', params: { id } });
const boxes = (n: number) => (n === 0 ? "asnjë barnatore s'e ka tani" : n === 1 ? '1 barnatore e ka' : `${n} barnatore e kanë`);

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

  const open = (mine.data?.reservations ?? []).filter((r) => {
    const state = ticketState(r, now);
    return state === 'waiting' || state === 'ready' || state === 'last';
  });
  const focus = mine.data ? findFocus(open, mine.data.requests, mine.data.appointments, now) : undefined;
  const waiting = open.filter((r) => focus?.kind !== 'ready' || r.id !== focus.reservation.id);
  const term = query.trim();

  const openMedicine = (medicine: Medicine) => {
    markHintSeen();
    Keyboard.dismiss();
    // Only a convenience: a guest in Supabase mode has no list, and that is fine.
    addRecentSearch(medicine.name).catch(() => undefined);
    router.push({ pathname: '/patient/medicine-info', params: { id: medicine.id } });
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}
      bar={<PlaceBar open={placeOpen} onToggle={() => setPlaceOpen((was) => !was)} />}
      block={focus && !term ? <FocusBlock focus={focus} coords={coords} now={now} /> : null}>
      {focus ? null : <Title>Çfarë bari po kërkon?</Title>}
      {placeOpen ? <PlaceNote onClose={() => setPlaceOpen(false)} /> : null}
      <SearchField value={query} onChangeText={setQuery} autoCapitalize="none" label={focus ? 'Cilin bar po kërkon?' : 'Emri i barit, p.sh. Ventolin'} />
      {term ? <SearchResults key={term} term={term} onClear={() => setQuery('')} onOpen={openMedicine} /> : (
        <>
          {mine.error && !mine.data ? (
            <Notice tone="error" text="Rezervimet e tua nuk u ngarkuan." actionLabel="Provo përsëri" onAction={() => void mine.refresh()} />
          ) : null}
          {focus ? null : <FirstTime />}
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
  const text = first ? 'Mjeku e përdor vendndodhjen vetëm kur e ke hapur, për të treguar sa larg është çdo barnatore.'
    : !blocked ? "Telefoni s'na dha vendndodhjen. Distancat maten nga qendra e Mitrovicës."
    : `Vendndodhja është e fikur për Mjekun. Distancat maten nga qendra e Mitrovicës.${web ? ' Lejoje te cilësimet e shfletuesit.' : ''}`;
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

// ---------- what to do now ----------

type Focus =
  | { kind: 'ready'; reservation: ReservationDetail }
  | { kind: 'reply'; request: PatientRequest }
  | { kind: 'visit'; visit: AppointmentDetail };

/** A medicine to pick up, then an answer to a question, then today's appointment. At most one, and often none. */
function findFocus(open: ReservationDetail[], requests: PatientRequest[], visits: AppointmentDetail[], now: number): Focus | undefined {
  const [ready] = open.filter((r) => r.status === 'confirmed').sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity));
  if (ready) return { kind: 'ready', reservation: ready };
  // Once it is reserved, the answer has done its job.
  const request = requests.find((q) => q.status === 'open' && q.haveIt.length > 0 && !open.some((r) => r.medId === q.medId));
  if (request) return { kind: 'reply', request };
  const today = startOfDay(now);
  const [visit] = visits
    .filter((a) => a.status === 'booked' && startOfDay(a.start) === today && a.start + (a.minutes ?? 30) * 60_000 > now)
    .sort((a, b) => a.start - b.start);
  return visit ? { kind: 'visit', visit } : undefined;
}

function FocusBlock({ focus, coords, now }: { focus: Focus; coords: Coords; now: number }) {
  if (focus.kind === 'ready') {
    const { id, medicine, pharmacy, expiresAt } = focus.reservation;
    const last = ticketState(focus.reservation, now) === 'last';
    return (
      <NowBlock title="Bari yt është gati" form={medicine.form}
        lines={[
          `${medicine.name} ${medicine.strength}`,
          `${pharmacy.name}, ${distanceLabel(distanceKm(coords, pharmacy))}`,
          expiresAt ? `Merre deri në ${hhmm(expiresAt)}${last ? `, edhe ${timeLeft(expiresAt - now)}` : ''}` : null,
        ]}
        action={{ label: 'Trego kodin', onPress: () => openTicket(id) }} />
    );
  }
  if (focus.kind === 'reply') {
    const { medicine, haveIt } = focus.request;
    const hoursOf = (pharmacy: Pharmacy) => openStatus(pharmacy.hours, new Date(now), pharmacy.onDuty);
    // The nearest one that is open now: a closed one takes no reservations.
    const near = sortByDistance(haveIt, coords, (pharmacy) => pharmacy);
    const nearest = near.find((pharmacy) => hoursOf(pharmacy).open) ?? near[0];
    return (
      <NowBlock title={haveIt.length === 1 ? `${nearest.name} e\u00a0ka` : `${haveIt.length} barnatore e\u00a0kanë`} form={medicine.form}
        lines={[
          `${medicine.name} ${medicine.strength}`,
          `${haveIt.length === 1 ? '' : `Më e afërta: ${nearest.name}, `}${distanceLabel(distanceKm(coords, nearest))}, ${hoursOf(nearest).label}`,
        ]}
        action={{
          label: `Rezervo te ${shortPharmacy(nearest.name)}`,
          onPress: () => router.push({ pathname: '/patient/reserve', params: { medId: medicine.id, pharmacyId: nearest.id } }),
        }} />
    );
  }
  const { start, doctor } = focus.visit;
  return (
    <NowBlock title={start <= now ? 'Termini yt është tani' : `Termini në ${hhmm(start)}`}
      lines={[`${doctor.name}, ${doctor.specialty.toLowerCase()}`, `${doctor.clinic}, ${distanceLabel(distanceKm(coords, doctor))}`]}
      action={{ label: 'Rruga', icon: { ios: 'arrow.triangle.turn.up.right.diamond', md: 'directions' }, onPress: () => directions(doctor.clinic, doctor.address) }}
      secondary={{ label: 'Telefono', icon: { ios: 'phone', md: 'call' }, onPress: () => call(doctor.phone) }} />
  );
}

// ---------- search ----------

function SearchResults({ term, onClear, onOpen }: { term: string; onClear: () => void; onOpen: (medicine: Medicine) => void }) {
  const { data, error, refresh } = useQuery(() => searchMedicines(term), [term]);
  const saved = useSavedMedicines();
  if (!data) return error ? <ErrorState onRetry={() => void refresh()} /> : <LoadingRows leading="thumb" />;
  if (!data.length) {
    return (
      <EmptyState title={`Nuk e gjetëm “${term}”`} text="Shkruaje emrin si në kuti, ose emrin e substancës, p.sh. paracetamol."
        actionLabel="Pastro kërkimin" onAction={onClear} />
    );
  }
  return (
    <Group>
      {data.map((medicine) => (
        <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`}
          meta={`${formLabel(medicine.form)}, ${rxLabel(medicine).toLowerCase()}`}
          status={medicine.pharmacyCount
            ? <StatusText tone="ok" icon={null} label={boxes(medicine.pharmacyCount)} />
            : <StatusText tone="neutral" label="S'ka tani, pyeti barnatoret" />}
          onPress={() => onOpen(medicine)}
          action={<SaveButton medId={medicine.id} name={medicine.name} saved={saved.ids.has(medicine.id)} />} />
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
  const { data, error, refresh } = useQuery(async () => {
    const list = async (ids: string[]): Promise<Listed[]> => (await Promise.all(ids.map(async (id) => {
      const [medicine, found] = await Promise.all([getMedicine(id).catch(() => null), pharmaciesWithMedicine(id).catch(() => [])]);
      return medicine ? [{ medicine, count: found.length }] : [];
    }))).flat();
    // The best match for each name, not the whole catalogue of thousands.
    const byName = async (names: string[]): Promise<Listed[]> => (await Promise.all(names.map(async (name) => {
      const hits = await searchMedicines(name);
      const hit = hits.find((medicine) => medicine.name === name) ?? hits[0];
      return hit ? [{ medicine: hit, count: hit.pharmacyCount }] : [];
    }))).flat();
    const names = await listRecentSearches().catch(() => []);
    const [mine, recent] = await Promise.all([list(savedIds), byName(names.slice(0, ROWS))]);
    return { mine, recent, common: mine.length || recent.length ? [] : await byName(POPULAR) };
  }, [savedIds.join()]);

  if (!data) return error ? <ErrorState title="Barnat nuk u ngarkuan" onRetry={() => void refresh()} /> : <Section title="Barnat"><LoadingRows count={ROWS} leading="thumb" /></Section>;
  const fresh = data.recent.filter(({ medicine }) => !data.mine.some((item) => item.medicine.id === medicine.id));
  return (
    <>
      <MedicineList title="Kërkuar së fundi" items={fresh} onOpen={onOpen} />
      <MedicineList title="Të ruajturat" items={data.mine} onOpen={onOpen} all={saved.items.length > ROWS ? '/patient/mine' : undefined} />
      <MedicineList title="Kërkohen shpesh" items={data.common} onOpen={onOpen} />
    </>
  );
}

function MedicineList({ title, items, onOpen, all }: { title: string; items: Listed[]; onOpen: (medicine: Medicine) => void; all?: Href }) {
  if (!items.length) return null;
  return (
    <Section title={title} right={all ? <Button label="Të gjitha" variant="text" size="small" onPress={() => router.navigate(all)} /> : undefined}>
      <Group>
        {items.map(({ medicine, count }) => (
          <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`}
            meta={`${formLabel(medicine.form)}, ${boxes(count)}`} chevron onPress={() => onOpen(medicine)} />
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
    <Row title={pharmacy.name} accessibilityHint="Hap rrugën" onPress={() => directions(pharmacy.name, pharmacy.address)}
      meta={[pharmacy.address, `${distanceLabel(distanceKm(coords, pharmacy))}, ${openStatus(pharmacy.hours, new Date(now), pharmacy.onDuty).label}`]}
      action={<Button label="Telefono" variant="soft" size="small" icon={{ ios: 'phone', md: 'call' }}
        accessibilityLabel={`Telefono ${pharmacy.name}`} onPress={() => call(pharmacy.phone)} />} />
  );
}

function News({ now }: { now: number }) {
  const focused = useIsFocused();
  const { items, updatedAt, loading, refresh } = useNews(focused);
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
        <Notice tone="info" text="Lajmet nuk u ngarkuan. Kontrollo internetin." actionLabel="Provo përsëri" onAction={refresh} />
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
