import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TopTitle } from '@/components/nav';
import { verificationKey } from '@/components/admin/keys';
import { usePendingKeys } from '@/components/Toast';
import { Card, Empty, ErrorState, Icon, Muted, Pill, Screen, Segmented, Skeleton } from '@/components/ui';
import { listVerifications, type VerificationItem, type VerificationStatus } from '@/data/api';
import { dayLabel, timeAgo } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const TABS: { label: string; status: VerificationStatus }[] = [
  { label: 'Në pritje', status: 'pending' },
  { label: 'Miratuar', status: 'verified' },
  { label: 'Refuzuar', status: 'rejected' },
];

const LATE_MS = 24 * 3_600_000;

export default function Verifications() {
  const c = useColors();
  const st = useStyles();
  const now = useNow();
  const pendingKeys = usePendingKeys();
  const [tab, setTab] = useState(0);
  const { data, error, refresh } = useQuery(
    () => Promise.all(TABS.map((t) => listVerifications(t.status))),
    [],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);

  // Requests being approved or refused leave the queue at once and show up in their new list when the write is done.
  const lists = (data ?? []).map((list, index) =>
    index === 0 ? list.filter((item) => !pendingKeys.has(verificationKey(item.kind, item.id))) : list,
  );
  const list = lists[tab];
  const status = TABS[tab].status;

  const open = (item: VerificationItem) =>
    router.push({ pathname: '/admin/verification', params: { kind: item.kind, id: item.id } });

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Verifikimet" />
      <Segmented
        values={TABS.map((t, i) => (lists[i] ? `${t.label} (${lists[i].length})` : t.label))}
        index={tab}
        onChange={setTab}
      />
      {status === 'pending' ? <Muted>Çdo kërkesë verifikohet brenda një dite pune. Më e vjetra është e para.</Muted> : null}

      {!data ? (
        error ? <ErrorState onRetry={() => void onRefresh()} /> : <><Skeleton lines={2} /><Skeleton lines={2} /></>
      ) : !list.length ? (
        status === 'pending' ? (
          <Empty
            title="Radha është bosh"
            text="Kur një barnatore ose mjek regjistrohet, e sheh këtu."
            icon={<Icon ios="checkmark.circle.fill" md="check_circle" color={c.greenText} size={36} />}
          />
        ) : (
          <Empty
            title={status === 'verified' ? 'Asnjë e miratuar ende' : 'Asnjë e refuzuar'}
            text="Vendimet e tua shfaqen këtu."
            actionLabel="Shih radhën"
            onAction={() => setTab(0)}
          />
        )
      ) : (
        list.map((item) => {
          const late = item.status === 'pending' && now - item.submittedAt > LATE_MS;
          const pharmacy = item.kind === 'pharmacy';
          return (
            <Card
              key={`${item.kind}-${item.id}`}
              onPress={() => open(item)}
              accessibilityLabel={`${item.name}, ${pharmacy ? 'barnatore' : 'mjek'}${late ? ', me vonesë' : ''}`}
              style={st.row}>
              <View style={[st.icon, { backgroundColor: pharmacy ? c.greenSoft : c.blueSoft }]}>
                <Icon
                  ios={pharmacy ? 'storefront' : 'stethoscope'}
                  md={pharmacy ? 'storefront' : 'stethoscope'}
                  size={24}
                  color={pharmacy ? c.greenText : c.blueText}
                />
              </View>
              <View style={st.details}>
                <Text style={st.name} maxFontSizeMultiplier={1.4}>{item.name}</Text>
                <Muted>{item.subtitle}</Muted>
                <Muted>
                  {item.status === 'pending'
                    ? `Dorëzuar ${timeAgo(item.submittedAt)}`
                    : `${item.status === 'verified' ? 'Miratuar' : 'Refuzuar'} ${dayLabel(item.decidedAt ?? item.submittedAt)}`}
                </Muted>
                {late ? <Pill label="Me vonesë" color={c.red} bg={c.redSoft} /> : null}
              </View>
              <Icon ios="chevron.right" md="chevron_right" size={20} color={c.muted} />
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: touch.primary },
    icon: { width: touch.min, height: touch.min, borderRadius: radius.button, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
    details: { flex: 1, gap: 2 },
    name: { ...type.body, ...sys.bold, color: c.ink },
  }),
);
