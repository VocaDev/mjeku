import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Empty, Icon, Muted, Pill, Screen, Segmented, Skeleton } from '@/components/ui';
import { listVerifications, type VerificationItem, type VerificationStatus } from '@/data/api';
import { dayLabel, timeAgo } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

const TABS: { label: string; status: VerificationStatus }[] = [
  { label: 'Në pritje', status: 'pending' },
  { label: 'Të miratuara', status: 'verified' },
  { label: 'Të refuzuara', status: 'rejected' },
];

const LATE_MS = 24 * 3_600_000;

export default function Verifications() {
  const c = useColors();
  const st = useStyles();
  const now = useNow();
  const [tab, setTab] = useState(0);
  const status = TABS[tab].status;
  const { data, refresh } = useQuery(() => listVerifications(status), [status]);
  const { refreshing, onRefresh } = useRefresh(refresh);

  const open = (item: VerificationItem) =>
    router.push({ pathname: '/admin/verification', params: { kind: item.kind, id: item.id } });

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Segmented values={TABS.map((t) => t.label)} index={tab} onChange={setTab} />
      {status === 'pending' ? <Muted>Çdo kërkesë verifikohet brenda një dite pune. Më e vjetra është e para.</Muted> : null}

      {!data ? <Skeleton lines={2} /> : null}
      {data && !data.length ? (
        <Empty
          title={status === 'pending' ? 'Radha është bosh' : 'Asgjë këtu'}
          text={status === 'pending' ? 'Kur një barnatore ose mjek regjistrohet, e sheh këtu.' : undefined}
        />
      ) : null}

      {data?.map((item) => {
        const isLate = item.status === 'pending' && now - item.submittedAt > LATE_MS;
        return (
          <Card key={`${item.kind}-${item.id}`} onPress={() => open(item)} style={st.row} accessibilityLabel={item.name}>
            <View style={[st.icon, { backgroundColor: item.kind === 'pharmacy' ? c.greenSoft : c.blueSoft }]}>
              <Icon
                ios={item.kind === 'pharmacy' ? 'cross.case.fill' : 'stethoscope'}
                md={item.kind === 'pharmacy' ? 'local_pharmacy' : 'stethoscope'}
                size={22}
                color={item.kind === 'pharmacy' ? c.green : c.blue}
              />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.name} numberOfLines={1}>
                {item.name}
              </Text>
              <Muted>{item.subtitle}</Muted>
              <Muted style={{ fontSize: 13 }}>
                {item.status === 'pending'
                  ? timeAgo(item.submittedAt)
                  : `${item.status === 'verified' ? 'Miratuar' : 'Refuzuar'} ${dayLabel(item.decidedAt ?? item.submittedAt)}`}
              </Muted>
            </View>
            {isLate ? <Pill label="VONESË" color={c.red} bg={c.redSoft} /> : null}
            <Icon ios="chevron.right" md="chevron_right" size={18} color={c.grey} />
          </Card>
        );
      })}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    name: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
  }),
);
