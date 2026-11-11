import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { ReservationPill } from '@/components/status';
import { SwipeRow } from '@/components/SwipeRow';
import { Button, Card, Empty, Muted, Screen, SectionTitle } from '@/components/ui';
import { byId, setReservationStatus, useDemo, type Reservation } from '@/data/demo';
import { hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { showActions } from '@/lib/native';
import { f, makeStyles, useColors } from '@/theme';

export default function PharmacyReservations() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const s = useDemo();
  const phId = user.linkedId ?? 'ph1';
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);

  const mine = s.reservations.filter((r) => r.pharmacyId === phId);
  const pending = mine.filter((r) => r.status === 'pending');
  const ready = mine.filter((r) => r.status === 'ready');
  const closed = mine.filter((r) => r.status === 'picked' || r.status === 'cancelled');

  const handover = (id: string) => router.push({ pathname: '/pharmacy/handover', params: { id } });
  const markReady = (id: string) => {
    haptic.success();
    setReservationStatus(id, 'ready');
  };

  const onCode = (t: string) => {
    const digits = t.replace(/\D/g, '').slice(0, 4);
    setCode(digits);
    setError(false);
    if (digits.length === 4) {
      const match = mine.find((r) => r.code === digits && (r.status === 'pending' || r.status === 'ready'));
      if (match) {
        haptic.tick();
        setCode('');
        handover(match.id);
      } else {
        haptic.error();
        setError(true);
      }
    }
  };

  const row = (r: Reservation) => {
    const med = byId(s.medicines, r.medId);
    const active = r.status === 'pending' || r.status === 'ready';
    const card = (
      <Card
        style={{ gap: 4 }}
        onPress={active ? () => handover(r.id) : undefined}
        onLongPress={
          active
            ? () =>
                showActions(`${med?.name} · ${r.code}`, [
                  ...(r.status === 'pending' ? [{ label: 'Shëno gati', onPress: () => markReady(r.id) }] : []),
                  { label: 'Dorëzo', onPress: () => handover(r.id) },
                  {
                    label: 'Anulo rezervimin',
                    destructive: true,
                    onPress: () => {
                      haptic.warning();
                      setReservationStatus(r.id, 'cancelled');
                    },
                  },
                ])
            : undefined
        }>
        <View style={st.rowBetween}>
          <Text style={st.medName}>{med?.name}</Text>
          <Text style={st.code}>{r.code}</Text>
        </View>
        <Muted>
          {med?.strength} · {r.patientName} · {r.forWhom === 'self' ? 'për vete' : 'për dikë tjetër'} · {hhmm(r.createdAt)}
        </Muted>
        <View style={st.rowBetween}>
          <ReservationPill status={r.status} />
          {r.status === 'pending' ? <Button label="Shëno gati" small variant="ghost" onPress={() => markReady(r.id)} /> : null}
          {r.status === 'ready' ? <Button label="Dorëzo" small variant="green" onPress={() => handover(r.id)} /> : null}
        </View>
      </Card>
    );
    if (r.status === 'pending') {
      return (
        <SwipeRow key={r.id} label="Gati" color={c.green} onAction={() => markReady(r.id)}>
          {card}
        </SwipeRow>
      );
    }
    if (r.status === 'ready') {
      return (
        <SwipeRow key={r.id} label="Dorëzo" color={c.green} onAction={() => handover(r.id)}>
          {card}
        </SwipeRow>
      );
    }
    return <View key={r.id}>{card}</View>;
  };

  return (
    <Screen>
      <Card style={st.counter}>
        <Text style={st.counterTitle}>Dorëzo me kod</Text>
        <TextInput
          value={code}
          onChangeText={onCode}
          placeholder="0000"
          placeholderTextColor={c.grey}
          keyboardType="number-pad"
          maxLength={4}
          style={[st.codeInput, error && { borderColor: c.red, borderWidth: 1.5 }]}
          maxFontSizeMultiplier={1.2}
          accessibilityLabel="Kodi i rezervimit me 4 shifra"
        />
        {error ? <Text style={st.err}>Asnjë rezervim aktiv me këtë kod.</Text> : null}
        <Muted style={{ fontSize: 13 }}>Rrëshqit majtas një rezervim për veprimin e shpejtë.</Muted>
      </Card>

      {!pending.length && !ready.length ? <Empty title="Asnjë rezervim aktiv" /> : null}

      {pending.length ? <SectionTitle>Në përgatitje</SectionTitle> : null}
      {pending.map(row)}

      {ready.length ? <SectionTitle>Gati për marrje</SectionTitle> : null}
      {ready.map(row)}

      {closed.length ? <SectionTitle>Të mbyllura</SectionTitle> : null}
      {closed.map(row)}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    medName: { fontFamily: f.display, fontSize: 20, color: c.ink, textTransform: 'uppercase', flex: 1 },
    code: { fontFamily: f.display, fontSize: 22, letterSpacing: 3, color: c.ink },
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
