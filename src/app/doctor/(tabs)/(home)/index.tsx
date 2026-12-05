import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { AppointmentPill } from '@/components/status';
import { SwipeRow } from '@/components/SwipeRow';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Button, Card, Empty, Eyebrow, Muted, Screen, SectionTitle, Skeleton, Stat } from '@/components/ui';
import { getDoctor, listDoctorAppointments, listFreeSlots, setAppointmentStatus, startOfDay, type Appointment } from '@/data/api';
import { dayLabel, firstName, greeting, hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, fixed, makeStyles, useColors } from '@/theme';

const DAY = 86_400_000;

export default function DoctorToday() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const now = useNow();
  const docId = user.linkedId ?? 'd1';
  const today = startOfDay();
  const { data, refresh } = useQuery(
    () => Promise.all([listDoctorAppointments(docId, today, today + DAY), listFreeSlots(docId, today), getDoctor(docId)]),
    [docId, today, now],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);

  const [todays = [], slots = [], doctor] = data ?? [];
  const done = todays.filter((a) => a.status === 'done').length;
  const free = slots.length;
  const next = todays.find((a) => (a.status === 'booked' || a.status === 'arrived') && a.start > now);
  // A patient can be marked only once the appointment has started. Until then a booked one has nothing to do.
  const started = (a: Appointment) => a.start <= now;
  const markable = (a: Appointment) => a.status === 'booked' && started(a);

  const set = (a: Appointment, status: 'arrived' | 'noshow' | 'done') => {
    if (status === 'done') haptic.success();
    else if (status === 'noshow') haptic.warning();
    else haptic.tick();
    void setAppointmentStatus(a.id, status);
  };

  const actions = (a: Appointment) => {
    if (markable(a)) {
      return (
        <>
          <Text style={st.unmarked}>Ora e terminit ka ardhur: shëno nëse pacienti erdhi.</Text>
          <View style={st.actions}>
            <Button label="Erdhi" small variant="blue" onPress={() => set(a, 'arrived')} />
            <Button label="Nuk erdhi" small variant="ghost" onPress={() => set(a, 'noshow')} />
          </View>
        </>
      );
    }
    if (a.status === 'arrived') {
      return (
        <View style={st.actions}>
          <Button label="Përfundo vizitën" small variant="blue" onPress={() => set(a, 'done')} />
        </View>
      );
    }
    return null;
  };

  const menu = (a: Appointment) => {
    if (markable(a)) {
      showActions(`${hhmm(a.start)} · ${a.patientName}`, [
        { label: 'Erdhi', onPress: () => set(a, 'arrived') },
        { label: 'Nuk erdhi', onPress: () => set(a, 'noshow'), destructive: true },
      ]);
    } else if (a.status === 'arrived') {
      showActions(`${hhmm(a.start)} · ${a.patientName}`, [{ label: 'Përfundo vizitën', onPress: () => set(a, 'done') }]);
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Eyebrow color={c.blue}>
        {greeting()}, {firstName(user.name)} · {dayLabel(now)}
      </Eyebrow>

      <VerificationBanner status={doctor?.verification} note={doctor?.license?.note} who="doctor" />

      <View style={st.stats}>
        <Stat value={todays.length} label="Termine sot" color={c.blue} />
        <Stat value={done} label="Të kryera" color={c.green} />
        <Stat value={free} label="Termine të lira" />
      </View>

      {next ? (
        <Card style={st.next}>
          <Eyebrow color={fixed.white}>Në vijim · {hhmm(next.start)}</Eyebrow>
          <Text style={st.nextName} maxFontSizeMultiplier={1.3}>
            {next.patientName}
          </Text>
          <Text style={st.nextReason}>{next.reason || 'Pa arsye të shënuar'}</Text>
        </Card>
      ) : null}

      <SectionTitle>Dita</SectionTitle>
      {refreshing || !data ? (
        <>
          <Skeleton lines={2} />
          <Skeleton lines={2} />
        </>
      ) : todays.length ? (
        todays.map((a) => {
          const isNext = a.id === next?.id;
          const item = (
            <View style={st.row}>
              <Text style={[st.time, a.status === 'done' && { color: c.grey }]} maxFontSizeMultiplier={1.3}>
                {hhmm(a.start)}
              </Text>
              <View style={[st.rail, isNext && { backgroundColor: c.blue }]} />
              <Card
                style={[st.item, isNext && { borderColor: c.blue, borderWidth: 2 }]}
                onLongPress={markable(a) || a.status === 'arrived' ? () => menu(a) : undefined}
                footer={actions(a)}>
                <View style={st.rowBetween}>
                  <Text style={st.name}>{a.patientName}</Text>
                  <AppointmentPill status={a.status} />
                </View>
                <Muted>{a.reason || 'Pa arsye të shënuar'}</Muted>
              </Card>
            </View>
          );
          if (markable(a))
            return (
              <SwipeRow key={a.id} label="Erdhi" color={c.blue} onAction={() => set(a, 'arrived')}>
                {item}
              </SwipeRow>
            );
          if (a.status === 'arrived')
            return (
              <SwipeRow key={a.id} label="Përfundo" color={c.green} onAction={() => set(a, 'done')}>
                {item}
              </SwipeRow>
            );
          return <View key={a.id}>{item}</View>;
        })
      ) : (
        <Empty title="Asnjë termin sot" text="Pacientët mund të caktojnë termine në orët tuaja të lira." />
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    stats: { flexDirection: 'row', gap: 10 },
    next: { backgroundColor: c.blue, borderColor: c.blue, gap: 2 },
    nextName: { fontFamily: f.display, fontSize: 30, lineHeight: 34, color: fixed.white, textTransform: 'uppercase' },
    nextReason: { fontFamily: f.body, fontSize: 16, color: fixed.white, opacity: 0.85 },
    row: { flexDirection: 'row', gap: 10 },
    time: { fontFamily: f.display, fontSize: 18, color: c.ink, width: 48, paddingTop: 16 },
    rail: { width: 3, borderRadius: 2, backgroundColor: c.line },
    item: { flex: 1, gap: 4 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    name: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink, flex: 1 },
    actions: { flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' },
    unmarked: { fontFamily: f.bodyBold, fontSize: 14, color: c.ink, marginTop: 4 },
  }),
);
