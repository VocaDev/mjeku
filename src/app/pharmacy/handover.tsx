// Sheet: hand a reservation over at the counter.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Eyebrow, Icon, MedLabel, Muted, SheetBody } from '@/components/ui';
import { getReservation, handOverReservation } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { f, makeStyles, useColors } from '@/theme';

export default function HandoverSheet() {
  const c = useColors();
  const st = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [done, setDone] = useState(false);

  const { data: r } = useQuery(() => getReservation(id), [id]);
  if (!r) return null;
  const med = r.medicine;

  // Only a confirmed reservation is handed over.
  if (!done && r.status !== 'confirmed') {
    return (
      <SheetBody>
        <Eyebrow>Kodi {r.code}</Eyebrow>
        <Muted>Ky rezervim nuk është i konfirmuar, prandaj nuk mund të dorëzohet.</Muted>
        <Button label="Mbyll" variant="ghost" onPress={() => router.back()} />
      </SheetBody>
    );
  }

  if (done) {
    return (
      <SheetBody>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Icon ios="checkmark.circle.fill" md="check_circle" color={c.green} size={48} />
          <Text style={st.big}>U dorëzua</Text>
          <Muted style={{ textAlign: 'center' }}>Stoku u përditësua: {med.name} −1.</Muted>
        </View>
        <Button label="Mbyll" variant="green" onPress={() => router.back()} />
      </SheetBody>
    );
  }

  return (
    <SheetBody>
      <Eyebrow color={c.green}>Dorëzim · kodi {r.code}</Eyebrow>
      <MedLabel name={med.name} strength={med.strength} form={med.form} rx={med.rx} stripe={c.green} />
      <Muted>
        {r.patientName} · {r.forWhom === 'self' ? 'për vete' : 'për dikë tjetër'}
      </Muted>
      {med.rx ? (
        <View style={st.rx}>
          <Icon ios="doc.text.fill" md="description" color={c.ink} size={20} />
          <Text style={st.rxText}>Me recetë: kontrolloni recetën para dorëzimit.</Text>
        </View>
      ) : null}
      <Button
        label="Dorëzo"
        variant="green"
        onPress={async () => {
          haptic.success();
          const res = await handOverReservation(r.id);
          if (res === 'ok') setDone(true);
        }}
      />
      <Button label="Jo tani" variant="ghost" onPress={() => router.back()} />
    </SheetBody>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    big: { fontFamily: f.display, fontSize: 30, color: c.ink, textTransform: 'uppercase' },
    rx: { flexDirection: 'row', gap: 10, backgroundColor: c.amberSoft, borderRadius: 12, padding: 12 },
    rxText: { flex: 1, fontFamily: f.bodyBold, fontSize: 15, lineHeight: 21, color: c.ink },
  }),
);
