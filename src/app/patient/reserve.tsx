import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { SheetFrame } from '@/components/SheetFrame';
import { Button, Chip, Empty, ErrorState, FormIcon, formLabel, Icon, Muted, Notice, SheetBody, Skeleton, Title } from '@/components/ui';
import { DataError, getMedicine, getPharmacy, reserve, rxStatus, type User } from '@/data/api';
import { shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, radius, sys, type, useColors } from '@/theme';

function dismiss() {
  if (router.canGoBack()) router.back();
  else router.replace('/patient');
}

export default function ReserveSheet() {
  const patient = usePatient();
  const { medId, pharmacyId } = useLocalSearchParams<{ medId: string; pharmacyId: string }>();
  const content = patient ? (
    <ReserveForm key={`${patient.id}:${medId}:${pharmacyId}`} user={patient} medId={medId} pharmacyId={pharmacyId} />
  ) : (
    <LoginRequired reason="reserve" sheet />
  );
  return <SheetFrame>{content}</SheetFrame>;
}

function ReserveForm({ user, medId, pharmacyId }: { user: User; medId: string; pharmacyId: string }) {
  const c = useColors();
  const st = useStyles();
  const [forWhom, setForWhom] = useState<'self' | 'other'>('self');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  const sending = useRef(false);
  const details = useQuery(async () => {
    const [med, pharmacy] = await Promise.all([getMedicine(medId), getPharmacy(pharmacyId)]);
    return { med, pharmacy };
  }, [medId, pharmacyId]);

  const med = details.data?.med;
  const pharmacy = details.data?.pharmacy;
  const send = async () => {
    if (!med || !pharmacy || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(undefined);
    try {
      const reservation = await reserve({
        medId: med.id,
        pharmacyId: pharmacy.id,
        patientId: user.id,
        patientName: shortName(user.name),
        forWhom,
      });
      haptic.success();
      // The way back from a new ticket is the home, not the medicine sheet this one was opened from.
      router.dismissTo('/patient');
      router.push({ pathname: '/patient/reservation/[id]', params: { id: reservation.id } });
    } catch (error) {
      sending.current = false;
      setBusy(false);
      // These two say what to do next; "try again" would not help.
      setFailed(error instanceof DataError && (error.code === 'pharmacy-closed' || error.code === 'limit-reached')
        ? error.message : 'Rezervimi nuk u dërgua. Provo përsëri.');
    }
  };

  return (
    <SheetBody>
      {details.error && !details.data ? (
        <ErrorState onRetry={details.refresh} />
      ) : !details.data ? (
        <Skeleton />
      ) : !med || !pharmacy ? (
        <Empty title="Rezervimi nuk mund të hapet" text="Kthehu te lista dhe zgjidh një barnatore." />
      ) : (
        <>
          <View style={st.head}>
            <FormIcon form={med.form} size={64} />
            <View style={st.headText}>
              <Title style={st.title}>Rezervo {med.name} {med.strength}</Title>
              <Muted>{pharmacy.name} · {pharmacy.address}</Muted>
            </View>
          </View>
          <View>
            <Text style={st.label}>Sasia</Text>
            <Muted>1 kuti · {formLabel(med.form)}</Muted>
          </View>
          <View style={st.recipient}>
            <Text style={st.label}>Për kë?</Text>
            <View style={st.chips}>
              <Chip label="Për mua" active={forWhom === 'self'} onPress={() => setForWhom('self')} />
              <Chip label="Për dikë tjetër" active={forWhom === 'other'} onPress={() => setForWhom('other')} />
            </View>
          </View>
          {rxStatus(med) === 'yes' ? <Notice tone="warn" text="Ky bar jepet vetëm me recetë. Merre recetën me vete kur ta marrësh." /> : null}
          {rxStatus(med) === 'unknown' ? <Notice tone="warn" text="Pyet farmacistin nëse ky bar kërkon recetë." /> : null}
          <View style={st.info}>
            <Icon ios="clock" md="schedule" color={c.greenText} size={22} />
            <Text style={st.infoText}>
              Përgjigjja vjen brenda 60 minutave. Pas konfirmimit, bari të pret <Text style={st.bold}>2 orë</Text>, ose deri në mbyllje nëse ajo vjen më herët.
            </Text>
          </View>
          {failed ? <Notice tone="error" text={failed} /> : null}
          <Button label="Dërgo rezervimin" variant="green" disabled={busy} onPress={send} />
        </>
      )}
      <Button label="Anulo" variant="link" small disabled={busy} onPress={dismiss} />
    </SheetBody>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headText: { flex: 1 },
  title: { fontSize: 22, lineHeight: 29, marginBottom: 4 },
  label: { ...type.body, ...sys.bold, color: c.ink },
  recipient: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  info: { flexDirection: 'row', gap: 12, backgroundColor: c.card2, borderColor: c.line, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', padding: 16 },
  infoText: { ...type.meta, color: c.ink, flex: 1 },
  bold: { ...sys.bold },
}));
