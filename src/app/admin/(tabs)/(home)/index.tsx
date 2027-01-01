// Admin home: the oldest request waiting for a decision in the block, then the numbers of the platform.
import { router } from 'expo-router';

import { verificationKey } from '@/components/admin/keys';
import { TopTitle } from '@/components/nav';
import { NotificationsButton } from '@/components/NotificationsButton';
import { usePendingKeys } from '@/components/Toast';
import {
  CountRow, ErrorState, Footnote, Group, LoadingRows, Meta, NowBlock, OfflineNote, Screen, Section, TopBar,
} from '@/components/ui';
import { getAdminSummary, listVerifications } from '@/data/api';
import { timeAgo } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

const LATE_MS = 24 * 3_600_000;

export default function AdminHome() {
  const now = useNow();
  const pendingKeys = usePendingKeys();
  const { data, error, refresh } = useQuery(() => Promise.all([getAdminSummary(), listVerifications('pending')]), []);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [summary, all = []] = data ?? [];

  // A request that is being approved or refused is already off the list, before the write is done.
  const queue = all.filter((item) => !pendingKeys.has(verificationKey(item.kind, item.id)));
  const [oldest] = queue;
  const others = queue.length - 1;
  const openQueue = () => router.navigate('/admin/verify');

  const block = oldest ? (
    <NowBlock
      kicker={now - oldest.submittedAt > LATE_MS ? 'Pret më shumë se një ditë' : 'Pret vendimin tënd'}
      title={oldest.name}
      lines={[
        `${oldest.kind === 'pharmacy' ? 'Barnatore' : 'Mjek'}, ${oldest.subtitle}`,
        `Dorëzuar ${timeAgo(oldest.submittedAt)}`,
        others > 0 ? (others === 1 ? 'Edhe 1 kërkesë në pritje' : `Edhe ${others} kërkesa në pritje`) : null,
      ]}
      action={{
        label: 'Shqyrto',
        accessibilityLabel: `Shqyrto ${oldest.name}`,
        onPress: () => router.push({ pathname: '/admin/verification', params: { kind: oldest.kind, id: oldest.id } }),
      }}
      secondary={others > 0 ? { label: 'Gjithë radha', onPress: openQueue } : undefined}
    />
  ) : null;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={onRefresh}
      bar={block ? <TopBar title="Paneli" right={<NotificationsButton />} /> : undefined}
      block={block ?? undefined}
      large={!block}>
      {block ? null : <TopTitle title="Paneli" right={<NotificationsButton />} />}
      {!data ? (
        error ? <ErrorState onRetry={onRefresh} /> : <LoadingRows count={4} />
      ) : (
        <>
          {error ? <OfflineNote onRetry={onRefresh} /> : null}
          {oldest ? null : <Meta>Asnjë kërkesë nuk pret vendim.</Meta>}
          <Section title="Sot në aplikacion" footnote={<Footnote>Vetëm numra, pa të dhëna të pacientëve.</Footnote>}>
            <Group>
              <CountRow label="Barnatore aktive" count={summary?.activePharmacies ?? 0} />
              <CountRow label="Mjekë aktivë" count={summary?.activeDoctors ?? 0} />
              <CountRow label="Kërkesa për barna, të hapura" count={summary?.openRequests ?? 0} />
              <CountRow label="Barna në katalog" count={summary?.medicines ?? 0}
                onPress={() => router.navigate('/admin/catalogue')} />
            </Group>
          </Section>
        </>
      )}
    </Screen>
  );
}
