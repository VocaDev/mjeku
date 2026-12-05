import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { AppointmentPill } from '@/components/status';
import { Card, Empty, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { listDoctorAppointments, listFreeSlots, startOfDay } from '@/data/api';
import { dayLabel, freeSlotsLabel, hhmm, relativeDay } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles } from '@/theme';

const DAY = 86_400_000;

export default function DoctorWeek() {
  const st = useStyles();
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const today = startOfDay();

  const days = Array.from({ length: 7 }, (_, i) => today + i * DAY);
  const { data, refresh } = useQuery(
    () =>
      Promise.all(
        days.map(async (d) => ({
          day: d,
          list: await listDoctorAppointments(docId, d, d + DAY),
          free: (await listFreeSlots(docId, d)).length,
        })),
      ),
    [docId, today],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Muted>7 ditët në vijim. Ditët pa orar dhe pa termine fshihen; orarin e ndryshon te tab-i Orari.</Muted>
      {!data ? (
        <>
          <Skeleton lines={2} />
          <Skeleton lines={2} />
        </>
      ) : null}
      {data && !data.some((x) => x.list.length || x.free) ? <Empty title="Asnjë ditë pune" text="Cakto ditët dhe orët e punës te tab-i Orari." /> : null}
      {data?.filter((x) => x.list.length || x.free).map(({ day: d, list, free }) => {
        return (
          <View key={d} style={{ gap: 8 }}>
            <SectionTitle right={<Muted>{freeSlotsLabel(free)}</Muted>}>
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
