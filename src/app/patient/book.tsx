import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { bookingDate, bookingLabel, downloadCalendar, moveLabel, ReasonInput, type MoveParams } from '@/components/doctors/booking';
import { SlideIn } from '@/components/motion';
import { Button, Empty, ErrorState, Icon, Muted, Notice, SheetBody, Skeleton, Title } from '@/components/ui';
import { bookAppointment, getDoctor, rescheduleAppointment, startOfDay, type Appointment, type User } from '@/data/api';
import { dayLabel, hhmm, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, palettes } from '@/theme';

const dismiss = () => router.canGoBack() ? router.back() : router.replace('/patient/doctors');

export default function BookSheet() {
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  const patient = usePatient();
  const { doctorId, start, reason, move, from } = useLocalSearchParams<{ doctorId: string; start: string; reason?: string } & MoveParams>();
  const content = patient ? (
    <BookForm
      key={`${patient.id}:${doctorId}:${start}:${reason ?? ''}:${move ?? ''}`}
      user={patient}
      doctorId={doctorId}
      start={Number(start)}
      initialReason={reason}
      move={move && Number(from) > 0 ? { move, from } : undefined}
    />
  ) : (
    <LoginRequired reason="book" sheet />
  );

  if (Platform.OS !== 'web') {
    return (
      <>
        <Stack.Screen options={{ animation: reducedMotion ? 'none' : 'default' }} />
        <ScrollView keyboardShouldPersistTaps="handled" style={st.nativeScroll}>{content}</ScrollView>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <View style={st.backdrop}>
        <SlideIn from="bottom" duration={340} style={st.webSheet}>
          <View style={st.grabber} aria-hidden />
          <ScrollView keyboardShouldPersistTaps="handled">{content}</ScrollView>
        </SlideIn>
      </View>
    </>
  );
}

function BookForm({ user, doctorId, start, initialReason, move }: {
  user: User;
  doctorId: string;
  start: number;
  initialReason?: string;
  /** Set when the patient is moving an appointment instead of booking a new one. */
  move?: MoveParams;
}) {
  const [reason, setReason] = useState(initialReason?.trim() ?? '');
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'slot-taken' | 'not-allowed' | 'failed' | null>(null);
  const [calendarFailed, setCalendarFailed] = useState(false);
  const submitting = useRef(false);
  const valid = !!doctorId && start > 0 && !Number.isNaN(new Date(start).getTime());
  const details = useQuery(() => valid ? getDoctor(doctorId) : Promise.resolve(null), [doctorId, valid]);
  const doctor = details.data;

  const chooseAnotherTime = () => {
    const note = reason.trim();
    const href = {
      pathname: '/patient/doctor/[id]',
      params: { id: doctorId, day: String(startOfDay(start)), ...(note ? { reason: note } : {}), ...move },
    } as const;
    if (router.canDismiss()) router.dismissTo(href);
    else router.replace(href);
  };

  const submit = async () => {
    if (!doctor || submitting.current || error === 'slot-taken' || error === 'not-allowed') return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = move?.move ? await rescheduleAppointment(move.move, start) : await bookAppointment({
        doctorId: doctor.id,
        patientId: user.id,
        patientName: shortName(user.name),
        start,
        reason: reason.trim(),
      });
      if (result.ok) {
        setBooked(result.appointment);
        haptic.success();
      } else {
        setError(result.reason);
        haptic.error();
      }
    } catch {
      submitting.current = false;
      setError('failed');
      haptic.error();
    } finally {
      setBusy(false);
    }
  };

  const showMine = () => {
    router.dismissAll();
    router.navigate('/patient/mine');
  };

  const saveCalendar = async () => {
    if (!booked || !doctor) return;
    setCalendarFailed(false);
    try {
      const title = `Vizitë: ${doctor.name}`;
      const location = `${doctor.clinic}, ${doctor.address}, Mitrovicë`;
      const startDate = new Date(booked.start);
      const endDate = new Date(booked.start + (booked.minutes ?? 30) * 60_000);
      const notes = booked.reason ? `Arsyeja: ${booked.reason}` : undefined;
      if (Platform.OS === 'web') {
        downloadCalendar({ id: booked.id, title, startDate, endDate, location, notes });
      } else {
        await createEventInCalendarAsync({ title, startDate, endDate, location, notes });
      }
    } catch {
      setCalendarFailed(true);
    }
  };

  return (
    <SheetBody>
      {!valid || doctor === null ? (
        <Empty actionVariant="blue" title="Termini nuk mund të hapet" text="Kthehu te mjekët dhe zgjidh një orar të lirë."
          actionLabel="Shfaq mjekët" onAction={() => router.replace('/patient/doctors')} />
      ) : details.error && !doctor ? (
        <ErrorState actionVariant="blue" title="Termini nuk u ngarkua" onRetry={details.refresh} />
      ) : !doctor ? (
        <Skeleton />
      ) : (
        <>
          <Title>{booked ? (move ? 'Termini u zhvendos' : 'Termini u caktua') : move ? moveLabel(start) : bookingLabel(start)}</Title>
          <View>
            <Muted>{doctor.name}</Muted>
            <Muted>{doctor.clinic}</Muted>
            <Muted>{bookingDate(start)} · {hhmm(start)}</Muted>
            {move ? <Muted>Më parë: {dayLabel(Number(move.from))} · {hhmm(Number(move.from))}</Muted> : null}
          </View>
          {booked?.reason || (!booked && initialReason?.trim()) ? (
            <Muted>Arsyeja: {booked?.reason ?? reason}</Muted>
          ) : !booked && !move ? (
            <ReasonInput value={reason} onChangeText={setReason} disabled={busy} />
          ) : null}
          <Muted>Vizita {doctor.price} €, paguhet në ordinancë.</Muted>
          {booked ? (
            <>
              {move ? <Muted>Nëse e kishe në kalendar, fshije orën e vjetër.</Muted> : null}
              {calendarFailed && <Notice tone="error" text="Kalendari nuk u hap. Provo përsëri ose shtoje terminin me dorë." />}
              <Button
                label="Shto në kalendar"
                variant="ghost"
                icon={<Icon ios="calendar.badge.plus" md="event_available" size={20} />}
                onPress={saveCalendar}
              />
              <Button label="Shiko terminet e mia" variant="blue" onPress={showMine} />
            </>
          ) : error === 'slot-taken' ? (
            <>
              <Notice tone="error" text="Ky orar sapo u zu. Zgjidh një orë tjetër." />
              <Button label="Zgjidh orë tjetër" variant="blue" onPress={chooseAnotherTime} />
            </>
          ) : error === 'not-allowed' ? (
            <>
              <Notice tone="error" text="Ky termin nuk mund të zhvendoset më. Ora ndryshohet deri 2 orë para fillimit." />
              <Button label="Shiko terminet e mia" variant="blue" onPress={showMine} />
            </>
          ) : (
            <>
              {error === 'failed' && <Notice tone="error" text={move ? 'Termini nuk u zhvendos. Provo përsëri.' : 'Termini nuk u caktua. Provo përsëri.'} />}
              <Button label={busy ? (move ? 'Po zhvendoset' : 'Po caktohet') : move ? moveLabel(start) : bookingLabel(start)} variant="blue" disabled={busy} onPress={submit} />
            </>
          )}
        </>
      )}
      {!booked && <Button label="Anulo" small variant="link" disabled={busy} onPress={dismiss} />}
    </SheetBody>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  nativeScroll: { flexGrow: 0 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: `${palettes.dark.paper}66` },
  webSheet: {
    width: '100%', maxWidth: 540, maxHeight: '100%', alignSelf: 'center', backgroundColor: c.card,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden',
  },
  grabber: { width: 40, height: 5, borderRadius: 3, borderCurve: 'continuous', marginTop: 10, alignSelf: 'center', backgroundColor: c.line },
}));
