// Sheet: hand a reservation over at the counter, with the code the patient shows.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Eyebrow, Icon, MedLabel, Muted, SheetBody } from '@/components/ui';
import { getReservation, handOverReservation } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { f, makeStyles, useColors } from '@/theme';

const CODE_LENGTH = 4;

export default function HandoverSheet() {
  const c = useColors();
  const st = useStyles();
  // `code` is there when the pharmacist found the reservation by typing the patient's code.
  const params = useLocalSearchParams<{ id: string; code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const { data: r } = useQuery(() => getReservation(params.id), [params.id]);
  if (!r) return null;
  const med = r.medicine;

  // Only a confirmed reservation is handed over.
  if (!done && r.status !== 'confirmed') {
    return (
      <SheetBody>
        <Eyebrow>Dorëzim</Eyebrow>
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

  const onCode = (text: string) => {
    setCode(text.replace(/\D/g, '').slice(0, CODE_LENGTH));
    setError(null);
  };

  const handOver = async () => {
    if (busy || code.length !== CODE_LENGTH) return;
    setBusy(true);
    try {
      // The server checks the code; the pharmacy never sees it before the patient shows it.
      const res = await handOverReservation(r.id, code);
      if (res === 'ok') {
        haptic.success();
        setDone(true);
        return;
      }
      haptic.error();
      setError('Kodi nuk përputhet me këtë rezervim, ose afati ka kaluar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SheetBody>
      <Eyebrow color={c.green}>Dorëzim</Eyebrow>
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
      <Text style={st.label}>Kodi që tregon pacienti</Text>
      <TextInput
        value={code}
        onChangeText={onCode}
        placeholder="0000"
        placeholderTextColor={c.grey}
        keyboardType="number-pad"
        maxLength={CODE_LENGTH}
        autoFocus={!params.code}
        style={[st.codeInput, error && { borderColor: c.red, borderWidth: 1.5 }]}
        maxFontSizeMultiplier={1.2}
        accessibilityLabel="Kodi i rezervimit me 4 shifra"
      />
      {error ? <Text style={st.err}>{error}</Text> : null}
      <Button
        label="Dorëzo"
        variant="green"
        disabled={busy || code.length !== CODE_LENGTH}
        onPress={() => void handOver()}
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
    label: { fontFamily: f.bodyBold, fontSize: 15, color: c.ink },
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
