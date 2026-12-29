import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin } from '@/auth/gate';
import { dayWord, downloadCalendar, timesLike, type MoveParams } from '@/components/doctors/booking';
import { longDate, whenPhrase, whenTitle } from '@/components/doctors/dates';
import { endOf, isOpen, ownVisit, stillAt } from '@/components/doctors/day';
import { Field } from '@/components/Field';
import { LoginRequired } from '@/components/LoginRequired';
import { SheetFrame } from '@/components/SheetFrame';
import {
  Avatar, Body, Button, ButtonPair, EmptyState, ErrorState, Group, LoadingRows, Meta, Notice, Row, Segmented, SheetBody, SlotRow, Title,
} from '@/components/ui';
import {
  bookAppointment, getDoctor, listPatientAppointments, rescheduleAppointment, startOfDay, type Appointment, type Doctor, type User,
} from '@/data/api';
import { hhmm, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useMutation, useQuery } from '@/lib/useApi';
import { space } from '@/theme';

/** The reason is one short line in the database, and the name of another person goes in front of it. */
const REASON_LENGTH = 120;
const NAME_LENGTH = 40;

type Params = { doctorId: string; start: string; reason?: string; who?: string } & MoveParams;

const dismiss = () => router.canGoBack() ? router.back() : router.replace('/patient/doctors');
const showMine = () => {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/patient/mine');
};

export default function BookSheet() {
  const patient = usePatient();
  const params = useLocalSearchParams<Params>();
  const { doctorId, start, move } = params;
  const content = patient ? (
    <BookForm key={`${patient.id}:${doctorId}:${start}:${move ?? ''}`} user={patient} {...params} />
  ) : <LoginRequired reason="book" sheet />;
  return (
    <SheetFrame>
      {/* A small phone with large text: the native sheet does not scroll by itself. */}
      {Platform.OS === 'web' ? content : <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>{content}</ScrollView>}
    </SheetFrame>
  );
}

function BookForm({ user, doctorId, start: startParam, reason: typedReason, who, move, from }: Params & { user: User }) {
  const wanted = Number(startParam);
  const valid = !!doctorId && wanted > 0 && !Number.isNaN(new Date(wanted).getTime());
  const [start, setStart] = useState(wanted);
  const [forOther, setForOther] = useState(!!who);
  const [name, setName] = useState(who ?? '');
  const [reason, setReason] = useState(typedReason?.trim() ?? '');
  const [nameMissing, setNameMissing] = useState(false);
  const [booked, setBooked] = useState<Appointment>();
  /** Free times close to the one somebody else just took. */
  const [others, setOthers] = useState<{ taken: number; slots: number[] }>();
  const [refused, setRefused] = useState<{ text: string; final?: boolean }>();
  /** The answer to the last try was lost and the list could not be read: the next tap looks there first. */
  const [unsure, setUnsure] = useState(false);

  const details = useQuery(() => (valid ? getDoctor(doctorId) : Promise.resolve(null)), [doctorId, valid]);
  // Only a warning: without this list the appointment can still be booked.
  const mine = useQuery(() => listPatientAppointments(user.id), [user.id]);
  const write = useMutation((time: number, text: string) => move ? rescheduleAppointment(move, time) : bookAppointment({
    doctorId, patientId: user.id, patientName: shortName(user.name), start: time, reason: text,
  }));
  /** What the patient's own list says about this hour, read again from the server. */
  const check = useMutation(async (time: number) => ownVisit(await listPatientAppointments(user.id), { doctorId, start: time, move }) ?? null);
  const pending = write.pending || check.pending;
  const doctor = details.data;

  if (!valid || doctor === null) {
    return (
      <SheetBody>
        <EmptyState tone="blue" title="Kjo orë nuk hapet" text="Kthehu te mjekët dhe zgjidh një orë të lirë." actionLabel="Shfaq mjekët"
          onAction={() => router.replace('/patient/doctors')} />
      </SheetBody>
    );
  }
  if (!doctor) {
    return (
      <SheetBody>
        {details.error ? <ErrorState title="Termini nuk u ngarkua" text={details.failure?.message} onRetry={() => void details.retry()} /> : <LoadingRows count={3} leading="avatar" />}
        <Button label="Mbyll" variant="text" tone="neutral" size="small" onPress={dismiss} />
      </SheetBody>
    );
  }
  if (booked) return <Booked appointment={booked} doctor={doctor} moved={!!move} />;
  // Back in the browser, or forward again, shows this form after its work is done. It must not book or move a second time.
  if (!pending && mine.data) {
    if (move ? !stillAt(mine.data, { move, from }) : ownVisit(mine.data, { doctorId, start })) {
      return (
        <SheetBody>
          <EmptyState tone="blue" title={move ? 'Ora ka ndryshuar tashmë' : 'E ke caktuar tashmë'}
            text={move ? 'Terminin e gjen me orën e re te terminet e tua.' : `${whenTitle(start, startOfDay())}, ${doctor.name}.`}
            actionLabel="Terminet e mia" onAction={showMine} secondaryLabel="Mbyll" onSecondary={dismiss} />
        </SheetBody>
      );
    }
  }

  const today = startOfDay();
  const minutes = doctor.workingHours.slotMinutes;
  const end = start + minutes * 60_000;
  const clash = mine.data?.find((a) => a.id !== move && isOpen(a) && a.start < end && endOf(a) > start);
  const taken = others?.taken === start;
  const prefix = forOther ? `Për ${name.trim()}` : '';

  const submit = async () => {
    if (pending || taken) return;
    if (forOther && !name.trim()) return setNameMissing(true);
    setRefused(undefined);
    const text = [prefix, reason.trim()].filter(Boolean).join(': ').slice(0, REASON_LENGTH);
    const done = (appointment: Appointment) => {
      haptic.success();
      setBooked(appointment);
    };
    if (unsure) {
      const found = await check.run(start);
      if (found.ok && found.value) return done(found.value);
      haptic.error();
      setUnsure(!found.ok);
      return setRefused({ text: found.ok ? `Termini nuk u ${move ? 'zhvendos' : 'caktua'}. Provo përsëri.` : found.message });
    }
    const result = await write.run(start, text);
    if (result.ok && result.value.ok) return done(result.value.appointment);
    const lost = !result.ok && (result.code === 'network' || result.code === 'unknown');
    if (result.ok || lost) {
      // The hour may be taken by this same patient: the answer to an earlier try can be the only thing that was lost.
      const own = await check.run(start);
      if (own.ok && own.value) return done(own.value);
      if (lost && !own.ok) {
        haptic.error();
        setUnsure(true);
        return setRefused({ text: `Lidhja u ndërpre dhe nuk dihet nëse termini u ${move ? 'zhvendos' : 'caktua'}. Kontrolloje para se ta provosh përsëri.` });
      }
    }
    haptic.error();
    if (result.ok) {
      // Somebody was faster. Everything typed stays, and the nearest other times are one tap away.
      return setOthers({ taken: start, slots: await timesLike(doctorId, start, today).catch(() => []) });
    }
    if (result.code === 'not-signed-in') return openLogin('book');
    setRefused(move && result.code === 'not-allowed'
      ? { text: 'Ky termin nuk zhvendoset më. Ora ndryshohet deri 2 orë para fillimit.', final: true }
      : { text: result.code === 'limit-reached' ? 'Mund të kesh deri në 5 termine të ardhshme dhe të caktosh deri në 10 në orë.' : result.message });
  };

  const allTimes = () => {
    const href = {
      pathname: '/patient/doctor/[id]',
      params: {
        id: doctorId, day: String(startOfDay(start)), ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(forOther && name.trim() ? { who: name.trim() } : {}), ...(move ? { move, from } : {}),
      },
    } as const;
    if (router.canDismiss()) router.dismissTo(href);
    else router.replace(href);
  };

  return (
    <SheetBody>
      <View>
        <Title>{whenTitle(start, today)}</Title>
        <Body>{longDate(start)}, {hhmm(start)} deri {hhmm(end)}</Body>
        {move && Number(from) > 0 ? <Meta>Zëvendëson terminin e tanishëm, {whenPhrase(Number(from), today)}.</Meta> : null}
      </View>
      <DoctorLine doctor={doctor} />

      {others && taken ? (
        <View style={styles.others}>
          <Notice tone="error" text={`Ora ${hhmm(others.taken)} sapo u zu nga dikush tjetër.${others.slots.length ? ' Zgjidh një tjetër:' : " Këtë javë s'ka më orë të lirë."}`} />
          {others.slots.length ? (
            <SlotRow label={dayWord(others.slots[0], today)} of={doctor.name} slots={others.slots.map((t) => ({ key: t, label: hhmm(t) }))} onSelect={setStart} />
          ) : null}
          <Button label={others.slots.length ? 'Shfaq të gjitha orët' : 'Shko te mjeku'} variant="text" tone="blue" size="small" style={styles.start} onPress={allTimes} />
        </View>
      ) : null}

      {move ? null : (
        <>
          <Segmented accessibilityLabel="Për kë është termini?" values={['Për mua', 'Për dikë tjetër']} index={forOther ? 1 : 0}
            onChange={(i) => { setForOther(i === 1); setNameMissing(false); }} />
          {forOther ? (
            <Field label="Kush vjen te mjeku?" placeholder="Emri dhe mbiemri" value={name} maxLength={NAME_LENGTH} editable={!pending} autoCapitalize="words"
              error={nameMissing ? 'Shkruaj emrin, që mjeku të dijë kë pret.' : undefined} onChangeText={(text) => { setName(text); setNameMissing(false); }} />
          ) : null}
          <Field label="Arsyeja (nuk është e detyrueshme)" placeholder="P.sh. kontroll i tensionit" value={reason} editable={!pending}
            maxLength={REASON_LENGTH - (forOther ? NAME_LENGTH + 6 : 0)} onChangeText={setReason} />
        </>
      )}

      {clash ? <Notice tone="warn" text={`Në këtë orë ke edhe një termin: ${clash.doctor.name}, ${hhmm(clash.start)}.`} /> : null}
      {refused ? <Notice tone="error" text={refused.text} /> : null}
      <View style={styles.actions}>
        {refused?.final ? <Button label="Shiko terminet e mia" variant="blue" onPress={showMine} /> : (
          <Button label={unsure ? 'Kontrollo terminin' : move ? 'Zhvendose terminin' : clash ? 'Caktoje gjithsesi' : 'Cakto terminin'} variant="blue" busy={pending}
            disabled={taken || (!mine.data && !mine.error)} onPress={() => void submit()} />
        )}
        <Button label="Mbyll" variant="text" tone="neutral" disabled={pending} onPress={dismiss} />
      </View>
    </SheetBody>
  );
}

function DoctorLine({ doctor }: { doctor: Doctor }) {
  return (
    <Group>
      <Row leading={<Avatar name={doctor.name} />} title={doctor.name}
        meta={[`${doctor.clinic}, ${doctor.address}`, doctor.price > 0 && `Vizita ${doctor.price}\u00a0€, paguhet në ordinancë`]} />
    </Group>
  );
}

function Booked({ appointment, doctor, moved }: { appointment: Appointment; doctor: Doctor; moved: boolean }) {
  const [failed, setFailed] = useState(false);
  const saveCalendar = async () => {
    setFailed(false);
    const event = {
      title: `Vizitë: ${doctor.name}`,
      location: `${doctor.clinic}, ${doctor.address}`,
      startDate: new Date(appointment.start),
      endDate: new Date(endOf(appointment)),
      notes: appointment.reason || undefined,
    };
    try {
      if (Platform.OS === 'web') downloadCalendar({ id: appointment.id, ...event });
      else await createEventInCalendarAsync(event);
    } catch {
      setFailed(true);
    }
  };
  return (
    <SheetBody>
      <View accessibilityLiveRegion="polite">
        <Title>{moved ? 'Termini u zhvendos' : 'Termini u caktua'}</Title>
        <Body>{longDate(appointment.start)}, {hhmm(appointment.start)} deri {hhmm(endOf(appointment))}</Body>
        {appointment.reason ? <Meta>{appointment.reason}</Meta> : null}
      </View>
      <DoctorLine doctor={doctor} />
      {moved ? <Meta>Nëse e kishe në kalendar, fshije orën e vjetër.</Meta> : null}
      {failed ? <Notice tone="error" text="Kalendari nuk u hap. Provo përsëri, ose shënoje vetë." /> : null}
      <ButtonPair>
        <Button label="Terminet e mia" variant="blue" onPress={showMine} />
        <Button label="Në kalendar" variant="tonal" accessibilityLabel="Shto terminin në kalendar" onPress={() => void saveCalendar()} />
      </ButtonPair>
      {/* The page behind it is the choice of a new time, which is over. */}
      <Button label="Mbyll" variant="text" tone="neutral"
        onPress={moved ? () => router.dismissTo({ pathname: '/patient/visit/[id]', params: { id: appointment.id } }) : dismiss} />
    </SheetBody>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  others: { gap: space[12] },
  start: { alignSelf: 'flex-start' },
  actions: { gap: space[4] },
});
