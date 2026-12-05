import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Button, Card, Eyebrow, Muted, Pill, Screen, SectionTitle, Skeleton, Stat } from '@/components/ui';
import { getAdminSummary, listVerifications } from '@/data/api';
import { firstName, greeting, timeAgo } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

const LATE_MS = 24 * 3_600_000;

export default function AdminHome() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const now = useNow();
  const { data, refresh } = useQuery(() => Promise.all([getAdminSummary(), listVerifications('pending')]), []);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [summary, queue = []] = data ?? [];

  const waiting = queue.length;
  const oldest = queue[0];
  const late = queue.filter((q) => now - q.submittedAt > LATE_MS).length;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Eyebrow>
        {greeting()}, {firstName(user.name)}
      </Eyebrow>

      <SectionTitle>Çka kërkon veprim</SectionTitle>
      {!data ? (
        <Skeleton lines={3} />
      ) : (
        <Card
          style={waiting ? { borderColor: c.amber, borderWidth: 2 } : undefined}
          onPress={() => router.push('/admin/verify')}
          footer={waiting ? <Button label="Hap radhën" variant="ink" small onPress={() => router.push('/admin/verify')} /> : null}>
          <View style={st.rowBetween}>
            <Text style={st.big} maxFontSizeMultiplier={1.3}>
              {waiting} {waiting === 1 ? 'verifikim' : 'verifikime'} në pritje
            </Text>
            {late ? <Pill label={`${late} VONESË`} color={c.red} bg={c.redSoft} /> : null}
          </View>
          <Muted>
            {summary?.pendingPharmacies ?? 0} barnatore · {summary?.pendingDoctors ?? 0} mjekë
          </Muted>
          {oldest ? (
            <Muted>
              Më e vjetra: {oldest.name}, {timeAgo(oldest.submittedAt)}
            </Muted>
          ) : (
            <Muted>Asnjë regjistrim nuk pret.</Muted>
          )}
        </Card>
      )}

      <SectionTitle>Platforma</SectionTitle>
      <View style={st.stats}>
        <Stat value={summary?.activePharmacies ?? '–'} label="Barnatore aktive" color={c.green} />
        <Stat value={summary?.activeDoctors ?? '–'} label="Mjekë aktivë" color={c.blue} />
      </View>
      <View style={st.stats}>
        <Stat value={summary?.openRequests ?? '–'} label="Kërkesa të hapura" color={c.amber} />
        <Stat value={summary?.medicines ?? '–'} label="Barna në katalog" />
      </View>
      <Muted style={{ fontSize: 13 }}>Vetëm numra të grumbulluar, pa të dhëna pacientësh.</Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    stats: { flexDirection: 'row', gap: 10 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    big: { fontFamily: f.display, fontSize: 24, lineHeight: 28, color: c.ink, textTransform: 'uppercase', flex: 1 },
  }),
);
