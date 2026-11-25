// Sheet: confirm a doctor appointment, then offer "add to calendar".
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { Button, Eyebrow, Icon, Muted, SheetBody } from '@/components/ui';
import { bookAppointment, getDoctor, startOfDay, type Appointment, type User } from '@/data/api';
import { dayLabel, hhmm, relativeDay, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { addToCalendar } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { f, makeStyles, useColors } from '@/theme';

export default function BookSheet() {
  const patient = usePatient();
  return patient ? <BookForm user={patient} /> : <LoginRequired reason="book" sheet />;
}

function BookForm({ user }: { user: User }) {
  const c = useColors();
  const st = useStyles();
  const params = useLocalSearchParams<{ doctorId: string; start: string; reason?: string }>();
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: doctor } = useQuery(() => getDoctor(params.doctorId), [params.doctorId]);
  const start = Number(params.start);
  if (!doctor || !start) return null;
  const when = `${relativeDay(startOfDay(start), startOfDay())} · ${hhmm(start)}`;

  return (
    <SheetBody>
      {booked ? (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Icon ios="checkmark.circle.fill" md="check_circle" color={c.blue} size={44} />
          <Eyebrow color={c.blue}>Termini u caktua</Eyebrow>
        </View>
      ) : (
        <Eyebrow color={c.blue}>Konfirmo terminin</Eyebrow>
      )}

      <Text style={st.when} maxFontSizeMultiplier={1.3}>
        {when}
      </Text>
      <Text style={st.name}>{doctor.name}</Text>
      <Muted>
        {doctor.specialty} · {doctor.clinic} · {dayLabel(start)}
      </Muted>
      {params.reason ? <Muted>Arsyeja: {params.reason}</Muted> : null}
      <Muted>Vizita {doctor.price} €, paguhet në ordinancë.</Muted>

      {booked ? (
        <>
          <Button
            label="Shto në kalendar"
            variant="ghost"
            icon={<Icon ios="calendar.badge.plus" md="event_available" size={20} />}
            onPress={() =>
              addToCalendar({
                title: `Vizitë: ${doctor.name}`,
                start,
                location: `${doctor.clinic}, ${doctor.address}, Mitrovicë`,
                notes: params.reason ? `Arsyeja: ${params.reason}` : undefined,
              })
            }
          />
          <Button
            label="Te terminet e mia"
            variant="blue"
            onPress={() => {
              router.dismissAll();
              router.navigate('/patient/mine');
            }}
          />
        </>
      ) : (
        <Button
          label="Cakto terminin"
          variant="blue"
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            const res = await bookAppointment({
              doctorId: doctor.id,
              patientId: user.id,
              patientName: shortName(user.name),
              start,
              reason: params.reason ?? '',
            });
            setBusy(false);
            if (res.ok) {
              haptic.success();
              setBooked(res.appointment);
              return;
            }
            // Somebody booked this slot first.
            haptic.error();
            Alert.alert('Ky orar u zu', 'Dikush e caktoi para teje. Zgjidh një orë tjetër.');
            router.back();
          }}
        />
      )}
    </SheetBody>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    when: { fontFamily: f.display, fontSize: 40, lineHeight: 44, color: c.blue, textTransform: 'uppercase' },
    name: { fontFamily: f.bodyBold, fontSize: 19, color: c.ink },
  }),
);
