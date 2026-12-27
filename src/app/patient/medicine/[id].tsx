import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin, useAccountScreen } from '@/auth/gate';
import { openStatus } from '@/components/hours';
import { LocationNote } from '@/components/LocationNote';
import { PulseRings, SlideIn } from '@/components/motion';
import { SaveButton } from '@/components/SaveButton';
import { showToast, ToastHost, usePendingKeys } from '@/components/Toast';
import { BigNumber, Button, Card, Divider, Empty, ErrorState, Icon, MedLabel, Muted, Notice, Pill, Screen, SectionTitle, Segmented, Skeleton, StockPill } from '@/components/ui';
import { broadcastRequest, closeRequest, getMedicine, getPharmacy, listPatientRequests, pharmaciesWithMedicine, rxStatus, type PharmacyAvailability } from '@/data/api';
import { km, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm, sortByDistance, type Coords } from '@/lib/location';
import { call, directions, showActions } from '@/lib/native';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const askLabel = 'Pyet barnatoret afër';
const home = () => router.replace('/patient');

export default function MedicineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MedicineDetails key={id} id={id} />;
}

function MedicineDetails({ id }: { id: string }) {
  const c = useColors();
  const st = useStyles();
  const patient = usePatient();
  const openAccountScreen = useAccountScreen();
  const { coords } = useLocation();
  const now = useNow();
  const saved = useSavedMedicines();
  const pending = usePendingKeys();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [confirmAsk, setConfirmAsk] = useState(false);
  const [sendError, setSendError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [closedId, setClosedId] = useState<string>();
  const [stoppingKey, setStoppingKey] = useState<string>();

  const availability = useQuery(async () => {
    const [medicine, found] = await Promise.all([getMedicine(id), pharmaciesWithMedicine(id)]);
    return { medicine, found };
  }, [id]);
  const requestQuery = useQuery(async () => {
    const request = patient && (await listPatientRequests(patient.id)).find((item) => item.medId === id);
    if (!request) return null;
    const entries = Object.entries(request.answers);
    const replies = await Promise.all(entries.map(async ([pharmacyId, answer]) => ({
      pharmacy: await getPharmacy(pharmacyId),
      answer,
    })));
    return { request, replies, answered: entries.length > 0 };
  }, [id, patient?.id]);

  const patientRequest = patient && requestQuery.data?.request.patientId === patient.id ? requestQuery.data : null;
  const current = patientRequest?.request.id === closedId ? null : patientRequest;
  const requestKey = patientRequest ? `request:${patientRequest.request.id}` : undefined;
  const stopping = (requestKey !== undefined && pending.has(requestKey)) ||
    (stoppingKey !== undefined && pending.has(stoppingKey));
  const list = sortByDistance(availability.data?.found ?? [], coords, (item) => item.pharmacy);
  const med = availability.data?.medicine;

  const reserve = (pharmacyId: string) =>
    openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: id, pharmacyId } });
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([availability.refresh(), requestQuery.refresh()]);
    } finally {
      setRefreshing(false);
    }
  };
  const ask = () => {
    if (!patient) {
      openLogin('request');
      return;
    }
    setSendError(false);
    setConfirmAsk(true);
  };
  const send = async () => {
    if (!patient || sending.current) return;
    sending.current = true;
    setBusy(true);
    setSendError(false);
    try {
      await broadcastRequest({ medId: id, patientId: patient.id, patientName: shortName(patient.name) });
      haptic.success();
      setConfirmAsk(false);
      await requestQuery.refresh();
    } catch {
      setSendError(true);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const stop = () => {
    if (!current || !requestKey || stopping) return;
    setStoppingKey(requestKey);
    showToast({
      message: 'Kërkesa u ndal',
      pendingKeys: [requestKey],
      commit: async () => {
        try {
          if (await closeRequest(current.request.id) === 'ok') {
            setClosedId(current.request.id);
            return;
          }
        } catch {
          // The request becomes visible again when the pending key clears.
        }
        return 'Kërkesa nuk u ndal. Provo përsëri.';
      },
    });
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: med?.name ?? 'Bari' }} />
      <Screen header={false} refreshing={refreshing} onRefresh={refresh}>
        <View style={st.header}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.canGoBack() ? router.back() : home()}
            style={st.back}>
            <Icon ios="arrow.backward" md="arrow_back" color={c.ink} size={20} />
            <Text style={st.controlText} maxFontSizeMultiplier={1.4}>Kërko</Text>
          </Pressable>
          <View style={st.switch}>
            <Segmented values={['Lista', 'Harta']} index={0} onChange={() =>
              router.push({ pathname: '/patient/medicine/map', params: { medId: id, fromList: '1' } })
            } />
          </View>
        </View>
        {availability.error && !availability.data ? (
          <ErrorState onRetry={refresh} />
        ) : med === undefined ? (
          <><Skeleton /><Skeleton lines={2} /></>
        ) : !med ? (
          <Empty title="Bari nuk u gjet" text="Kthehu te kërkimi për të gjetur një bar." actionLabel="Kërko një bar" onAction={home} />
        ) : (
          <>
            <MedLabel name={med.name} strength={med.strength} form={med.form}
              rx={rxStatus(med) === 'yes'} otc={rxStatus(med) === 'no'} large
              stripe={list.length ? c.green : c.amber}
              note={rxStatus(med) === 'unknown'
                ? 'Recetë: pyet farmacistin. Prekë për më shumë për barin'
                : 'Prekë për më shumë të dhëna për barin'}
              onPress={() => router.push({ pathname: '/patient/medicine-info', params: { id, from: 'medicine' } })} />
            <SaveButton medId={id} name={med.name} saved={saved.ids.has(id)} variant="button" />
            <LocationNote />
            {stopping && !list.length ? <Muted>Kërkesa u ndal.</Muted> : null}

            {patient && !current && requestQuery.error && requestQuery.data === undefined ? (
              <ErrorState title="Kërkesa nuk u ngarkua" onRetry={requestQuery.refresh} />
            ) : null}
            {patient && requestQuery.loading ? <Skeleton lines={1} /> : null}

            {current && !stopping ? (
              <View style={st.request}>
                <View style={st.requestHero}>
                  <PulseRings color={c.amber} size={116} active={!current.answered}>
                    <View style={st.megaphone}>
                      <Icon ios="megaphone.fill" md="campaign" color={c.amberText} size={36} />
                    </View>
                  </PulseRings>
                  <Text style={st.requestTitle} maxFontSizeMultiplier={1.4}>Po pyesim barnatoret afër</Text>
                  <Muted style={st.center}>{med.name} {med.strength}</Muted>
                </View>
                <SectionTitle>Përgjigjet</SectionTitle>
                {sortByDistance(current.replies.flatMap(({ pharmacy, answer }) => pharmacy ? [{ pharmacy, answer }] : []), coords, (item) => item.pharmacy)
                  .map(({ pharmacy, answer }) => (
                    <SlideIn key={pharmacy.id}>
                      <Card>
                        <View style={st.row}>
                          <View style={st.replyName}>
                            <Text style={st.name}>{pharmacy.name}</Text>
                            <Muted>{km(distanceKm(coords, pharmacy))}</Muted>
                          </View>
                          {answer === 'has' ? (
                            <Pill label="E kemi" color={c.greenText} bg={c.greenSoft} icon={{ ios: 'checkmark.circle.fill', md: 'check_circle' }} />
                          ) : (
                            <Pill label="Nuk e kanë" color={c.muted} bg={c.card2} />
                          )}
                        </View>
                        {answer === 'has' ? <Button label={`Rezervo te ${pharmacy.name}`} variant="green" onPress={() => reserve(pharmacy.id)} /> : null}
                      </Card>
                    </SlideIn>
                  ))}
                <Muted style={st.center}>{current.answered
                  ? 'Të njoftojmë kur përgjigjen të tjerat.'
                  : 'Ende s’ka përgjigje. Të njoftojmë kur të përgjigjen.'}</Muted>
                <Pressable accessibilityRole="button" onPress={stop} style={st.stop}>
                  <Text style={st.stopText} maxFontSizeMultiplier={1.4}>Ndalo kërkesën</Text>
                </Pressable>
              </View>
            ) : null}

            {list.length > 0 ? (
              <>
                <View style={st.summary}>
                  <Icon ios="storefront.fill" md="storefront" color={c.greenText} size={22} />
                  <Text style={st.name}>{list.length === 1 ? '1 barnatore afër e ka' : `${list.length} barnatore afër e kanë`}</Text>
                </View>
                {list.map((item) => <AvailabilityCard key={item.pharmacy.id} item={item} coords={coords} now={now} onReserve={reserve} />)}
              </>
            ) : null}

            {!current && !stopping && (!patient || requestQuery.data !== undefined) ? (
              confirmAsk ? (
                <Card style={st.amber}>
                  <Text style={st.name}>Pyet të gjitha barnatoret afër</Text>
                  <Muted>Të njoftojmë kur përgjigjen.</Muted>
                  {sendError ? <Notice tone="error" text="Pyetja nuk u dërgua. Provo përsëri." /> : null}
                  <Button label="Dërgo pyetjen" variant="amber" disabled={busy} onPress={send} />
                  <Button label="Jo tani" variant="link" small disabled={busy} onPress={() => setConfirmAsk(false)} />
                </Card>
              ) : list.length ? (
                <Card style={st.amber}>
                  <Text style={st.name}>S&apos;të përshtatet asnjë?</Text>
                  <Muted>Pyet të gjitha barnatoret afër. Të njoftojmë kur përgjigjen.</Muted>
                  <Button label={askLabel} variant="amber" onPress={ask}
                    icon={<Icon ios="megaphone.fill" md="campaign" color={c.onAmber} size={20} />} />
                </Card>
              ) : (
                <Empty actionVariant="amber" title="Asnjë barnatore afër nuk e ka në sistem"
                  text="Pyet barnatoret afër: shumë e kanë barin në raft por ende s'e kanë shënuar."
                  actionLabel={askLabel} onAction={ask} />
              )
            ) : null}
          </>
        )}
      </Screen>
      <ToastHost bottomOffset={0} />
    </>
  );
}

function AvailabilityCard({ item, coords, now, onReserve }: {
  item: PharmacyAvailability;
  coords: Coords;
  now: number;
  onReserve: (id: string) => void;
}) {
  const c = useColors();
  const st = useStyles();
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(false);
  const { pharmacy, qty } = item;
  const verified = pharmacy.verification === 'verified';
  const status = openStatus(pharmacy.hours, new Date(now), pharmacy.onDuty).label;
  const reserve = () => onReserve(pharmacy.id);
  const phone = () => call(pharmacy.phone);
  const map = () => directions(pharmacy.name, pharmacy.address);
  const longPress = () => {
    if (Platform.OS === 'web') {
      setMenu(true);
    } else {
      showActions(pharmacy.name, [
        { label: 'Rezervo', onPress: reserve },
        { label: 'Telefono', onPress: phone },
        { label: 'Udhëzime', onPress: map },
      ]);
    }
  };

  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        accessibilityLabel={`${pharmacy.name}, ${km(distanceKm(coords, pharmacy))}, adresa dhe telefoni`}
        onPress={() => setExpanded(!expanded)} onLongPress={longPress} delayLongPress={350}
        style={({ pressed }) => [st.cardBody, pressed && { opacity: 0.75 }]}>
        <View style={st.row}>
          <Text style={st.name}>{pharmacy.name}</Text>
          <BigNumber style={st.distance}>{km(distanceKm(coords, pharmacy))}</BigNumber>
        </View>
        {verified || status ? (
          <View style={st.summary}>
            {verified ? <Icon ios="checkmark.seal.fill" md="verified" color={c.blueText} size={18} /> : null}
            <Muted>{[verified ? 'E verifikuar' : '', status].filter(Boolean).join(' · ')}</Muted>
          </View>
        ) : null}
        <View style={st.expand}>
          <Text style={st.controlText} maxFontSizeMultiplier={1.4}>Adresa dhe telefoni</Text>
          <Icon ios={expanded ? 'chevron.up' : 'chevron.down'} md={expanded ? 'expand_less' : 'expand_more'} color={c.muted} size={20} />
        </View>
      </Pressable>
      {expanded || menu ? (
        <>
          <Divider />
          <Muted>{pharmacy.address}</Muted>
          {pharmacy.hours ? <Muted>Orari: {pharmacy.hours}</Muted> : null}
          <Muted>{pharmacy.phone}</Muted>
          <View style={st.actions}>
            <Button label="Udhëzime" variant="ghost" small style={st.action} onPress={map} />
            <Button label="Telefono" variant="ghost" small style={st.action} onPress={phone} />
          </View>
          {menu ? <Button label="Anulo" variant="link" small onPress={() => setMenu(false)} /> : null}
        </>
      ) : null}
      <View style={st.stock}>
        <StockPill qty={qty} />
        <Button label="Rezervo" small variant="green" onPress={reserve} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  back: { flexDirection: 'row', alignItems: 'center', minHeight: touch.min, minWidth: touch.min, gap: 6 },
  switch: { width: 150, maxWidth: '100%' },
  controlText: { ...type.meta, color: c.ink, ...sys.bold, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  name: { ...type.body, ...sys.bold, color: c.ink, flexShrink: 1 },
  distance: { fontSize: 20 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardBody: { gap: 4 },
  expand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touch.min, gap: 8 },
  stock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: { flexGrow: 1, flexBasis: 110 },
  amber: { backgroundColor: c.amberSoft, borderColor: c.amberSoft, gap: 10 },
  request: { gap: 10 },
  requestHero: { alignItems: 'center', paddingTop: 36, paddingBottom: 12, gap: 4 },
  megaphone: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center', borderRadius: radius.card + 6, borderCurve: 'continuous', backgroundColor: c.amberSoft },
  requestTitle: { ...type.section, color: c.ink, textAlign: 'center', marginTop: 38 },
  center: { textAlign: 'center' },
  replyName: { flexShrink: 1 },
  stop: { minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center' },
  stopText: { ...type.body, ...sys.bold, color: c.red, textAlign: 'center' },
}));
