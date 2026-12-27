import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { NotificationsButton } from '@/components/NotificationsButton';
import { TopTitle } from '@/components/nav';
import { usePatient } from '@/auth/AuthContext';
import { downloadCalendar } from '@/components/doctors/booking';
import { LoginRequired } from '@/components/LoginRequired';
import { SavedMedicinesSection } from '@/components/SavedMedicines';
import { AppointmentPill, ReservationPill } from '@/components/status';
import { showToast, ToastHost, usePendingKeys } from '@/components/Toast';
import {
  BigNumber, Body, Button, Card, Divider, Empty, ErrorState, FormIcon, formLabel, Icon, LinkText, MedLabel,
  Muted, Notice, Pill, Screen, Skeleton,
} from '@/components/ui';
import {
  cancelAppointment, cancelReservation, closeRequest, isOpenReservation, listPatientAppointments,
  listPatientRequests, listPatientReservations, RESCHEDULE_NOTICE_MS, type ActionResult, type AppointmentDetail,
  rxStatus, startOfDay, type PatientRequest, type ReservationDetail,
} from '@/data/api';
import { dayLabel, hhmm, km, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm, type Coords } from '@/lib/location';
import { share, showActions } from '@/lib/native';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { makeStyles, radius, space, sys, touch, type, useColors } from '@/theme';

const findMedicine = () => router.navigate('/patient');
const findDoctor = () => router.navigate('/patient/doctors');

export default function Mine() {
  const patient = usePatient();
  return patient ? <MineList key={patient.id} patientId={patient.id} /> : <LoginRequired reason="mine" />;
}

function MineList({ patientId }: { patientId: string }) {
  const c = useColors();
  const st = useStyles();
  const pendingKeys = usePendingKeys();
  const { coords } = useLocation();
  const now = useNow();
  const [historyOpen, setHistoryOpen] = useState(false);
  const saved = useSavedMedicines();
  const { data, error, refresh } = useQuery(
    () => Promise.all([
      listPatientReservations(patientId),
      listPatientRequests(patientId),
      listPatientAppointments(patientId),
    ]),
    [patientId],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);

  const [reservations = [], requests = [], appointments = []] = data ?? [];
  const ready = reservations.filter((r) => r.status === 'confirmed');
  const pending = reservations.filter((r) => r.status === 'pending');
  const activeRequests = requests.filter((r) => !pendingKeys.has(`request:${r.id}`));
  const upcoming = appointments.filter((a) => a.status === 'booked' && a.start > now);
  const closed = reservations.filter((r) => !isOpenReservation(r));
  const past = appointments.filter((a) => a.status !== 'booked' || a.start <= now).reverse();
  const hasActive = ready.length + pending.length + activeRequests.length + upcoming.length > 0;
  const hasHistory = closed.length + past.length > 0;

  return (
    <View style={st.screen}>
      <Screen large refreshing={refreshing} onRefresh={onRefresh}>
        <TopTitle title="Të miat" right={<NotificationsButton />} />
        {!data ? (
          error ? <ErrorState onRetry={onRefresh} /> : <><Skeleton /><Skeleton lines={2} /><Skeleton lines={2} /></>
        ) : (
          <>
            {ready.map((r) => <ReservationCard key={r.id} reservation={r} onChanged={refresh} />)}
            {pending.map((r) => <ReservationCard key={r.id} reservation={r} onChanged={refresh} />)}
            {activeRequests.map((r) => <RequestCard key={r.id} request={r} coords={coords} onChanged={refresh} />)}
            {upcoming.map((a) => <AppointmentCard key={a.id} appointment={a} upcoming movable={a.start - now >= RESCHEDULE_NOTICE_MS} onChanged={refresh} />)}
            <SavedMedicinesSection items={saved.items} />
            {!hasActive && !saved.items.length ? (
              <>
                <Empty title={hasHistory ? 'Asgjë aktive për momentin' : "Ende s'ke rezervime"}
                  text="Kur rezervon një bar ose cakton një termin, e gjen këtu."
                  actionLabel="Kërko një bar" onAction={findMedicine} />
                <LinkText label="Gjej mjek" onPress={findDoctor} />
              </>
            ) : null}
            {hasHistory ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: historyOpen }}
                  onPress={() => {
                    haptic.tick();
                    setHistoryOpen(!historyOpen);
                  }}
                  style={({ pressed }) => [st.history, pressed && { backgroundColor: c.line }]}>
                  <Icon ios="clock.arrow.circlepath" md="history" color={c.muted} />
                  <Text style={st.itemTitle} maxFontSizeMultiplier={1.4}>Historiku</Text>
                  <Icon ios={historyOpen ? 'chevron.up' : 'chevron.down'}
                    md={historyOpen ? 'expand_less' : 'expand_more'} color={c.muted} />
                </Pressable>
                {historyOpen ? (
                  <>
                    {closed.map((r) => <ReservationCard key={r.id} reservation={r} onChanged={refresh} />)}
                    {past.map((a) => <AppointmentCard key={a.id} appointment={a} onChanged={refresh} />)}
                  </>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </Screen>
      <ToastHost />
    </View>
  );
}

function ReservationCard({ reservation: r, onChanged }: {
  reservation: ReservationDetail;
  onChanged: () => Promise<void>;
}) {
  const c = useColors();
  const st = useStyles();
  const confirm = useCancel(() => cancelReservation(r.id), onChanged);
  const { medicine, pharmacy } = r;
  const ready = r.status === 'confirmed';
  const active = isOpenReservation(r);
  const open = () => router.push({ pathname: '/patient/reservation/[id]', params: { id: r.id } });

  return (
    <Card
      onPress={open}
      onLongPress={active && Platform.OS !== 'web' ? () => showActions(medicine.name, [
        ...(ready ? [{
          label: 'Ndaje kodin',
          onPress: () => share(`Kodi i marrjes për ${medicine.name}: ${r.code} (${pharmacy.name})`),
        }] : []),
        { label: 'Anulo rezervimin', destructive: true, onPress: confirm.ask },
      ]) : undefined}
      style={[st.striped, { borderLeftColor: ready ? c.green : active ? c.amber : c.field }]}
      footer={active ? (
        <CancelControls confirm={confirm} label="Anulo rezervimin" question="Ta anulosh rezervimin?"
          errorText="Rezervimi nuk u anulua. Provo përsëri." />
      ) : undefined}>
      <View style={st.heading}>
        <View style={st.withForm}>
          <FormIcon form={medicine.form} />
          <View style={st.formText}>
            <Text style={st.medicine} maxFontSizeMultiplier={1.4}>{medicine.name} {medicine.strength}</Text>
            <Muted>{formLabel(medicine.form)}</Muted>
          </View>
        </View>
        <ReservationPill status={r.status} />
      </View>
      <Muted>{pharmacy.name}</Muted>
      {ready ? (
        <>
          <Divider style={st.tear} />
          <View style={st.heading}>
            <View style={st.pickup}>
              <Muted>Kodi i marrjes</Muted>
              <BigNumber style={st.code}>{r.code}</BigNumber>
            </View>
            {r.expiresAt != null ? <Muted>Mbahet deri {hhmm(r.expiresAt)}</Muted> : null}
          </View>
        </>
      ) : null}
    </Card>
  );
}

function RequestCard({ request: r, coords, onChanged }: {
  request: PatientRequest;
  coords: Coords;
  onChanged: () => Promise<void>;
}) {
  const c = useColors();
  const st = useStyles();
  const { medicine, haveIt } = r;
  const replies = Object.keys(r.answers).length;
  const stop = () => {
    haptic.light();
    showToast({
      message: 'Kërkesa u ndal.',
      pendingKeys: [`request:${r.id}`],
      commit: async () => {
        const failure = 'Kërkesa nuk u ndal. Provo përsëri.';
        try {
          if (await closeRequest(r.id) !== 'ok') return failure;
          await onChanged();
        } catch {
          return failure;
        }
      },
    });
  };

  return (
    <Card style={{ backgroundColor: c.amberSoft, borderColor: c.line }}>
      <MedLabel name={medicine.name} strength={medicine.strength} form={medicine.form} rx={rxStatus(medicine) === 'yes'}
        stripe={c.amber}
        onPress={() => router.push({ pathname: '/patient/medicine-info', params: { id: medicine.id } })} />
      <View style={st.heading}>
        <Text style={st.itemTitle} maxFontSizeMultiplier={1.4}>Po kërkoj</Text>
        {replies > 0 ? <Pill label={`${replies} përgjigje`} color={c.amberText} bg={c.card} /> : null}
      </View>
      {!replies ? <Muted>Ende pa përgjigje · dërguar {timeAgo(r.createdAt)}</Muted>
        : !haveIt.length ? <Muted>Ende asnjë barnatore nuk e ka konfirmuar.</Muted> : null}
      {haveIt.map((pharmacy) => (
        <View key={pharmacy.id} style={st.reply}>
          <View style={st.heading}>
            <Muted>{km(distanceKm(coords, pharmacy))}</Muted>
            <Pill label="E kemi" color={c.greenText} bg={c.greenSoft} />
          </View>
          <Button label={`Rezervo te ${pharmacy.name}`} variant="green"
            onPress={() => router.push({
              pathname: '/patient/reserve',
              params: { medId: medicine.id, pharmacyId: pharmacy.id },
            })} />
        </View>
      ))}
      <Button label="Ndalo kërkesën" small variant="ghost" onPress={stop} />
    </Card>
  );
}

function AppointmentCard({ appointment: a, upcoming, movable, onChanged }: {
  appointment: AppointmentDetail;
  upcoming?: boolean;
  /** Still early enough to choose another time. */
  movable?: boolean;
  onChanged: () => Promise<void>;
}) {
  const c = useColors();
  const st = useStyles();
  const confirm = useCancel(() => cancelAppointment(a.id), onChanged);
  const [calendarError, setCalendarError] = useState(false);
  const d = a.doctor;

  const calendar = async () => {
    try {
      const event = {
        title: `Vizitë: ${d.name}`,
        startDate: new Date(a.start),
        endDate: new Date(a.start + (a.minutes ?? 30) * 60_000),
        location: `${d.clinic}, ${d.address}, Mitrovicë`,
      };
      if (Platform.OS === 'web') downloadCalendar({ id: a.id, ...event });
      else await createEventInCalendarAsync(event);
      setCalendarError(false);
    } catch {
      setCalendarError(true);
    }
  };

  return (
    <Card style={[st.striped, { borderLeftColor: c.blue }]}
      onLongPress={upcoming && Platform.OS !== 'web' ? () => showActions(d.name, [
        { label: 'Në kalendar', onPress: calendar },
        { label: 'Anulo terminin', destructive: true, onPress: confirm.ask },
      ]) : undefined}
      footer={upcoming ? (
        <>
          {calendarError ? (
            <Notice tone="info" text="Kalendari nuk u hap. Mund ta shtosh terminin me dorë." onClose={() => setCalendarError(false)} />
          ) : null}
          <CancelControls confirm={confirm} label="Anulo terminin" question="Ta anulosh terminin?"
            errorText="Termini nuk u anulua. Provo përsëri."
            leading={(
              <>
                {movable ? (
                  <Button label="Ndrysho orën" small variant="ghost" style={st.action}
                    onPress={() => router.push({
                      pathname: '/patient/doctor/[id]',
                      params: { id: a.doctorId, day: String(startOfDay(a.start)), move: a.id, from: String(a.start) },
                    })} />
                ) : null}
                <Button label="Në kalendar" small variant="ghost" style={st.action}
                  icon={<Icon ios="calendar.badge.plus" md="calendar_add_on" size={20} />} onPress={calendar} />
              </>
            )} />
        </>
      ) : undefined}>
      <View style={st.heading}>
        <Text style={st.itemTitle} maxFontSizeMultiplier={1.4}>{d.name}</Text>
        <AppointmentPill status={a.status} />
      </View>
      <Muted>{dayLabel(a.start)} · {hhmm(a.start)} · {d.clinic}</Muted>
      <Muted>{d.specialty}</Muted>
    </Card>
  );
}

function useCancel(action: () => Promise<ActionResult>, onChanged: () => Promise<void>) {
  const inFlight = useRef(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  return {
    open, busy, failed,
    ask: () => {
      haptic.warning();
      setFailed(false);
      setOpen(true);
    },
    dismiss: () => setOpen(false),
    confirm: async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      setBusy(true);
      setFailed(false);
      try {
        if (await action() !== 'ok') {
          setFailed(true);
          return;
        }
        await onChanged();
        setOpen(false);
        haptic.light();
      } catch {
        setFailed(true);
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
  };
}

function CancelControls({ confirm, label, question, errorText, leading }: {
  confirm: ReturnType<typeof useCancel>;
  label: string;
  question: string;
  errorText: string;
  leading?: ReactNode;
}) {
  const st = useStyles();
  return confirm.open ? (
    <View style={st.reply}>
      <Body>{question}</Body>
      {confirm.failed ? <Notice tone="error" text={errorText} /> : null}
      <View style={st.actions}>
        <Button label="Po, anuloje" small variant="danger" style={st.action} disabled={confirm.busy} onPress={confirm.confirm} />
        <Button label="Jo" small variant="ghost" style={st.action} disabled={confirm.busy} onPress={confirm.dismiss} />
      </View>
    </View>
  ) : (
    <View style={st.actions}>
      {leading}
      <Pressable accessibilityRole="button" onPress={confirm.ask}
        style={({ pressed }) => [st.action, st.cancel, pressed && { opacity: 0.75 }]}>
        <Text style={st.cancelText} maxFontSizeMultiplier={1.4}>{label}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  screen: { flex: 1 },
  striped: { borderLeftWidth: 8, gap: space[4] },
  heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: space[8] },
  withForm: { flexDirection: 'row', alignItems: 'center', gap: space[12], flexShrink: 1 },
  formText: { flexShrink: 1 },
  medicine: { ...type.medName, color: c.ink, flexShrink: 1 },
  itemTitle: { ...type.body, ...sys.bold, color: c.ink, flexShrink: 1 },
  tear: { height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.line, backgroundColor: 'transparent', marginVertical: space[4] },
  pickup: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8], flexShrink: 1 },
  code: { ...type.code, fontSize: 28, letterSpacing: 2 },
  reply: { gap: space[8], marginTop: space[8] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12], marginTop: space[4] },
  action: { flexGrow: 1, flexBasis: 122, flexShrink: 1 },
  cancel: { minHeight: touch.min, minWidth: touch.min, padding: space[8], alignItems: 'center', justifyContent: 'center' },
  cancelText: { ...type.meta, color: c.red, ...sys.bold, textAlign: 'center' },
  history: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12],
    backgroundColor: c.card2, borderColor: c.line, borderWidth: 1, borderRadius: radius.button, borderCurve: 'continuous',
    minHeight: touch.min, minWidth: touch.min, padding: space[12],
  },
}));
