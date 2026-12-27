import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { RiseDigits, StampIn } from '@/components/motion';
import { BigNumber, Button, Card, Empty, ErrorState, Icon, Muted, Notice, ProgressBar, Screen, Skeleton, Stamp, Title } from '@/components/ui';
import { cancelReservation, getReservation, isOpenReservation, type Reservation, type ReservationDetail } from '@/data/api';
import { hhmm, km, timeLeft } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { call, directions, share } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { makeStyles, sys, touch, type, useColors } from '@/theme';

const home = () => router.replace('/patient');

function closedCopy(r: Reservation, pharmacy: string) {
  switch (r.status) {
    case 'picked':
      return { title: 'Bari u mor', text: 'Shëndet!' };
    case 'rejected':
      return { title: 'Nuk e kanë më', text: `${pharmacy} nuk mundi ta konfirmojë. Kërkoje në një barnatore tjetër afër.` };
    case 'expired':
      return { title: 'Rezervimi skadoi', text: `Bari nuk u mor ${r.expiresAt == null ? 'me kohë' : `deri në ${hhmm(r.expiresAt)}`}, prandaj u lirua për të tjerët.` };
    case 'unanswered':
      return { title: 'Pa përgjigje', text: `${pharmacy} nuk u përgjigj brenda 60 minutave. Kërkoje në një barnatore tjetër afër.` };
    default:
      return { title: 'E anulove', text: `Rezervimi u anulua në ${hhmm(r.closedAt ?? r.createdAt)}.` };
  }
}

export default function ReservationScreen() {
  const st = useStyles();
  const patient = usePatient();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Rezervimi' }} />
      {patient ? <ReservationDetails key={`${patient.id}:${id}`} id={id} patientId={patient.id} /> : (
        <SafeAreaView style={st.guest} edges={['top']}>
          <View style={st.guestHeader}><ReservationHeader /></View>
          <LoginRequired reason="reservation" />
        </SafeAreaView>
      )}
    </>
  );
}

function ReservationHeader({ onShare }: { onShare?: () => void }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={st.header}>
      <Pressable accessibilityRole="button" style={st.control} onPress={() => router.canGoBack() ? router.back() : home()}>
        <Icon ios="xmark" md="close" color={c.ink} size={20} />
        <Text style={st.controlText} maxFontSizeMultiplier={1.4}>Mbyll</Text>
      </Pressable>
      {onShare ? (
        <Pressable accessibilityRole="button" style={st.control} onPress={onShare}>
          <Icon ios="square.and.arrow.up" md="ios_share" color={c.ink} size={20} />
          <Text style={st.controlText} maxFontSizeMultiplier={1.4}>Ndaje</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ReservationDetails({ id, patientId }: { id: string; patientId: string }) {
  const c = useColors();
  const st = useStyles();
  const { coords } = useLocation();
  const query = useQuery(() => getReservation(id), [id]);
  const r = query.data?.patientId === patientId ? query.data : null;
  const closed = r && closedCopy(r, r.pharmacy.name);
  const confirmed = r?.status === 'confirmed';
  const played = useRef(false);
  const cancelling = useRef(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState(false);
  const [shareStatus, setShareStatus] = useState<'copied' | 'failed'>();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!confirmed || played.current) return;
    played.current = true;
    haptic.success();
  }, [confirmed]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refresh();
    } finally {
      setRefreshing(false);
    }
  };
  const onShare = async () => {
    if (!confirmed || !r) return;
    const { medicine, pharmacy, code, expiresAt } = r;
    const message = `Kodi i marrjes për ${medicine.name}: ${code} (${pharmacy.name}, ${pharmacy.address})${expiresAt == null ? '' : `, deri në ${hhmm(expiresAt)}`}`;
    if (Platform.OS !== 'web') {
      share(message);
      return;
    }
    setShareStatus(undefined);
    try {
      if (navigator.share && navigator.canShare?.({ text: message })) {
        await navigator.share({ text: message });
      } else {
        await navigator.clipboard.writeText(message);
        setShareStatus('copied');
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setShareStatus('failed');
    }
  };

  const cancel = async () => {
    if (!r || cancelling.current) return;
    cancelling.current = true;
    setBusy(true);
    setCancelError(false);
    try {
      if (await cancelReservation(r.id) !== 'ok') {
        setCancelError(true);
        return;
      }
      setConfirmCancel(false);
      await query.refresh();
    } catch {
      setCancelError(true);
    } finally {
      cancelling.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen header={false} refreshing={refreshing} onRefresh={refresh}>
      <ReservationHeader onShare={confirmed ? onShare : undefined} />
      {query.error && query.data === undefined ? (
        <ErrorState onRetry={refresh} />
      ) : query.data === undefined ? (
        <><Skeleton /><Skeleton lines={2} /></>
      ) : !r ? (
        <Empty title="Rezervimi nuk u gjet" text="Mund të kërkosh një bar dhe të bësh një rezervim të ri."
          actionLabel="Kërko një bar" onAction={home} />
      ) : (
        <>
          {isOpenReservation(r) ? (
            <>
              <Title>{confirmed ? 'Bari të pret' : 'Rezervimi'}</Title>
              {shareStatus === 'copied' ? <Notice tone="info" text="Kodi u kopjua. Mund ta ngjitësh në një mesazh." /> : null}
              {shareStatus === 'failed' ? <Notice tone="error" text="Kodi nuk u nda. Provo përsëri ose kopjoje nga bileta." /> : null}
              <Ticket reservation={r} />
            </>
          ) : closed ? (
            <Card>
              <Title>{closed.title}</Title>
              <Muted>{closed.text}</Muted>
              <Muted>{r.medicine.name} {r.medicine.strength} · {r.medicine.form}</Muted>
            </Card>
          ) : null}

          <Card>
            <Text style={st.pharmacy}>{r.pharmacy.name}</Text>
            <Muted>{r.pharmacy.address} · {km(distanceKm(coords, r.pharmacy))}</Muted>
            <View style={st.actions}>
              <Button label="Udhëzime" variant="ink" small style={st.action}
                icon={<Icon ios="arrow.turn.up.right" md="directions" color={c.paper} size={18} />}
                onPress={() => directions(r.pharmacy.name, r.pharmacy.address)} />
              <Button label="Telefono" variant="ghost" small style={st.action}
                icon={<Icon ios="phone" md="call" color={c.ink} size={18} />}
                onPress={() => call(r.pharmacy.phone)} />
            </View>
          </Card>

          {isOpenReservation(r) ? (
            confirmCancel ? (
              <Card>
                <Text style={st.pharmacy}>Ta anulosh rezervimin?</Text>
                {cancelError ? <Notice tone="error" text="Rezervimi nuk u anulua. Provo përsëri." /> : null}
                <View style={st.actions}>
                  <Button label="Po, anuloje" variant="danger" small style={st.action} disabled={busy} onPress={cancel} />
                  <Button label="Jo" variant="ghost" small style={st.action} disabled={busy} onPress={() => setConfirmCancel(false)} />
                </View>
              </Card>
            ) : (
              <Pressable accessibilityRole="button" disabled={busy} style={[st.control, st.cancel]} onPress={() => {
                haptic.warning();
                setCancelError(false);
                setConfirmCancel(true);
              }}>
                <Text style={[st.controlText, st.danger]} maxFontSizeMultiplier={1.4}>Anulo rezervimin</Text>
              </Pressable>
            )
          ) : (
            <Button
              label={r.status === 'expired' ? 'Rezervo përsëri' : r.status === 'rejected' || r.status === 'unanswered' ? 'Kërko barnatore tjetër' : 'Kërko një bar'}
              variant="green"
              onPress={() => {
                if (r.status === 'expired' || r.status === 'rejected' || r.status === 'unanswered') {
                  router.replace({ pathname: '/patient/medicine/[id]', params: { id: r.medicine.id } });
                } else home();
              }}
            />
          )}
        </>
      )}
    </Screen>
  );
}

function Ticket({ reservation: r }: { reservation: ReservationDetail }) {
  const c = useColors();
  const st = useStyles();
  const now = useNow(30_000);
  const confirmed = r.status === 'confirmed';
  const duration = r.expiresAt != null && r.confirmedAt != null ? r.expiresAt - r.confirmedAt : 0;
  const remaining = r.expiresAt == null ? undefined : r.expiresAt - Math.max(r.confirmedAt ?? now, now);

  return (
    <Card style={st.ticket}>
      <View style={st.ticketTop}>
        <View style={st.ticketHeading}>
          <View style={st.label}>
            <Text style={st.medicine} maxFontSizeMultiplier={1.4}>{r.medicine.name} {r.medicine.strength}</Text>
            <Muted>1 kuti · {r.medicine.form}</Muted>
          </View>
          {confirmed ? <StampIn style={st.stamp}><Stamp label="E rezervuar" /></StampIn> : null}
        </View>
        <View style={st.steps} accessibilityLabel={confirmed ? 'Dërguar, konfirmuar, gati' : 'Dërguar, pret konfirmimin'}>
          {['Dërguar', 'Konfirmuar', 'Gati'].map((label, index) => {
            const done = confirmed || index === 0;
            return (
              <View key={label} style={[st.step, index === 1 && st.middleStep]}>
                <View style={[st.stepBar, { backgroundColor: done ? c.green : c.line }]} />
                <Text style={[st.stepText, { color: done ? c.ink : c.muted }]}>{label}</Text>
              </View>
            );
          })}
        </View>
      </View>
      <View aria-hidden style={st.tear}>
        <View style={[st.notch, st.notchLeft]} />
        <View style={[st.notch, st.notchRight]} />
      </View>
      <View style={st.ticketBottom}>
        {confirmed ? (
          <>
            <Muted>Trego këtë kod në banak</Muted>
            <View accessible accessibilityLabel={`Kodi ${r.code.split('').join(' ')}`}>
              <View aria-hidden importantForAccessibility="no-hide-descendants">
                <RiseDigits text={r.code} style={st.code} delay={420} />
              </View>
            </View>
            {r.expiresAt != null && remaining != null ? (
              <>
                <View style={st.expiry}>
                  <Muted>Të pret deri</Muted>
                  <BigNumber style={st.time}>{hhmm(r.expiresAt)}</BigNumber>
                </View>
                {duration > 0 ? <ProgressBar value={remaining / duration} accessibilityLabel="Koha e mbetur për ta marrë barin" /> : null}
              <Muted>Edhe {timeLeft(remaining)}</Muted>
              </>
            ) : null}
          </>
        ) : (
          <>
            <Text style={st.pharmacy}>Pret konfirmimin</Text>
            <Muted>Dërguar në {hhmm(r.createdAt)}. Kur {r.pharmacy.name} ta konfirmojë, këtu shfaqet kodi i marrjes. Mund ta mbyllësh këtë ekran.</Muted>
          </>
        )}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  guest: { flex: 1, backgroundColor: c.paper },
  guestHeader: { paddingHorizontal: 18, paddingTop: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  control: { minHeight: touch.min, minWidth: touch.min, flexDirection: 'row', alignItems: 'center', gap: 8 },
  controlText: { ...type.body, color: c.ink, ...sys.bold, flexShrink: 1 },
  ticket: { overflow: 'hidden', padding: 0, gap: 0, borderRadius: 20, borderCurve: 'continuous' },
  ticketTop: { padding: 18, gap: 14 },
  ticketHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  label: { flexBasis: 130, flexGrow: 1, flexShrink: 1 },
  medicine: { ...type.medName, color: c.ink },
  stamp: { alignSelf: 'flex-end', marginLeft: 'auto', marginTop: 6, marginBottom: 6 },
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  step: { flexGrow: 1, flexBasis: 84, gap: 4 },
  middleStep: { flexBasis: 108 },
  stepBar: { height: 6, borderRadius: 3, borderCurve: 'continuous' },
  stepText: { ...type.meta, ...sys.bold },
  tear: { borderTopWidth: 2, borderStyle: 'dashed', borderColor: c.line, marginHorizontal: 14 },
  notch: { position: 'absolute', top: -12, width: 22, height: 22, borderRadius: 11, borderCurve: 'continuous', backgroundColor: c.paper, borderColor: c.line, borderWidth: 1 },
  notchLeft: { left: -26 },
  notchRight: { right: -26 },
  ticketBottom: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 18, gap: 6 },
  code: { ...type.code, fontSize: 64, letterSpacing: 6 },
  expiry: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  time: { fontSize: 24 },
  pharmacy: { ...type.body, color: c.ink, ...sys.bold },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: { flexGrow: 1, flexBasis: 114 },
  cancel: { justifyContent: 'center' },
  danger: { color: c.red, textAlign: 'center' },
}));
