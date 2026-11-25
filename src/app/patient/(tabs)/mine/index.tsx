import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { AppointmentPill, ReservationPill } from '@/components/status';
import { Button, Card, Empty, MedLabel, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import {
  cancelAppointment,
  cancelReservation,
  closeRequest,
  isOpenReservation,
  listPatientAppointments,
  listPatientRequests,
  listPatientReservations,
  type User,
} from '@/data/api';
import { dayLabel, hhmm, km, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { addToCalendar, share, showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

export default function Mine() {
  const patient = usePatient();
  // Keyed by person, so one patient never sees what was loaded for another.
  return patient ? <MineList key={patient.id} user={patient} /> : <LoginRequired reason="mine" />;
}

function MineList({ user }: { user: User }) {
  const c = useColors();
  const st = useStyles();
  const { coords } = useLocation();
  const { data, refresh } = useQuery(
    () =>
      Promise.all([
        listPatientRequests(user.id),
        listPatientReservations(user.id),
        listPatientAppointments(user.id),
      ]),
    [user.id],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);
  const now = useNow();

  const [requests = [], reservations = [], appointments = []] = data ?? [];
  const nothing = !requests.length && !reservations.length && !appointments.length;

  if (refreshing || !data) {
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
        const med = r.medicine;
        const yes = r.haveIt;
        return (
          <Card key={r.id} style={{ borderColor: c.amber }}>
            <MedLabel name={med.name} strength={med.strength} form={med.form} rx={med.rx} stripe={c.amber} />
            {yes.length ? (
              yes.map((p) => (
                <View key={p.id} style={st.answer}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.answerName}>{p.name} e ka</Text>
                    <Muted>{km(distanceKm(coords, p))}</Muted>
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
            <Button label="Mbyll kërkesën" small variant="ghost" onPress={() => void closeRequest(r.id)} />
          </Card>
        );
      })}

      {reservations.length ? <SectionTitle>Rezervimet</SectionTitle> : null}
      {reservations.map((r) => {
        const med = r.medicine;
        const ph = r.pharmacy;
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
                          void cancelReservation(r.id);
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
        const d = a.doctor;
        const upcoming = a.status === 'booked' && a.start > now;
        const calendar = () =>
          addToCalendar({ title: `Vizitë: ${d.name}`, start: a.start, location: `${d.clinic}, ${d.address}, Mitrovicë` });
        const cancel = () => {
          haptic.warning();
          void cancelAppointment(a.id);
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
            }
            footer={
              upcoming ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <Button label="Në kalendar" small variant="ghost" style={{ flex: 1 }} onPress={calendar} />
                  <Button label="Anulo" small variant="danger" style={{ flex: 1 }} onPress={cancel} />
                </View>
              ) : null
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
