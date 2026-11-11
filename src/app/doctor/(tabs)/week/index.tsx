import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { AppointmentPill } from '@/components/status';
import { Card, Muted, Screen, SectionTitle } from '@/components/ui';
import { freeSlots, startOfDay, useDemo } from '@/data/demo';
import { dayLabel, hhmm, relativeDay } from '@/lib/format';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles } from '@/theme';

const DAY = 86_400_000;

export default function DoctorWeek() {
  const st = useStyles();
  const user = useUser();
  const s = useDemo();
  const { refreshing, onRefresh } = useRefresh();
  const docId = user.linkedId ?? 'd1';
  const today = startOfDay();

  const days = Array.from({ length: 7 }, (_, i) => today + i * DAY).filter((d) => new Date(d).getDay() !== 0);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Muted>7 ditët në vijim.</Muted>
      {days.map((d) => {
        const list = s.appointments
          .filter((a) => a.doctorId === docId && a.start >= d && a.start < d + DAY && a.status !== 'cancelled')
          .sort((a, b) => a.start - b.start);
        const free = freeSlots(s, docId, d).length;
        return (
          <View key={d} style={{ gap: 8 }}>
            <SectionTitle right={<Muted>{free} orë të lira</Muted>}>
              {relativeDay(d, today)} · {dayLabel(d).split(', ')[1]}
            </SectionTitle>
            {list.length ? (
              list.map((a) => (
                <Card key={a.id} style={st.row}>
                  <Text style={st.time} maxFontSizeMultiplier={1.3}>
                    {hhmm(a.start)}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{a.patientName}</Text>
                    <Muted>{a.reason || 'Pa arsye të shënuar'}</Muted>
                  </View>
                  <AppointmentPill status={a.status} />
                </Card>
              ))
            ) : (
              <Muted>Asnjë termin i caktuar.</Muted>
            )}
          </View>
        );
      })}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    time: { fontFamily: f.display, fontSize: 20, color: c.blue, width: 52 },
    name: { fontFamily: f.bodyBold, fontSize: 16, color: c.ink },
  }),
);
