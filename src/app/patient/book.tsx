import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { bookingDate, bookingLabel, ReasonInput } from '@/components/doctors/booking';
import { SlideIn } from '@/components/motion';
import { Button, Empty, ErrorState, Icon, Muted, Notice, SheetBody, Skeleton, Title } from '@/components/ui';
import { bookAppointment, getDoctor, startOfDay, type Appointment, type User } from '@/data/api';
import { hhmm, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, palettes } from '@/theme';

const dismiss = () => router.canGoBack() ? router.back() : router.replace('/patient/doctors');

export default function BookSheet() {
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  const patient = usePatient();
  const { doctorId, start, reason } = useLocalSearchParams<{ doctorId: string; start: string; reason?: string }>();
  const content = patient ? (
    <BookForm
      key={`${patient.id}:${doctorId}:${start}:${reason ?? ''}`}
      user={patient}
      doctorId={doctorId}
      start={Number(start)}
      initialReason={reason}
    />
  ) : (
    <>
      <LoginRequired reason="book" sheet />
      <SheetBody><Button label="Jo tani" small variant="link" onPress={dismiss} /></SheetBody>
    </>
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

function BookForm({ user, doctorId, start, initialReason }: { user: User; doctorId: string; start: number; initialReason?: string }) {
  const [reason, setReason] = useState(initialReason?.trim() ?? '');
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'slot-taken' | 'failed' | null>(null);
  const [calendarFailed, setCalendarFailed] = useState(false);
  const submitting = useRef(false);
  const valid = !!doctorId && start > 0 && !Number.isNaN(new Date(start).getTime());
  const details = useQuery(() => valid ? getDoctor(doctorId) : Promise.resolve(null), [doctorId, valid]);
  const doctor = details.data;

  const chooseAnotherTime = () => {
    const note = reason.trim();
    const href = {
      pathname: '/patient/doctor/[id]',
      params: { id: doctorId, day: String(startOfDay(start)), ...(note ? { reason: note } : {}) },
    } as const;
    if (router.canDismiss()) router.dismissTo(href);
    else router.replace(href);
  };

  const submit = async () => {
    if (!doctor || submitting.current || error === 'slot-taken') return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await bookAppointment({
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
        <Empty title="Termini nuk mund të hapet" text="Kthehu te mjekët dhe zgjidh një orar të lirë."
          actionLabel="Shfaq mjekët" onAction={() => router.replace('/patient/doctors')} />
      ) : details.error && !doctor ? (
        <ErrorState title="Termini nuk u ngarkua" onRetry={details.refresh} />
      ) : !doctor ? (
        <Skeleton />
      ) : (
        <>
          <Title>{booked ? 'Termini u caktua' : bookingLabel(start)}</Title>
          <View>
            <Muted>{doctor.name}</Muted>
            <Muted>{doctor.clinic}</Muted>
            <Muted>{bookingDate(start)} · {hhmm(start)}</Muted>
          </View>
          {booked?.reason || (!booked && initialReason?.trim()) ? (
            <Muted>Arsyeja: {booked?.reason ?? reason}</Muted>
          ) : !booked ? (
            <ReasonInput value={reason} onChangeText={setReason} disabled={busy} />
          ) : null}
          <Muted>Vizita {doctor.price} €, paguhet në ordinancë.</Muted>
          {booked ? (
            <>
              {calendarFailed && <Notice tone="error" text="Kalendari nuk u hap. Provo përsëri ose shtoje terminin me dorë." />}
              <Button
                label="Shto në kalendar"
                variant="ghost"
                icon={<Icon ios="calendar.badge.plus" md="event_available" size={20} />}
                onPress={saveCalendar}
              />
              <Button label="Te terminet e mia" variant="blue" onPress={() => {
                router.dismissAll();
                router.navigate('/patient/mine');
              }} />
            </>
          ) : error === 'slot-taken' ? (
            <>
              <Notice tone="error" text="Ky orar sapo u zu. Zgjidh një orë tjetër." />
              <Button label="Zgjidh orë tjetër" variant="blue" onPress={chooseAnotherTime} />
            </>
          ) : (
            <>
              {error === 'failed' && <Notice tone="error" text="Termini nuk u caktua. Provo përsëri." />}
              <Button label={busy ? 'Po caktohet' : bookingLabel(start)} variant="blue" disabled={busy} onPress={submit} />
            </>
          )}
        </>
      )}
      {!booked && <Button label="Anulo" small variant="link" disabled={busy} onPress={dismiss} />}
    </SheetBody>
  );
}

function downloadCalendar(event: { id: string; title: string; startDate: Date; endDate: Date; location: string; notes?: string }) {
  const timestamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/[;,]/g, '\\$&');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mjeku//Terminet//SQ', 'BEGIN:VEVENT',
    `UID:${escape(event.id)}@mjeku`,
    `DTSTAMP:${timestamp(new Date())}`,
    `DTSTART:${timestamp(event.startDate)}`, `DTEND:${timestamp(event.endDate)}`,
    `SUMMARY:${escape(event.title)}`, `LOCATION:${escape(event.location)}`,
    ...(event.notes ? [`DESCRIPTION:${escape(event.notes)}`] : []),
    'END:VEVENT', 'END:VCALENDAR', '',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'termini.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const useStyles = makeStyles((c) => StyleSheet.create({
  nativeScroll: { flexGrow: 0 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: `${palettes.dark.paper}66` },
  webSheet: {
    width: '100%', maxWidth: 540, maxHeight: '100%', alignSelf: 'center', backgroundColor: c.card,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden',
  },
  grabber: { width: 40, height: 5, borderRadius: 3, marginTop: 10, alignSelf: 'center', backgroundColor: c.line },
}));
