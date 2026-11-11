// Sheet: confirm a reservation, then show the pickup code in place.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Button, Chip, Eyebrow, Icon, MedLabel, Muted, SheetBody } from '@/components/ui';
import { byId, reserve, useDemo, type Reservation } from '@/data/demo';
import { km, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { share } from '@/lib/native';
import { f, makeStyles, useColors } from '@/theme';

export default function ReserveSheet() {
  const c = useColors();
  const st = useStyles();
  const { medId, pharmacyId } = useLocalSearchParams<{ medId: string; pharmacyId: string }>();
  const user = useUser();
  const s = useDemo();
  const [forWhom, setForWhom] = useState<'self' | 'other'>('self');
  const [done, setDone] = useState<Reservation | null>(null);

  const med = byId(s.medicines, medId);
  const ph = byId(s.pharmacies, pharmacyId);
  if (!med || !ph) return null;

  if (done) {
    return (
      <SheetBody>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Icon ios="checkmark.circle.fill" md="check_circle" color={c.green} size={44} />
          <Eyebrow color={c.green}>U rezervua</Eyebrow>
          <Text style={st.code} maxFontSizeMultiplier={1.2} accessibilityLabel={`Kodi ${done.code.split('').join(' ')}`}>
            {done.code}
          </Text>
          <Muted style={{ textAlign: 'center' }}>
            Tregoja këtë kod farmacistit te {ph.name}. Barnatorja e mban barin 2 orë.
          </Muted>
        </View>
        <Button
          label="Shih rezervimin"
          variant="green"
          onPress={() => {
            router.back();
            router.push({ pathname: '/patient/reservation/[id]', params: { id: done.id } });
          }}
        />
        <Button
          label="Ndaje kodin"
          variant="ghost"
          onPress={() => share(`Kodi i marrjes për ${med.name}: ${done.code} (${ph.name}, ${ph.address})`)}
        />
      </SheetBody>
    );
  }

  return (
    <SheetBody>
      <Eyebrow>Rezervo te {ph.name}</Eyebrow>
      <MedLabel name={med.name} strength={med.strength} form={med.form} rx={med.rx} stripe={c.green} />
      <Muted>
        {ph.address} · {km(ph.km)} · {ph.hours}
      </Muted>

      <Eyebrow>Për kë?</Eyebrow>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Për mua" active={forWhom === 'self'} onPress={() => setForWhom('self')} />
        <Chip label="Për dikë tjetër" active={forWhom === 'other'} onPress={() => setForWhom('other')} />
      </View>

      {med.rx ? (
        <View style={st.rx}>
          <Icon ios="doc.text.fill" md="description" color={c.ink} size={20} />
          <Text style={st.rxText}>Ky bar jepet vetëm me recetë. Merre recetën me vete kur ta marrësh.</Text>
        </View>
      ) : null}

      <Button
        label="Konfirmo rezervimin"
        variant="green"
        onPress={() => {
          haptic.success();
          setDone(
            reserve({ medId: med.id, pharmacyId: ph.id, patientId: user.id, patientName: shortName(user.name), forWhom }),
          );
        }}
      />
      <Muted style={{ fontSize: 13, textAlign: 'center' }}>Paguan në barnatore kur e merr.</Muted>
    </SheetBody>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    code: { fontFamily: f.display, fontSize: 64, lineHeight: 70, letterSpacing: 10, color: c.ink },
    rx: { flexDirection: 'row', gap: 10, backgroundColor: c.amberSoft, borderRadius: 12, padding: 12 },
    rxText: { flex: 1, fontFamily: f.body, fontSize: 15, lineHeight: 21, color: c.ink },
  }),
);
