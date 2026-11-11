import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { PharmacyActions } from '@/components/PharmacyActions';
import { ReservationPill } from '@/components/status';
import { Button, Card, Empty, Eyebrow, MedLabel, Muted, Screen } from '@/components/ui';
import { byId, cancelReservation, useDemo } from '@/data/demo';
import { hhmm, km } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { share } from '@/lib/native';
import { f, makeStyles, useColors } from '@/theme';

export default function ReservationScreen() {
  const c = useColors();
  const st = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useDemo();
  const r = byId(s.reservations, id);
  const med = r && byId(s.medicines, r.medId);
  const ph = r && byId(s.pharmacies, r.pharmacyId);

  if (!r || !med || !ph) {
    return (
      <Screen>
        <Empty title="Rezervimi nuk u gjet" />
      </Screen>
    );
  }

  const active = r.status === 'pending' || r.status === 'ready';

  return (
    <Screen>
      <Card style={[st.codeCard, !active && { opacity: 0.6 }]}>
        <Eyebrow>Kodi i marrjes</Eyebrow>
        <Text style={st.code} maxFontSizeMultiplier={1.2} accessibilityLabel={`Kodi ${r.code.split('').join(' ')}`}>
          {r.code}
        </Text>
        <View>
          <ReservationPill status={r.status} />
        </View>
        <Muted style={{ textAlign: 'center' }}>
          {active
            ? 'Tregoja këtë kod farmacistit në sportel.'
            : r.status === 'picked'
              ? 'Bari u mor. Shëndet!'
              : 'Ky rezervim u anulua.'}
        </Muted>
      </Card>

      <MedLabel name={med.name} strength={med.strength} form={med.form} rx={med.rx} stripe={c.green} />

      <Card style={{ gap: 4 }}>
        <Text style={st.phName}>{ph.name}</Text>
        <Muted>
          {ph.address} · {km(ph.km)}
        </Muted>
        <Muted>Orari: {ph.hours}</Muted>
        <Muted>
          Rezervuar në {hhmm(r.createdAt)} · {r.forWhom === 'self' ? 'për mua' : 'për dikë tjetër'}
        </Muted>
        <PharmacyActions pharmacy={ph} />
      </Card>

      {active ? (
        <>
          <Button
            label="Ndaje kodin"
            variant="ghost"
            onPress={() => share(`Kodi i marrjes për ${med.name}: ${r.code} (${ph.name}, ${ph.address})`)}
          />
          <Button
            label="Anulo rezervimin"
            variant="danger"
            onPress={() => {
              haptic.warning();
              cancelReservation(r.id);
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    codeCard: { alignItems: 'center', paddingVertical: 24, gap: 10, borderColor: c.ink, borderWidth: 2 },
    code: { fontFamily: f.display, fontSize: 72, lineHeight: 78, letterSpacing: 10, color: c.ink },
    phName: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
  }),
);
