import { router } from 'expo-router';
import { useState } from 'react';

import { verificationKey } from '@/components/admin/keys';
import { TopTitle } from '@/components/nav';
import { usePendingKeys } from '@/components/Toast';
import {
  EmptyState, ErrorState, FilterTabs, Group, Icon, LoadingRows, OfflineNote, Row, Screen, StatusText,
} from '@/components/ui';
import { listVerifications, type VerificationItem, type VerificationStatus } from '@/data/api';
import { dayLabel, timeAgo } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { useColors } from '@/theme';

type Tab = 'pending' | 'verified' | 'rejected';

const TABS: { key: Tab; label: string }[] = [
  { key: 'pending', label: 'Në pritje' },
  { key: 'verified', label: 'Miratuar' },
  { key: 'rejected', label: 'Refuzuar' },
];

const DECIDED: Record<VerificationStatus, string> = {
  pending: 'Dorëzuar', verified: 'Miratuar', rejected: 'Refuzuar', suspended: 'Pezulluar',
};

const EMPTY: Record<Tab, string> = {
  pending: 'Kur një barnatore ose mjek regjistrohet, e sheh këtu.',
  verified: 'Profilet e miratuara shfaqen këtu.',
  rejected: 'Kërkesat e refuzuara shfaqen këtu.',
};

const LATE_MS = 24 * 3_600_000;

export default function Verifications() {
  const c = useColors();
  const now = useNow();
  const pendingKeys = usePendingKeys();
  const [tab, setTab] = useState<Tab>('pending');
  const { data, error, refresh } = useQuery(async () => {
    const [pending, verified, rejected, suspended] = await Promise.all(
      (['pending', 'verified', 'rejected', 'suspended'] as const).map((status) => listVerifications(status)),
    );
    // Suspended profiles were approved once: they lead that list until they are restored.
    return { pending, verified: [...suspended, ...verified], rejected };
  }, []);
  const { refreshing, onRefresh } = useRefresh(refresh);

  // A profile being decided leaves its list at once and shows up in the new one when the write is done.
  const listOf = (key: Tab) => data?.[key].filter((item) => !pendingKeys.has(verificationKey(item.kind, item.id)));
  const list = listOf(tab) ?? [];

  const open = (item: VerificationItem) =>
    router.push({ pathname: '/admin/verification', params: { kind: item.kind, id: item.id } });

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Verifikimet" />
      <FilterTabs
        accessibilityLabel="Verifikimet"
        tabs={TABS.map((t) => ({ ...t, count: listOf(t.key)?.length }))}
        selected={tab}
        onSelect={setTab}
      />
      {data && error ? <OfflineNote onRetry={onRefresh} /> : null}
      {!data ? (
        error ? <ErrorState onRetry={onRefresh} /> : <LoadingRows count={4} />
      ) : !list.length ? (
        <EmptyState title={tab === 'pending' ? 'Asgjë nuk pret' : 'Asnjë ende'} text={EMPTY[tab]} />
      ) : (
        <Group>
          {list.map((item) => {
            const late = item.status === 'pending' && now - item.submittedAt > LATE_MS;
            const pharmacy = item.kind === 'pharmacy';
            return (
              <Row
                key={`${item.kind}-${item.id}`}
                align="top"
                leading={<Icon ios={pharmacy ? 'storefront' : 'stethoscope'} md={pharmacy ? 'storefront' : 'stethoscope'}
                  size={24} color={c.secondary} />}
                title={item.name}
                meta={[
                  `${pharmacy ? 'Barnatore' : 'Mjek'}, ${item.subtitle}`,
                  item.status === 'pending'
                    ? `Dorëzuar ${timeAgo(item.submittedAt)}`
                    : `${DECIDED[item.status]}: ${dayLabel(item.decidedAt ?? item.submittedAt).toLowerCase()}`,
                ]}
                status={item.status === 'suspended' ? <StatusText tone="out" label="Pezulluar" />
                  : late ? <StatusText tone="low" label="Me vonesë" /> : undefined}
                chevron
                onPress={() => open(item)}
              />
            );
          })}
        </Group>
      )}
    </Screen>
  );
}
