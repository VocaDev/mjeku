import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { closePharmacyScreen, PharmacyKeypad, PharmacyLabel, PharmacyMedicine, reservationKey, usePharmacyWork } from '@/components/PharmacyActions';
import { usePendingKeys } from '@/components/Toast';
import { BigNumber, Button, Empty, ErrorState, Icon, Muted, Notice, Screen, Skeleton, Title } from '@/components/ui';
import { DataError, findReservationByCode, rxStatus, type ReservationDetail } from '@/data/api';
import { hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useNow } from '@/lib/useNow';
import { radius, type, useColors } from '@/theme';

export default function Handover() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { phId, reservations, changeReservation } = usePharmacyWork();
  const pending = usePendingKeys();
  const [code, setCode] = useState('');
  const submitted = useRef(false);
  const now = useNow(1000);
  const close = () => closePharmacyScreen('/pharmacy/reservations');
  const active = (reservations.data ?? []).filter((r) => (!id || r.id === id) && !pending.has(reservationKey(r.id)));
  // Opened from a card: the reservation is known, only the code is missing.
  const target = id ? active.find((r) => r.id === id) : undefined;
  const entered = code.length === 4;

  // The pharmacy never receives a pickup code: the server looks the typed code up among this pharmacy's confirmed reservations.
  const [lookup, setLookup] = useState<{ code: string; found: ReservationDetail | null; failure?: string }>();
  useEffect(() => {
    if (code.length !== 4) return;
    let live = true;
    findReservationByCode(phId, code).then(
      (found) => { if (live) setLookup({ code, found }); },
      (reason: unknown) => {
        if (live) setLookup({ code, found: null, failure: reason instanceof DataError && reason.code === 'too-many-attempts'
          ? reason.message : 'Kodi s’u kontrollua. Kontrollo internetin dhe provo përsëri.' });
      },
    );
    return () => { live = false; };
  }, [code, phId]);
  // An answer counts only for the code it was asked about.
  const answer = entered && lookup?.code === code ? lookup : undefined;
  const settled = answer !== undefined;
  const found = answer?.found ?? null;
  const usable = found && found.status === 'confirmed' && (found.expiresAt === undefined || found.expiresAt > now)
    && !pending.has(reservationKey(found.id));
  const match = usable && (!id || found.id === id) ? found : undefined;
  const error = !settled || match ? undefined
    : answer?.failure ? answer.failure
      : usable && id && found.id !== id ? 'Ky kod nuk i përket këtij rezervimi.'
        : 'Asnjë rezervim i konfirmuar me këtë kod.';

  useEffect(() => {
    if (error) haptic.error();
  }, [code, error]);

  const digit = useCallback((key: string) => {
    setCode((previous) => previous.length < 4 ? previous + key : match ? previous : key);
  }, [match]);
  const erase = useCallback(() => setCode((previous) => previous.slice(0, -1)), []);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        digit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        erase();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [digit, erase]));

  const border = match ? c.green : error ? c.red : c.field;
  const text = match ? c.greenText : error ? c.red : c.ink;
  return (
    <Screen header={false}>
      <Button label="Mbyll" variant="link" small onPress={close} style={{ alignSelf: 'flex-start', paddingHorizontal: 4 }}
        icon={<Icon ios="xmark" md="close" size={20} color={c.greenText} />} />
      <Title style={{ textAlign: 'center' }}>Kodi i pacientit</Title>
      {target && !match ? (
        <PharmacyLabel stripe={c.green}>
          <PharmacyMedicine>{target.medicine.name} {target.medicine.strength}</PharmacyMedicine>
          <Muted>{target.patientName}</Muted>
        </PharmacyLabel>
      ) : null}
      <View accessible accessibilityLabel={code ? 'Shifrat: ' + code.split('').join(' ') : 'Kodi ka katër shifra'}
        style={styles.code}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.box, { borderColor: border, backgroundColor: c.card }]} aria-hidden>
            <BigNumber style={{ ...type.code, color: text, fontSize: 38 }}>{code[i] ?? ''}</BigNumber>
          </View>
        ))}
      </View>
      {!reservations.data ? (reservations.error ? <ErrorState onRetry={() => void reservations.refresh()} /> : <Skeleton lines={2} />)
        : id && !active.length ? <Empty title="Rezervimi nuk është i disponueshëm" text="Kontrollo listën e rezervimeve."
          actionLabel="Kthehu te lista" onAction={close} />
          : error ? <Notice tone="error" text={error} />
            : match ? (
              <>
                <View style={styles.match}>
                  <Icon ios="checkmark.circle.fill" md="check_circle" size={18} color={c.greenText} />
                  <Text accessibilityLiveRegion="polite" aria-live="polite" style={[type.meta, { color: c.greenText }]}>
                    Kodi përputhet
                  </Text>
                </View>
                <PharmacyLabel stripe={c.green}>
                  <PharmacyMedicine>{match.medicine.name} {match.medicine.strength}</PharmacyMedicine>
                  <Muted>{match.patientName} · rezervuar {hhmm(match.createdAt)}</Muted>
                </PharmacyLabel>
                {rxStatus(match.medicine) === 'yes' && <Notice tone="warn" text="Me recetë: kontrolloni recetën para dorëzimit." />}
                {rxStatus(match.medicine) === 'unknown' && (
                  <Notice tone="warn" text="Katalogu nuk e di nëse duhet recetë: kontrollojeni para dorëzimit." />
                )}
                <Button label="Dorëzuar" variant="green"
                  icon={<Icon ios="checkmark" md="done_all" color={c.onGreen} size={22} />}
                  onPress={() => {
                    if (submitted.current) return;
                    submitted.current = true;
                    close();
                    changeReservation(match, 'handover', code);
                  }} />
              </>
            ) : <Muted style={{ textAlign: 'center' }}>Shkruaj 4 shifrat që të tregon pacienti.</Muted>}
      <View style={{ marginTop: 4 }}>
        <PharmacyKeypad onDigit={digit} onDelete={erase} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  box: { minHeight: 70, flexBasis: 58, flexShrink: 1, borderWidth: 2, borderRadius: radius.button, borderCurve: 'continuous',
    alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  match: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
