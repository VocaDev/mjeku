import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { handoverProblem } from '@/components/pharmacy/logic';
import { closePharmacyScreen, medicineTitle, PharmacyKeypad, PharmacyMedicine, usePharmacyWork } from '@/components/PharmacyActions';
import { Scanner } from '@/components/Scanner';
import { showToast } from '@/components/Toast';
import { Body, Button, EmptyState, ErrorState, LoadingRows, Notice, Screen } from '@/components/ui';
import { findReservationByCode, getReservation, parsePickupQr, rxStatus, type ReservationDetail } from '@/data/api';
import { attempt, type Failure } from '@/lib/errors';
import { firstName, hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useNow } from '@/lib/useNow';
import { radius, type, useColors } from '@/theme';

/** Browsers get no camera here, so nothing offers it. */
const CAN_SCAN = Platform.OS !== 'web';

const RX_NOTE = {
  yes: 'Me recetë: shiko recetën para se ta japësh.',
  unknown: 'Nuk dihet nëse duhet recetë: kontrolloje para se ta japësh.',
  no: undefined,
};

/** Both locks are for typed codes only. */
const withQr = ({ code, message }: { code?: Failure['code']; message: string }) =>
  (code === 'too-many-attempts' || code === 'code-blocked' ? `${message} QR-ja punon ende.` : message);

/**
 * The box goes over the counter: the patient's QR, or the four digits. The medicine, the name and the prescription are
 * always on the screen before "Dorëzo". With `id` the reservation is known and only the proof is missing; with `scan` the
 * camera opens at once.
 */
export default function Handover() {
  const { id, scan } = useLocalSearchParams<{ id?: string; scan?: string }>();
  const { phId, reservations, handOver } = usePharmacyWork();
  const now = useNow(5000);
  const [scanning, setScanning] = useState(CAN_SCAN && !!scan);
  const [scanned, setScanned] = useState<{ reservation: ReservationDetail; token: string }>();
  const [code, setCode] = useState('');
  const [lookup, setLookup] = useState<{ code: string; found?: ReservationDetail; failure?: string }>();
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState(false);
  const close = () => closePharmacyScreen('/pharmacy/reservations');

  const target = id ? reservations.data?.find((r) => r.id === id) : undefined;
  const complete = code.length === 4;

  // The pharmacy never receives a pickup code: without `id`, the server looks the typed one up among its held boxes.
  useEffect(() => {
    if (id || code.length !== 4) return;
    let live = true;
    void attempt(() => findReservationByCode(phId, code)).then((result) => {
      if (!live) return;
      if (!result.ok) setLookup({ code, failure: withQr(result) });
      else if (result.value) setLookup({ code, found: result.value });
      else setLookup({ code, failure: 'Asnjë rezervim gati nuk e ka këtë kod. Kërkoja pacientit përsëri.' });
      if (!result.ok || !result.value) haptic.error();
    });
    return () => { live = false; };
  }, [code, id, phId]);

  const answer = complete && !id && lookup?.code === code ? lookup : undefined;
  const reservation = scanned?.reservation ?? target ?? answer?.found;
  const closed = reservation ? handoverProblem(reservation, phId, now) : undefined;
  const message = failure ?? closed ?? (scanned ? undefined : answer?.failure);
  const searching = complete && !id && !answer;
  const canGive = !!reservation && !closed && (!!scanned || complete);

  const give = async () => {
    if (busy || !reservation || !canGive) return;
    setBusy(true);
    setFailure(undefined);
    const result = await handOver(reservation, scanned?.token ?? code);
    if (result.ok) {
      close();
      showToast({ message: `${medicineTitle(reservation.medicine)} u dorëzua` });
      return;
    }
    setBusy(false);
    setFailure(withQr(result));
    // A wrong code is typed again from the start. After a lost connection the same one is tried again.
    if (!scanned && result.code !== 'network' && result.code !== 'unknown') setCode('');
  };

  const digit = (key: string) => {
    if (busy) return;
    setFailure(undefined);
    // A code that was refused starts over with the next digit.
    setCode((previous) => (previous.length < 4 ? previous + key : answer?.failure ? key : previous));
  };
  const erase = () => {
    if (busy) return;
    setFailure(undefined);
    setCode((previous) => previous.slice(0, -1));
  };

  const onScan = async (text: string) => {
    const qr = parsePickupQr(text);
    if (!qr) return 'Kjo QR nuk është nga ky aplikacion.';
    const result = await attempt(() => getReservation(qr.id));
    if (!result.ok) return result.message;
    const problem = handoverProblem(result.value, phId, Date.now());
    if (problem || !result.value) return problem;
    haptic.success();
    setScanned({ reservation: result.value, token: qr.code });
    setFailure(undefined);
    setCode('');
    setScanning(false);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || scanning) return;
    if (/^\d$/.test(event.key)) digit(event.key);
    else if (event.key === 'Backspace') erase();
    else return;
    event.preventDefault();
  });
  const focused = useIsFocused();
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [focused]);

  const scanner = scanning ? (
    <Scanner mode="qr" onScan={onScan} onType={() => setScanning(false)} onClose={() => setScanning(false)} />
  ) : null;

  if (id && !target && !scanned) {
    return (
      <Screen>
        {!reservations.data ? (reservations.error ? <ErrorState onRetry={() => void reservations.retry()} /> : <LoadingRows count={1} leading="thumb" />)
          : <EmptyState title="Ky rezervim nuk është më këtu" text="Mund të jetë anuluar ose mbyllur." actionLabel="Kthehu te rezervimet" onAction={close} />}
      </Screen>
    );
  }

  const other = !!scanned && !!id && scanned.reservation.id !== id;
  const rx = reservation && !closed ? RX_NOTE[rxStatus(reservation.medicine)] : undefined;
  return (
    <Screen>
      {scanner}
      <View style={styles.what} accessibilityLiveRegion="polite">
        {reservation ? (
          <>
            <PharmacyMedicine medicine={reservation.medicine}
              note={`Për ${firstName(reservation.patientName)}${reservation.expiresAt ? `, deri në ${hhmm(reservation.expiresAt)}` : ''}`} />
            {other ? <Notice tone="warn" text="Kjo QR është për një rezervim tjetër nga ai që hape." /> : null}
            {rx ? <Notice tone="warn" text={rx} /> : null}
          </>
        ) : (
          <Body>{searching ? 'Po kërkohet rezervimi…' : 'Shkruaj 4 shifrat që tregon pacienti.'}</Body>
        )}
      </View>
      {message ? <Notice tone="error" text={message} /> : null}
      {/* The keypad stays at the bottom, under the thumb: what appears above never moves it. */}
      <View style={styles.space} />
      {scanned ? (
        <Body>QR-ja u lexua. Kodi nuk duhet.</Body>
      ) : (
        <>
          <CodeBoxes code={code} wrong={!!message} />
          <PharmacyKeypad onDigit={digit} onDelete={erase} disabled={busy} />
        </>
      )}
      <Button label="Dorëzo" variant="green" busy={busy} disabled={!canGive} onPress={() => void give()}
        accessibilityLabel={reservation ? `Dorëzo ${medicineTitle(reservation.medicine)}` : undefined} />
      {CAN_SCAN ? (
        <Button label={scanned ? 'Skano një tjetër' : 'Skano QR-në'} variant="tonal" icon={{ ios: 'qrcode.viewfinder', md: 'qr_code_scanner' }} disabled={busy}
          onPress={() => setScanning(true)} />
      ) : null}
    </Screen>
  );
}

function CodeBoxes({ code, wrong }: { code: string; wrong: boolean }) {
  const c = useColors();
  return (
    <View accessible accessibilityLabel={code ? `Shifrat: ${code.split('').join(' ')}` : 'Kodi ka katër shifra'} style={styles.code}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} aria-hidden
          style={[styles.box, { borderColor: wrong && !code ? c.red : i === code.length ? c.greenText : c.field, backgroundColor: c.surface }]}>
          <Text maxFontSizeMultiplier={1.2} style={[styles.digit, { color: c.ink }]}>{code[i] ?? ''}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  what: { gap: 10 },
  space: { flexGrow: 1 },
  code: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginBottom: 6 },
  box: { minHeight: 64, flexBasis: 58, flexShrink: 1, borderWidth: 1.5, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  digit: { ...type.number, fontSize: 34, lineHeight: 42 },
});
