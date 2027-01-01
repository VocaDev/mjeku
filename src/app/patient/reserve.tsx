import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { pharmacyLine, pharmacyNow } from '@/components/patient/words';
import { SheetFrame } from '@/components/SheetFrame';
import {
  Button, EmptyState, ErrorState, FormIcon, formLabel, Group, LoadingRows, Meta, Notice, Row, rxLabel, Segmented, SheetBody, Title,
} from '@/components/ui';
import { getMedicine, getPharmacy, reserve, rxStatus, type User } from '@/data/api';
import { shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useMutation, useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { space } from '@/theme';

function dismiss() {
  if (router.canGoBack()) router.back();
  else router.replace('/patient');
}

export default function ReserveSheet() {
  const patient = usePatient();
  const { medId, pharmacyId } = useLocalSearchParams<{ medId: string; pharmacyId: string }>();
  return (
    <SheetFrame>
      {patient ? <ReserveForm key={`${patient.id}:${medId}:${pharmacyId}`} user={patient} medId={medId} pharmacyId={pharmacyId} />
        : <LoginRequired reason="reserve" sheet />}
    </SheetFrame>
  );
}

function ReserveForm({ user, medId, pharmacyId }: { user: User; medId: string; pharmacyId: string }) {
  const { coords } = useLocation();
  const now = useNow();
  const [forWhom, setForWhom] = useState<'self' | 'other'>('self');
  const { run, pending, failure } = useMutation(reserve);
  const { data, failure: unread, retry } = useQuery(async () => {
    const [medicine, pharmacy] = await Promise.all([getMedicine(medId), getPharmacy(pharmacyId)]);
    return { medicine, pharmacy };
  }, [medId, pharmacyId]);

  if (!data) {
    return (
      <SheetBody>
        {unread ? <ErrorState text={unread.message} onRetry={() => void retry()} /> : <LoadingRows count={2} leading="thumb" />}
        <Button label="Mbyll" variant="text" tone="neutral" onPress={dismiss} />
      </SheetBody>
    );
  }
  const { medicine, pharmacy } = data;
  if (!medicine || !pharmacy) {
    return (
      <SheetBody>
        <EmptyState title="Kjo barnatore s'e jep dot tani" text="Kthehu te lista dhe zgjidh një tjetër." actionLabel="Kthehu" onAction={dismiss} />
      </SheetBody>
    );
  }

  const { open, opens } = pharmacyNow(pharmacy, now);
  const send = async () => {
    const sent = await run({ medId, pharmacyId, patientId: user.id, patientName: shortName(user.name), forWhom });
    if (!sent.ok) {
      haptic.error();
      return;
    }
    haptic.success();
    // The way back from a new ticket is the home, not the medicine page this one was opened from.
    router.dismissTo('/patient');
    router.push({ pathname: '/patient/reservation/[id]', params: { id: sent.value.id } });
  };

  return (
    <SheetBody>
      <Title>Ta rezervojmë?</Title>
      <Group>
        <Row leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`} meta={`1 kuti, ${formLabel(medicine.form).toLowerCase()}`} />
        <Row title={pharmacy.name} meta={[pharmacy.address, pharmacyLine(pharmacy, coords, now)]} />
      </Group>
      <View style={styles.who}>
        <Meta>Për kë është bari?</Meta>
        <Segmented accessibilityLabel="Për kë është bari?" values={['Për mua', 'Për dikë tjetër']} index={forWhom === 'self' ? 0 : 1}
          onChange={(index) => setForWhom(index ? 'other' : 'self')} />
      </View>
      {rxStatus(medicine) === 'yes' ? <Notice tone="warn" text="Jepet vetëm me recetë. Merre recetën me vete." /> : null}
      {rxStatus(medicine) === 'unknown' ? <Notice tone="warn" text={`${rxLabel(medicine)}.`} /> : null}
      <Meta>Barnatorja përgjigjet brenda 60 minutave. Pastaj bari të pret 2 orë, ose deri në mbyllje. Paguan kur ta marrësh.</Meta>
      {open ? null : <Notice tone="error" text={`${pharmacy.name} është mbyllur. ${opens}.`} />}
      {failure ? <Notice tone="error" text={failure.message} /> : null}
      <View style={styles.actions}>
        <Button label="Dërgo rezervimin" variant="green" busy={pending} disabled={!open} onPress={() => void send()} />
        <Button label="Jo tani" variant="text" tone="neutral" disabled={pending} onPress={dismiss} />
      </View>
    </SheetBody>
  );
}

const styles = StyleSheet.create({
  who: { gap: space[8] },
  actions: { gap: space[4] },
});
