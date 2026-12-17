import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { ReservationPill } from '@/components/status';
import { SwipeRow } from '@/components/SwipeRow';
import { Button, Card, Empty, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import {
  cancelReservation,
  confirmReservation,
  findReservationByCode,
  isOpenReservation,
  listPharmacyReservations,
  rejectReservation,
  type ReservationDetail,
} from '@/data/api';
import { hhmm, timeAgo, timeLeft } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { f, makeStyles, useColors } from '@/theme';

const SOON_MS = 15 * 60_000;

export default function PharmacyReservations() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const now = useNow(30_000);
  const phId = user.linkedId ?? 'ph1';
  const { data } = useQuery(() => listPharmacyReservations(phId), [phId]);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!data) {
    return (
      <Screen>
        <Skeleton />
        <Skeleton lines={2} />
      </Screen>
    );
  }

  const mine = data;
  const pending = mine.filter((r) => r.status === 'pending');
  const confirmed = mine
    .filter((r) => r.status === 'confirmed')
    .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0));
  const closed = mine
    .filter((r) => !isOpenReservation(r))
    .sort((a, b) => (b.closedAt ?? b.createdAt) - (a.closedAt ?? a.createdAt));

  // Without a code the sheet asks for it: the pharmacy only learns the code from the patient.
  const handover = (id: string, pickupCode?: string) =>
    router.push({ pathname: '/pharmacy/handover', params: pickupCode ? { id, code: pickupCode } : { id } });

  const confirm = async (r: ReservationDetail) => {
    const result = await confirmReservation(r.id);
    if (result === 'ok') {
      haptic.success();
      return;
    }
    haptic.error();
    if (result === 'no-stock') {
      Alert.alert('Nuk ka copë të lirë', 'Shtoje sasinë te Stoku, ose refuzoje rezervimin.');
    }
  };

  const reject = (r: ReservationDetail) => {
    haptic.warning();
    void rejectReservation(r.id);
  };

  const onCode = async (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 4);
    setCode(digits);
    setError(null);
    if (digits.length < 4) return;
    // The list carries no codes: the server looks the code up among this pharmacy's confirmed reservations.
    const match = await findReservationByCode(phId, digits);
    if (match) {
      haptic.tick();
      setCode('');
      handover(match.id, digits);
      return;
    }
    haptic.error();
    setError('Asnjë rezervim i konfirmuar me këtë kod.');
  };

  const pendingCard = (r: ReservationDetail) => {
    const med = r.medicine;
    const free = r.freeUnits;
    return (
      <SwipeRow key={r.id} label="Konfirmo" color={c.green} onAction={() => void confirm(r)}>
        <Card
          style={st.pending}
          onLongPress={() =>
            showActions(`${med?.name} · ${r.patientName}`, [
              { label: 'Konfirmo', onPress: () => void confirm(r) },
              { label: 'Refuzo', destructive: true, onPress: () => reject(r) },
            ])
          }
          footer={
            <View style={st.actions}>
              <Button label="Konfirmo" variant="green" style={{ flex: 1 }} onPress={() => void confirm(r)} />
              <Button label="Refuzo" variant="ghost" style={{ flex: 1 }} onPress={() => reject(r)} />
            </View>
          }>
          <View style={st.rowBetween}>
            <Text style={st.medName}>{med?.name}</Text>
            <Text style={st.meta}>{timeAgo(r.createdAt)}</Text>
          </View>
          <Muted>
            {med?.strength} · {r.patientName} · {r.forWhom === 'self' ? 'për vete' : 'për dikë tjetër'}
          </Muted>
          <Text style={[st.hint, free === 0 && { color: c.red }]}>
            {free ? `Të lira në raft: ${free}` : 'Asnjë copë e lirë në sistem. Kontrolloni raftin.'}
          </Text>
        </Card>
      </SwipeRow>
    );
  };

  const confirmedCard = (r: ReservationDetail) => {
    const med = r.medicine;
    const expiresAt = r.expiresAt ?? now;
    const left = expiresAt - now;
    return (
      <SwipeRow key={r.id} label="Dorëzo" color={c.green} onAction={() => handover(r.id)}>
        <Card
          style={{ gap: 4 }}
          onPress={() => handover(r.id)}
          onLongPress={() =>
            showActions(`${med?.name} · ${r.patientName}`, [
              { label: 'Dorëzo', onPress: () => handover(r.id) },
              {
                label: 'Anulo rezervimin',
                destructive: true,
                onPress: () => {
                  haptic.warning();
                  void cancelReservation(r.id, 'pharmacy');
                },
              },
            ])
          }
          footer={
            <View style={st.rowBetween}>
              <Text style={[st.hint, left < SOON_MS && { color: c.red }]}>
                Mbahet deri në {hhmm(expiresAt)} · edhe {timeLeft(left)}
              </Text>
              <Button label="Dorëzo" small variant="green" onPress={() => handover(r.id)} />
            </View>
          }>
          <View style={st.rowBetween}>
            <Text style={st.medName}>{med?.name}</Text>
            {r.confirmedAt ? <Text style={st.meta}>{hhmm(r.confirmedAt)}</Text> : null}
          </View>
          <Muted>
            {med?.strength} · {r.patientName}
          </Muted>
        </Card>
      </SwipeRow>
    );
  };

  return (
    <Screen>
      <Card style={st.counter}>
        <Text style={st.counterTitle}>Dorëzo me kod</Text>
        <TextInput
          value={code}
          onChangeText={(text) => void onCode(text)}
          placeholder="0000"
          placeholderTextColor={c.grey}
          keyboardType="number-pad"
          maxLength={4}
          style={[st.codeInput, error && { borderColor: c.red, borderWidth: 1.5 }]}
          maxFontSizeMultiplier={1.2}
          accessibilityLabel="Kodi i rezervimit me 4 shifra"
        />
        {error ? <Text style={st.err}>{error}</Text> : null}
        <Muted style={{ fontSize: 13 }}>Rrëshqit majtas një rezervim për veprimin e shpejtë.</Muted>
      </Card>

      {!pending.length && !confirmed.length ? <Empty title="Asnjë rezervim aktiv" /> : null}

      {pending.length ? <SectionTitle>Për konfirmim</SectionTitle> : null}
      {pending.map(pendingCard)}

      {confirmed.length ? <SectionTitle>Të konfirmuara</SectionTitle> : null}
      {confirmed.map(confirmedCard)}

      {closed.length ? <SectionTitle>Të mbyllura</SectionTitle> : null}
      {closed.map((r) => (
        <Card key={r.id} style={st.compact}>
          <View style={{ flex: 1 }}>
            <Text style={st.medNameSmall}>{r.medicine.name}</Text>
            <Muted>
              {r.patientName} · {hhmm(r.closedAt ?? r.createdAt)}
            </Muted>
          </View>
          <ReservationPill status={r.status} />
        </Card>
      ))}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    medName: { fontFamily: f.display, fontSize: 20, color: c.ink, textTransform: 'uppercase', flex: 1 },
    medNameSmall: { fontFamily: f.display, fontSize: 18, color: c.ink, textTransform: 'uppercase' },
    meta: { fontFamily: f.body, fontSize: 14, color: c.muted },
    pending: { borderLeftWidth: 6, borderLeftColor: c.amber, gap: 4 },
    hint: { fontFamily: f.body, fontSize: 14, color: c.muted, flexShrink: 1 },
    actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
    compact: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
    counter: { borderColor: c.green, borderWidth: 2, gap: 10 },
    counterTitle: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
    codeInput: {
      backgroundColor: c.paper,
      borderRadius: 12,
      minHeight: 64,
      textAlign: 'center',
      fontFamily: f.display,
      fontSize: 36,
      letterSpacing: 12,
      color: c.ink,
    },
    err: { fontFamily: f.body, fontSize: 15, color: c.red },
  }),
);
