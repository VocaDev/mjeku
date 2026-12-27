import { router, useIsFocused } from 'expo-router';
import { Fragment, useState, useSyncExternalStore } from 'react';
import { Keyboard, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LargeTitle } from '@/components/nav';
import { usePatient } from '@/auth/AuthContext';
import { openStatus } from '@/components/hours';
import { LocationNote } from '@/components/LocationNote';
import { SaveButton } from '@/components/SaveButton';
import { SavedChips } from '@/components/SavedMedicines';
import { NewsHero, NewsList, openNews, pickMedia } from '@/components/NewsCards';
import { NotificationsButton } from '@/components/NotificationsButton';
import {
  BigNumber, Body, BrandMark, Button, Card, Chip, Divider, Empty, Icon, LinkText,
  ListRow, MedLabel, Muted, Notice, Pill, ProgressBar, SectionTitle, Skeleton, Title,
} from '@/components/ui';
import {
  getPatientSummary, listOnDutyPharmacies, listPatientReservations, rxStatus, searchMedicines,
  type Pharmacy, type ReservationDetail,
} from '@/data/api';
import { useNews } from '@/data/useNews';
import { hhmm, km } from '@/lib/format';
import { distanceKm, sortByDistance, type Coords } from '@/lib/location';
import { directions, showActions } from '@/lib/native';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

/** Suggested by name, because ids differ between the demo and every database. */
const POPULAR = ['Paracetamol', 'Ibuprofen', 'Aspirin'];
const webInputStyle = Platform.OS === 'web' ? { outlineWidth: 0 } : undefined;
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

export default function PatientHome() {
  const patientId = usePatient()?.id;
  const c = useColors();
  const st = useStyles();
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [queryOwner, setQueryOwner] = useState(patientId);
  if (queryOwner !== patientId) {
    setQueryOwner(patientId);
    if (queryOwner !== undefined) setQuery('');
  }

  const term = query.trim();
  const seen = useSyncExternalStore(subscribeToHint, getHintSeen, () => false);
  const clear = () => setQuery('');
  const openMedicine = (id: string) => {
    markHintSeen();
    Keyboard.dismiss();
    router.push({ pathname: '/patient/medicine-info', params: { id } });
  };

  return (
    <SafeAreaView style={st.screen} edges={Platform.OS === 'ios' ? ['left', 'right'] : ['top', 'left', 'right']}>
      {Platform.OS === 'ios' ? (
        // The native large title carries the brand name and the bell.
        <LargeTitle title="Mjeku" right={<NotificationsButton />} />
      ) : (
        <View style={st.appBar}>
          <View style={st.brand}>
            <BrandMark />
            <Text style={st.brandName} maxFontSizeMultiplier={1.3}>Mjeku</Text>
          </View>
          <NotificationsButton />
        </View>
      )}
      <ScrollView
        style={st.scroll}
        contentContainerStyle={st.content}
        contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : 'never'}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <Title>Çfarë bari po kërkon?</Title>
        <View style={[st.search, Platform.OS === 'web' && searchFocused && st.searchFocused]}>
          <Icon ios="magnifyingglass" md="search" color={c.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="Emri i barit"
            placeholder="Emri i barit, p.sh. Ventolin"
            placeholderTextColor={c.muted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            style={[st.input, webInputStyle]}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Pastro kërkimin" onPress={clear} style={st.clear}>
              <Text style={st.clearLabel} maxFontSizeMultiplier={1.4}>Pastro</Text>
            </Pressable>
          ) : null}
        </View>
        {term ? (
          <SearchResults key={term} term={term} onClear={clear} onOpen={openMedicine} />
        ) : (
          <HomeSections key={patientId ?? 'guest'} patientId={patientId} seen={seen} onOpen={openMedicine} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function HomeEmpty({ title, text, actionLabel, onAction }: {
  title: string;
  text?: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <View>
      <Empty title={title} text={text} />
      <Button label={actionLabel} variant="green" onPress={onAction} />
    </View>
  );
}

function HomeLoadError({ title = "S'u ngarkua", onRetry }: { title?: string; onRetry: () => void }) {
  return (
    <HomeEmpty title={title} text="Kontrollo internetin dhe provo përsëri." actionLabel="Provo përsëri" onAction={onRetry} />
  );
}

function SearchResults({ term, onClear, onOpen }: {
  term: string;
  onClear: () => void;
  onOpen: (id: string) => void;
}) {
  const c = useColors();
  const { data, error, refresh } = useQuery(() => searchMedicines(term), [term]);
  const saved = useSavedMedicines();

  if (!data) return error ? <HomeLoadError onRetry={refresh} /> : <Skeleton />;
  if (!data.length) {
    return (
      <HomeEmpty
        title={`Nuk e gjetëm "${term}"`}
        text="Shkruaj emrin si në kuti ose emrin gjenerik, p.sh. paracetamol."
        actionLabel="Pastro kërkimin"
        onAction={onClear}
      />
    );
  }

  return data.map((medicine) => (
    <MedLabel
      key={medicine.id}
      name={medicine.name}
      strength={medicine.strength}
      form={medicine.form}
      rx={rxStatus(medicine) === 'yes'}
      stripe={medicine.pharmacyCount ? c.green : c.grey}
      note={[
        medicine.pharmacyCount > 0 ? `Ka në ${medicine.pharmacyCount} barnatore` : "S'ka afër · pyet barnatoret",
        rxStatus(medicine) === 'unknown' ? 'recetë: pyet farmacistin' : null,
      ].filter(Boolean).join(' · ')}
      onPress={() => onOpen(medicine.id)}
      action={<SaveButton medId={medicine.id} name={medicine.name} saved={saved.ids.has(medicine.id)} />}
    />
  ));
}

function HomeSections({ patientId, seen, onOpen }: {
  patientId?: string;
  seen: boolean;
  onOpen: (id: string) => void;
}) {
  const st = useStyles();
  const { coords } = useLocation();
  const now = useNow(30_000);
  // The best match for each suggested name, not the whole catalogue of thousands. One that cannot be read is left out.
  const medicines = useQuery(
    () => Promise.all(POPULAR.map((name) => searchMedicines(name).then((hits) => hits[0] ?? null, () => null))), []);
  const saved = useSavedMedicines();
  const duty = useQuery(listOnDutyPharmacies, []);
  const reservations = useQuery(async () => (patientId ? listPatientReservations(patientId) : []), [patientId]);
  const summary = useQuery(async () => (patientId ? getPatientSummary(patientId) : null), [patientId]);
  const popular = medicines.data ?? [];
  const onDuty = sortByDistance(duty.data ?? [], coords, (pharmacy) => pharmacy);
  const confirmed = reservations.data?.filter((r) => r.status === 'confirmed' && (r.expiresAt == null || r.expiresAt > now)) ?? [];
  const pending = reservations.data?.find((r) => r.status === 'pending');
  const replies = summary.data?.replies ?? 0;

  return (
    <>
      <LocationNote />
      {!medicines.data ? (
        medicines.error ? <HomeLoadError title="Barnat e sugjeruara s’u ngarkuan" onRetry={medicines.refresh} /> : <Skeleton lines={2} />
      ) : popular.some(Boolean) ? (
        <View style={st.chips}>
          {popular.map((medicine) => medicine && (
            <Chip key={medicine.id} label={medicine.name} onPress={() => onOpen(medicine.id)} />
          ))}
        </View>
      ) : null}

      <SavedChips items={saved.items} />

      {!seen ? (
        <Notice
          tone="info"
          text="Kërko barin, rezervoje dhe merre me kod brenda 2 orëve. Për të kërkuar nuk të duhet llogari."
          onClose={markHintSeen}
        />
      ) : null}

      {patientId && !reservations.data ? (
        reservations.error
          ? <HomeLoadError title="Rezervimet s’u ngarkuan" onRetry={reservations.refresh} />
          : <Skeleton />
      ) : null}
      {confirmed.length ? (
        <>
          <SectionTitle>Gati për marrje</SectionTitle>
          {confirmed.map((reservation) => (
            <ReservationTicket key={reservation.id} reservation={reservation} coords={coords} now={now} />
          ))}
        </>
      ) : pending ? <ReservationTicket reservation={pending} coords={coords} now={now} /> : null}
      {replies > 0 ? (
        <Card style={st.replies}>
          <Body style={st.replyText}>{replies} barnatore {replies === 1 ? 'tha' : 'thanë'}: E kemi</Body>
          <LinkText label="Shih përgjigjet" onPress={() => router.navigate('/patient/mine')} style={st.inlineLink} />
        </Card>
      ) : patientId && summary.error && !summary.data ? (
        <HomeLoadError title="Përgjigjet s’u ngarkuan" onRetry={summary.refresh} />
      ) : null}

      <SectionTitle>Kujdestare tani</SectionTitle>
      {!duty.data ? (
        duty.error ? <HomeLoadError onRetry={duty.refresh} /> : <Skeleton />
      ) : onDuty.length ? (
        <Card style={st.dutyCard}>
          {onDuty.map((pharmacy, index) => (
            <Fragment key={pharmacy.id}>
              {index > 0 ? <Divider /> : null}
              <DutyPharmacy pharmacy={pharmacy} coords={coords} now={now} />
            </Fragment>
          ))}
        </Card>
      ) : (
        <HomeEmpty title="S'ka barnatore kujdestare në listë për momentin." actionLabel="Provo përsëri" onAction={duty.refresh} />
      )}

      <HomeNews now={now} />
    </>
  );
}

function ReservationTicket({ reservation, coords, now }: {
  reservation: ReservationDetail;
  coords: Coords;
  now: number;
}) {
  const c = useColors();
  const st = useStyles();
  const { id, medicine, pharmacy, code, confirmedAt, expiresAt, status } = reservation;
  const ready = status === 'confirmed';
  const progress = confirmedAt != null && expiresAt != null && expiresAt > confirmedAt
    ? (expiresAt - now) / (expiresAt - confirmedAt)
    : null;

  return (
    <Card
      style={[st.ticket, !ready && st.pending]}
      onPress={() => router.push({ pathname: '/patient/reservation/[id]', params: { id } })}>
      {!ready ? <Body style={st.bold}>Rezervimi pret konfirmimin</Body> : null}
      <View style={st.ticketHeading}>
        <Text style={st.medName} maxFontSizeMultiplier={1.4}>{medicine.name} {medicine.strength}</Text>
        {ready ? (
          <Pill label="Gati" color={c.greenText} bg={c.greenSoft} icon={{ ios: 'checkmark.circle.fill', md: 'check_circle' }} />
        ) : null}
      </View>
      <Muted>{pharmacy.name}{ready ? ` · ${km(distanceKm(coords, pharmacy))}` : ''}</Muted>
      {ready ? (
        <>
          <View style={st.ticketDetails}>
            <View style={st.shrink}>
              <Muted>Kodi</Muted>
              <BigNumber style={st.code}>{code}</BigNumber>
            </View>
            {expiresAt != null ? (
              <View style={st.shrink}>
                <Muted style={st.right}>Mbahet deri</Muted>
                <BigNumber style={st.deadline}>{hhmm(expiresAt)}</BigNumber>
              </View>
            ) : null}
          </View>
          {progress != null ? <ProgressBar value={progress} accessibilityLabel="Koha e mbetur për marrje" /> : null}
        </>
      ) : null}
    </Card>
  );
}

function DutyPharmacy({ pharmacy, coords, now }: { pharmacy: Pharmacy; coords: Coords; now: number }) {
  const st = useStyles();
  const c = useColors();
  const [showMenu, setShowMenu] = useState(false);
  const [callFailed, setCallFailed] = useState(false);
  const callPharmacy = () => {
    setCallFailed(false);
    void Linking.openURL(`tel:${pharmacy.phone.replace(/\s/g, '')}`).catch(() => setCallFailed(true));
  };
  const openDirections = () => directions(pharmacy.name, pharmacy.address);
  const openMenu = () => {
    if (Platform.OS === 'web') {
      setShowMenu(true);
      return;
    }
    showActions(pharmacy.name, [
      { label: 'Telefono', onPress: callPharmacy },
      { label: 'Udhëzime', onPress: openDirections },
    ]);
  };

  return (
    <>
      <ListRow
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Telefono ${pharmacy.name}`}
            accessibilityHint="Mbaje shtypur për udhëzime"
            accessibilityActions={[{ name: 'longpress', label: 'Udhëzime' }]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'longpress') openDirections();
            }}
            onPress={callPharmacy}
            onLongPress={openMenu}
            style={({ pressed }) => [st.call, pressed && st.pressed]}>
            <Icon ios="phone" md="call" color={c.ink} />
            <Text style={st.callLabel} maxFontSizeMultiplier={1.4}>Telefono</Text>
          </Pressable>
        }>
        <Body style={st.bold}>{pharmacy.name}</Body>
        <Muted>{[km(distanceKm(coords, pharmacy)), openStatus(pharmacy.hours, new Date(now), pharmacy.onDuty).label].filter(Boolean).join(' · ')}</Muted>
      </ListRow>
      {showMenu ? (
        <View style={st.menu}>
          <Button label="Udhëzime" variant="green" onPress={() => { setShowMenu(false); openDirections(); }} />
          <Button label="Anulo" variant="ghost" onPress={() => setShowMenu(false)} />
        </View>
      ) : null}
      {callFailed ? <Notice tone="error" text={`Telefoni s’u hap. Telefono në ${pharmacy.phone}.`} /> : null}
    </>
  );
}

function HomeNews({ now }: { now: number }) {
  const st = useStyles();
  const focused = useIsFocused();
  const { items, updatedAt, loading, refresh } = useNews(focused);
  const [openFailed, setOpenFailed] = useState(false);
  const openStory = () => router.push('/patient/(tabs)/(home)/news');
  // Three stories, those with a picture or a video first: a big card, then two rows.
  const [hero, ...more] = pickMedia(items, 3);

  return (
    <>
      <SectionTitle>Nga lajmet</SectionTitle>
      {hero ? (
        <>
          <NewsHero
            item={hero}
            now={now}
            onPress={() => {
              setOpenFailed(false);
              void openNews(hero).catch(() => setOpenFailed(true));
            }}
          />
          <NewsList
            items={more}
            now={now}
            onOpen={(item) => {
              setOpenFailed(false);
              void openNews(item).catch(() => setOpenFailed(true));
            }}
          />
          {openFailed ? <Notice tone="error" text="Lajmi s’u hap. Provo përsëri." /> : null}
        </>
      ) : loading || !updatedAt ? (
        <Skeleton />
      ) : (
        <View style={st.newsOffline}>
          <Muted>{"Lajmet s'u ngarkuan. Kontrollo internetin."}</Muted>
          <LinkText label="Provo përsëri" onPress={refresh} />
        </View>
      )}
      <LinkText label="Të gjitha lajmet" onPress={openStory} style={st.inlineLink} />
    </>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.paper },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 10 },
  appBar: {
    minHeight: 52, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  brandName: { ...type.section, color: c.ink, flexShrink: 1 },
  search: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, minHeight: 58,
    paddingHorizontal: 14, borderRadius: radius.input, borderCurve: 'continuous', borderWidth: 2, borderColor: c.field, backgroundColor: c.card,
  },
  searchFocused: { borderColor: c.greenText },
  input: { ...type.body, color: c.ink, flex: 1, minWidth: 108, minHeight: 54, paddingVertical: 8 },
  clear: { minWidth: touch.min, minHeight: touch.min, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  clearLabel: { ...type.meta, color: c.greenText, ...sys.bold, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ticket: { borderRadius: 20, borderCurve: 'continuous', padding: 18, paddingBottom: 14, gap: 4 },
  pending: { backgroundColor: c.card2 },
  ticketHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  medName: { ...type.medName, color: c.ink, flexShrink: 1 },
  ticketDetails: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginTop: 8, marginBottom: 8 },
  shrink: { flexShrink: 1 },
  code: { ...type.code, letterSpacing: 3 },
  right: { textAlign: 'right' },
  deadline: { textAlign: 'right', fontSize: 26 },
  replies: { backgroundColor: c.amberSoft },
  replyText: { color: c.amberText, ...sys.bold },
  inlineLink: { alignSelf: 'flex-start' },
  bold: { ...sys.bold },
  dutyCard: { paddingVertical: 4, gap: 0 },
  call: {
    minHeight: touch.min, minWidth: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    flexShrink: 1, maxWidth: '60%', gap: 8, paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: c.field, borderRadius: radius.button, borderCurve: 'continuous',
  },
  callLabel: { ...type.meta, ...sys.bold, color: c.ink, flexShrink: 1 },
  pressed: { backgroundColor: c.card2 },
  menu: { paddingBottom: 12, gap: 12 },
  newsOffline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
}));
