// One appointment of the patient: when, where, and what can still be changed.
import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { downloadCalendar } from '@/components/doctors/booking';
import { cancelledText } from '@/components/doctors/day';
import { LoginRequired } from '@/components/LoginRequired';
import { Offline, PageHeader } from '@/components/patient/parts';
import { AppointmentStatusText } from '@/components/status';
import {
  Avatar, Body, Button, ButtonPair, distanceLabel, EmptyState, ErrorState, Group, LoadingRows, Meta, Notice, Row, Screen, Title, ValueRow,
} from '@/components/ui';
import { cancelAppointment, listPatientAppointments, RESCHEDULE_NOTICE_MS, startOfDay, type AppointmentDetail } from '@/data/api';
import { dayLabel, hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { call, directions } from '@/lib/native';
import { useMutation, useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { space } from '@/theme';

export default function VisitScreen() {
  const patient = usePatient();
  const { id } = useLocalSearchParams<{ id: string }>();
  return patient ? <VisitPage key={`${patient.id}:${id}`} id={id} patientId={patient.id} /> : <LoginRequired reason="mine" />;
}

function VisitPage({ id, patientId }: { id: string; patientId: string }) {
  const { data, failure, refresh } = useQuery(async () => (await listPatientAppointments(patientId)).find((visit) => visit.id === id) ?? null, [id, patientId]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <PageHeader />
      {data ? (
        <>
          <Offline failed={!!failure} onRetry={onRefresh} />
          <Visit visit={data} />
        </>
      ) : data === null ? (
        <EmptyState title="Termini nuk u gjet" text="Mund të caktosh një tjetër te mjekët." tone="blue" actionLabel="Gjej mjek" onAction={() => router.dismissTo('/patient/doctors')} />
      ) : failure ? <ErrorState text={failure.message} onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="avatar" count={3} />}
    </Screen>
  );
}

function Visit({ visit }: { visit: AppointmentDetail }) {
  const now = useNow();
  const { coords } = useLocation();
  const { run, pending, failure } = useMutation(cancelAppointment);
  const [asking, setAsking] = useState(false);
  const [calendarFailed, setCalendarFailed] = useState(false);
  const { id, start, minutes = 30, doctor, reason, status } = visit;
  const upcoming = status === 'booked' && start > now;
  const cancelled = status === 'cancelled';
  const why = cancelled ? cancelledText(visit) : undefined;

  const calendar = async () => {
    setCalendarFailed(false);
    const event = {
      title: `Vizitë: ${doctor.name}`,
      startDate: new Date(start),
      endDate: new Date(start + minutes * 60_000),
      location: `${doctor.clinic}, ${doctor.address}`,
    };
    try {
      if (Platform.OS === 'web') downloadCalendar({ id, ...event });
      else await createEventInCalendarAsync(event);
    } catch {
      setCalendarFailed(true);
    }
  };

  return (
    <>
      <View style={styles.heading}>
        <Title>{`${dayLabel(start)}, ${hhmm(start)}`}</Title>
        <AppointmentStatusText status={status} cancelledBy={visit.cancelledBy} />
        {why ? <Body>{why}</Body> : null}
      </View>
      <Group>
        <Row leading={<Avatar name={doctor.name} />} title={doctor.name} meta={doctor.specialty} chevron
          onPress={() => router.push({ pathname: '/patient/doctor/[id]', params: { id: doctor.id } })} />
        <ValueRow label="Vendi" value={`${doctor.clinic}, ${doctor.address}`} />
        <ValueRow label="Largësia" value={distanceLabel(distanceKm(coords, doctor))} />
        {reason ? <ValueRow label="Arsyeja" value={reason} /> : null}
      </Group>
      <View style={styles.actions}>
        <ButtonPair>
          <Button label="Rruga" variant="tonal" icon={{ ios: 'arrow.triangle.turn.up.right.diamond', md: 'directions' }} onPress={() => directions(doctor.clinic, doctor.address)} />
          <Button label="Telefono" variant="tonal" icon={{ ios: 'phone', md: 'call' }} onPress={() => call(doctor.phone)} />
        </ButtonPair>
        {cancelled && visit.cancelledBy !== 'profile' ? (
          <Button label="Cakto një termin tjetër" variant="blue" onPress={() => router.push({ pathname: '/patient/doctor/[id]', params: { id: doctor.id } })} />
        ) : null}
        {!upcoming ? null : asking ? (
          <View style={styles.question}>
            <View>
              <Body>Ta anulosh terminin?</Body>
              <Meta>Ora lirohet për të tjerët.</Meta>
            </View>
            {failure ? <Notice tone="error" text={failure.message} /> : null}
            <ButtonPair>
              <Button label="Jo, mbaje" variant="tonal" disabled={pending} onPress={() => setAsking(false)} />
              <Button label="Po, anuloje" variant="outline" busy={pending} onPress={() => void run(id).then((result) => {
                if (result.ok) haptic.light();
              })} />
            </ButtonPair>
          </View>
        ) : (
          <Group>
            {start - now >= RESCHEDULE_NOTICE_MS ? (
              <Row title="Ndrysho orën" chevron onPress={() => router.push({
                pathname: '/patient/doctor/[id]', params: { id: doctor.id, day: String(startOfDay(start)), move: id, from: String(start) },
              })} />
            ) : null}
            <Row title="Shto në kalendar" chevron onPress={() => void calendar()} />
            <Row title="Anulo terminin" destructive onPress={() => setAsking(true)} />
          </Group>
        )}
        {calendarFailed ? <Notice tone="error" text="Kalendari nuk u hap. Shtoje terminin me dorë." /> : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  heading: { gap: space[4], marginBottom: space[8] },
  actions: { gap: space[20], marginTop: space[8] },
  question: { gap: space[12] },
});
