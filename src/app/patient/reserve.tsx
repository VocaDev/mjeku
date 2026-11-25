// Sheet: send a reservation. The pharmacy confirms it, and only then the pickup code shows.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { Button, Chip, Eyebrow, Icon, MedLabel, Muted, SheetBody } from '@/components/ui';
import { getMedicine, getPharmacy, reserve, type Reservation, type User } from '@/data/api';
import { km, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, makeStyles, useColors } from '@/theme';

export default function ReserveSheet() {
  const patient = usePatient();
  return patient ? <ReserveForm user={patient} /> : <LoginRequired reason="reserve" sheet />;
}

function ReserveForm({ user }: { user: User }) {
  const c = useColors();
  const st = useStyles();
  const { medId, pharmacyId } = useLocalSearchParams<{ medId: string; pharmacyId: string }>();
  const { coords } = useLocation();
  const [forWhom, setForWhom] = useState<'self' | 'other'>('self');
  const [sent, setSent] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: med } = useQuery(() => getMedicine(medId), [medId]);
  const { data: ph } = useQuery(() => getPharmacy(pharmacyId), [pharmacyId]);
  if (!med || !ph) return null;

  if (sent) {
    return (
      <SheetBody>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Icon ios="clock.fill" md="schedule" color={c.amber} size={44} />
          <Eyebrow>U dërgua</Eyebrow>
          <Text style={st.big}>Pret konfirmimin</Text>
          <Muted style={{ textAlign: 'center' }}>
            {ph.name} e konfirmon rezervimin. Pastaj të shfaqet kodi i marrjes, dhe bari mbahet për ty 2 orë.
          </Muted>
        </View>
        <Button
          label="Shih rezervimin"
          variant="green"
          onPress={() => {
            router.back();
            router.push({ pathname: '/patient/reservation/[id]', params: { id: sent.id } });
          }}
        />
      </SheetBody>
    );
  }

  return (
    <SheetBody>
      <Eyebrow>Rezervo te {ph.name}</Eyebrow>
      <MedLabel name={med.name} strength={med.strength} form={med.form} rx={med.rx} stripe={c.green} />
      <Muted>
        {ph.address} · {km(distanceKm(coords, ph))} · {ph.hours}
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
        label="Dërgo rezervimin"
        variant="green"
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          const reservation = await reserve({
            medId: med.id,
            pharmacyId: ph.id,
            patientId: user.id,
            patientName: shortName(user.name),
            forWhom,
          });
          setBusy(false);
          haptic.success();
          setSent(reservation);
        }}
      />
      <Muted style={{ fontSize: 13, textAlign: 'center' }}>
        Barnatorja e konfirmon rezervimin. Paguan në barnatore kur e merr.
      </Muted>
    </SheetBody>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    big: { fontFamily: f.display, fontSize: 30, color: c.ink, textTransform: 'uppercase' },
    rx: { flexDirection: 'row', gap: 10, backgroundColor: c.amberSoft, borderRadius: 12, padding: 12 },
    rxText: { flex: 1, fontFamily: f.body, fontSize: 15, lineHeight: 21, color: c.ink },
  }),
);
