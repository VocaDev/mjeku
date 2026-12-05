import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { TopTitle } from '@/components/nav';
import { useUser } from '@/auth/AuthContext';
import { usePendingKeys } from '@/components/Toast';
import { Card, Empty, ErrorState, Muted, Screen, Skeleton } from '@/components/ui';
import { listDoctorAppointments, listFreeSlots, startOfDay, type AppointmentStatus } from '@/data/api';
import { dayLabel, freeSlotsLabel, hhmm } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { makeStyles, sys, type } from '@/theme';

const STATUS: Record<AppointmentStatus, string> = {
  booked: 'I caktuar', arrived: 'Erdhi', done: 'Kryer', noshow: 'Nuk erdhi', cancelled: 'I anuluar',
};
const MARKS = ['arrived', 'done', 'noshow'] as const;

export default function DoctorWeek() {
  const st = useStyles();
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const now = useNow();
  const today = startOfDay(now);
  const pending = usePendingKeys();
  const { data, error, refresh } = useQuery(async () => {
    const bounds = Array.from({ length: 8 }, (_, i) => {
      const day = new Date(today);
      day.setDate(day.getDate() + i);
      return day.getTime();
    });
    const [visits, slots] = await Promise.all([
      listDoctorAppointments(docId, today, bounds[7]),
      Promise.all(bounds.slice(0, 7).map((day) => listFreeSlots(docId, day))),
    ]);
    return {
      docId, today,
      days: slots.map((free, i) => ({
        day: bounds[i],
        free: free.length,
        list: visits.filter((a) => a.start >= bounds[i] && a.start < bounds[i + 1]),
      })),
    };
  }, [docId, today, now]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const days = data?.docId === docId && data.today === today ? data.days : undefined;

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Java">
        <Muted>7 ditët në vijim</Muted>
      </TopTitle>
      {!days ? (
        error ? <ErrorState actionVariant="blue" text="Java nuk u ngarkua. Kontrollo lidhjen dhe provo përsëri." onRetry={() => void onRefresh()} />
          : <><Skeleton lines={2} /><Skeleton lines={2} /></>
      ) : (
        <>
          {!days.some(({ list, free }) => list.length || free) ? (
            <Empty actionVariant="blue" title="Asnjë termin ose orar i lirë" text="Cakto ditët dhe orët e punës."
              actionLabel="Ndrysho orarin" onAction={() => router.navigate('/doctor/hours')} />
          ) : null}
          {days.map(({ day, list, free }) => (
            <Card key={day} style={st.card} onPress={() => router.navigate({ pathname: '/doctor', params: { day: String(day) } })}
              accessibilityLabel={dayLabel(day) + ', ' + list.length + (list.length === 1 ? ' termin, ' : ' termine, ') + freeSlotsLabel(free)}>
              <View style={st.heading}>
                <Text style={st.day} maxFontSizeMultiplier={1.3}>{dayLabel(day)}</Text>
                <Muted style={st.free}>{freeSlotsLabel(free)}</Muted>
              </View>
              {list.length ? list.map((a) => {
                const status = MARKS.find((mark) => pending.has('doctor:' + mark + ':' + a.id)) ?? a.status;
                return (
                  <View key={a.id} style={st.visit}>
                    <Text style={st.time}>{hhmm(a.start)}</Text>
                    <View style={st.person}>
                      <Text style={st.name}>{a.patientName}</Text>
                      <Muted>{STATUS[status]}</Muted>
                    </View>
                  </View>
                );
              }) : <Muted>Asnjë termin i caktuar.</Muted>}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  card: { gap: 6 },
  heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
  day: { ...type.section, flexShrink: 1, color: c.ink },
  free: { color: c.blueText },
  visit: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 4 },
  time: { ...sys.heavy, fontSize: 18, fontVariant: ['tabular-nums'], color: c.muted },
  person: { flex: 1, minWidth: 0 },
  name: { ...type.body, color: c.ink },
}));
