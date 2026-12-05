import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { AppointmentPill, ReservationPill } from '@/components/status';
import { Button, Card, Empty, MedLabel, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import {
  byId,
  cancelReservation,
  closeRequest,
  isOpenReservation,
  setAppointmentStatus,
  useDemo,
} from '@/data/demo';
import { dayLabel, hhmm, km, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { addToCalendar, share, showActions } from '@/lib/native';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

export default function Mine() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const s = useDemo();
  const { refreshing, onRefresh } = useRefresh();
  const now = useNow();

  const requests = s.requests.filter((r) => r.patientId === user.id && r.status === 'open');
  const reservations = s.reservations.filter((r) => r.patientId === user.id);
  const appointments = s.appointments
    .filter((a) => a.patientId === user.id && a.status !== 'cancelled')
    .sort((a, b) => a.start - b.start);

  const nothing = !requests.length && !reservations.length && !appointments.length;

  if (refreshing) {
    return (
      <Screen refreshing onRefresh={onRefresh}>
        <Skeleton />
        <Skeleton lines={2} />
        <Skeleton lines={2} />
      </Screen>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      {nothing ? (
        <Empty
          title="Ende asgjë këtu"
          text="Kur rezervon një bar, dërgon një kërkesë ose cakton termin te mjeku, e sheh këtu."
        />
      ) : null}

      {requests.length ? <SectionTitle>Po kërkoj</SectionTitle> : null}
      {requests.map((r) => {
        const med = byId(s.medicines, r.medId);
        if (!med) return null;
        const yes = Object.entries(r.answers)
          .filter(([, a]) => a === 'has')
          .map(([pid]) => byId(s.pharmacies, pid))
          .filter((p) => !!p);
        return (
          <Card key={r.id} style={{ borderColor: c.amber }}>
            <MedLabel name={med.name} strength={med.strength} form={med.form} rx={med.rx} stripe={c.amber} />
            {yes.length ? (
              yes.map((p) => (
                <View key={p.id} style={st.answer}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.answerName}>{p.name} e ka</Text>
                    <Muted>{km(p.km)}</Muted>
                  </View>
                  <Button
                    label="Rezervo"
                    small
                    variant="green"
                    onPress={() =>
                      router.push({ pathname: '/patient/reserve', params: { medId: med.id, pharmacyId: p.id } })
                    }
                  />
                </View>
              ))
            ) : (
              <Muted>Ende pa përgjigje · dërguar {timeAgo(r.createdAt)}</Muted>
            )}
            <Button label="Mbyll kërkesën" small variant="ghost" onPress={() => closeRequest(r.id)} />
          </Card>
        );
      })}

      {reservations.length ? <SectionTitle>Rezervimet</SectionTitle> : null}
      {reservations.map((r) => {
        const med = byId(s.medicines, r.medId);
        const ph = byId(s.pharmacies, r.pharmacyId);
        if (!med || !ph) return null;
        const active = isOpenReservation(r);
        const open = () => router.push({ pathname: '/patient/reservation/[id]', params: { id: r.id } });
        return (
          <Card
            key={r.id}
            onPress={open}
            onLongPress={
              active
                ? () =>
                    showActions(med.name, [
                      ...(r.status === 'confirmed'
                        ? [
                            {
                              label: 'Ndaje kodin',
                              onPress: () => share(`Kodi i marrjes për ${med.name}: ${r.code} (${ph.name})`),
                            },
                          ]
                        : []),
                      {
                        label: 'Anulo rezervimin',
                        destructive: true,
                        onPress: () => {
                          haptic.warning();
                          cancelReservation(r.id);
                        },
                      },
                    ])
                : undefined
            }
            style={{ gap: 4 }}>
            <View style={st.rowBetween}>
              <Text style={st.medName}>{med.name}</Text>
              {r.status === 'confirmed' ? <Text style={st.code}>{r.code}</Text> : null}
            </View>
            <Muted>{ph.name}</Muted>
            <ReservationPill status={r.status} />
            {r.status === 'confirmed' && r.expiresAt ? <Muted>Merre deri në {hhmm(r.expiresAt)}</Muted> : null}
          </Card>
        );
      })}

      {appointments.length ? <SectionTitle>Terminet</SectionTitle> : null}
      {appointments.map((a) => {
        const d = byId(s.doctors, a.doctorId);
        if (!d) return null;
        const upcoming = a.status === 'booked' && a.start > now;
        const calendar = () =>
          addToCalendar({ title: `Vizitë: ${d.name}`, start: a.start, location: `${d.clinic}, ${d.address}, Mitrovicë` });
        const cancel = () => {
          haptic.warning();
          setAppointmentStatus(a.id, 'cancelled');
        };
        return (
          <Card
            key={a.id}
            style={{ gap: 4 }}
            onLongPress={
              upcoming
                ? () =>
                    showActions(d.name, [
                      { label: 'Shto në kalendar', onPress: calendar },
                      { label: 'Anulo terminin', destructive: true, onPress: cancel },
                    ])
                : undefined
            }>
            <View style={st.rowBetween}>
              <Text style={st.when}>
                {dayLabel(a.start)} · {hhmm(a.start)}
              </Text>
              <AppointmentPill status={a.status} />
            </View>
            <Text style={st.answerName}>{d.name}</Text>
            <Muted>
              {d.specialty} · {d.clinic}
            </Muted>
            {upcoming ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Button label="Në kalendar" small variant="ghost" style={{ flex: 1 }} onPress={calendar} />
                <Button label="Anulo" small variant="danger" style={{ flex: 1 }} onPress={cancel} />
              </View>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    answer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
    answerName: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
    medName: { fontFamily: f.display, fontSize: 20, color: c.ink, textTransform: 'uppercase', flex: 1 },
    code: { fontFamily: f.display, fontSize: 22, letterSpacing: 3, color: c.ink },
    when: { fontFamily: f.bodyBold, fontSize: 16, color: c.blue, flex: 1 },
  }),
);
