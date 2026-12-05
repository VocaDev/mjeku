import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { verificationKey } from '@/components/admin/keys';
import { NotificationsButton } from '@/components/NotificationsButton';
import { usePendingKeys } from '@/components/Toast';
import { Body, Button, Card, ErrorState, Icon, Muted, Pill, Screen, SectionTitle, Skeleton, Stat, Title } from '@/components/ui';
import { getAdminSummary, listVerifications } from '@/data/api';
import { firstName, greeting, timeAgo } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, type, useColors } from '@/theme';

const LATE_MS = 24 * 3_600_000;

export default function AdminHome() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const now = useNow();
  const pendingKeys = usePendingKeys();
  const { data, error, refresh } = useQuery(() => Promise.all([getAdminSummary(), listVerifications('pending')]), []);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [summary, all = []] = data ?? [];

  // A request that is being approved or refused is already off the list, before the write is done.
  const queue = all.filter((item) => !pendingKeys.has(verificationKey(item.kind, item.id)));
  const waiting = queue.length;
  const oldest = queue[0];
  const late = queue.filter((item) => now - item.submittedAt > LATE_MS).length;
  const pharmacies = queue.filter((item) => item.kind === 'pharmacy').length;
  const doctors = waiting - pharmacies;
  const openQueue = () => router.navigate('/admin/verify');

  return (
    <Screen header={false} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={st.header}>
        <View style={st.heading}>
          <Title>Paneli</Title>
          <Muted>{greeting()}, {firstName(user.name)}</Muted>
        </View>
        <NotificationsButton />
      </View>

      {!data ? (
        error ? <ErrorState onRetry={() => void onRefresh()} /> : <><Skeleton lines={3} /><Skeleton lines={2} /></>
      ) : (
        <>
          <SectionTitle>Çka kërkon veprim</SectionTitle>
          <Card style={waiting ? { borderColor: c.amber, borderWidth: 2 } : undefined}>
            {waiting ? (
              <>
                <View style={st.row}>
                  <Text style={st.count} maxFontSizeMultiplier={1.4}>
                    {waiting} {waiting === 1 ? 'verifikim' : 'verifikime'} në pritje
                  </Text>
                  {late ? <Pill label={`${late} me vonesë`} color={c.red} bg={c.redSoft} /> : null}
                </View>
                <Muted>{pharmacies} barnatore · {doctors} mjekë</Muted>
                {oldest ? <Muted>Më e vjetra: {oldest.name}, {timeAgo(oldest.submittedAt)}</Muted> : null}
                <Button label="Hap radhën" variant="green" onPress={openQueue} style={st.action} />
              </>
            ) : (
              <View style={st.row}>
                <Icon ios="checkmark.circle.fill" md="check_circle" color={c.greenText} size={28} />
                <View style={st.heading}>
                  <Body style={{ fontFamily: f.bodyBold }}>Asgjë nuk pret</Body>
                  <Muted>Kur një barnatore ose mjek regjistrohet, shfaqet këtu.</Muted>
                </View>
              </View>
            )}
          </Card>

          <SectionTitle>Platforma</SectionTitle>
          <View style={st.stats}>
            <Stat value={summary?.activePharmacies ?? '–'} label="Barnatore aktive" color={c.greenText} />
            <Stat value={summary?.activeDoctors ?? '–'} label="Mjekë aktivë" color={c.blueText} />
          </View>
          <View style={st.stats}>
            <Stat value={summary?.openRequests ?? '–'} label="Kërkesa të hapura" color={c.amberText} />
            <Stat value={summary?.medicines ?? '–'} label="Barna në katalog" />
          </View>
          <Muted>Vetëm numra të grumbulluar, pa të dhëna pacientësh.</Muted>
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    heading: { flex: 1, flexShrink: 1 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
    count: { ...type.section, flexShrink: 1 },
    action: { marginTop: 8 },
    stats: { flexDirection: 'row', gap: 10 },
  }),
);
