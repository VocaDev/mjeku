import { NativeTabs } from 'expo-router/native-tabs';

import { getAdminSummary } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useColors } from '@/theme';

export default function AdminTabs() {
  const c = useColors();
  const { data: summary } = useQuery(() => getAdminSummary(), []);
  const waiting = (summary?.pendingPharmacies ?? 0) + (summary?.pendingDoctors ?? 0);

  return (
    <NativeTabs tintColor={c.amber}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Icon sf="square.grid.2x2.fill" md="dashboard" />
        <NativeTabs.Trigger.Label>Paneli</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="verify">
        <NativeTabs.Trigger.Icon sf="checkmark.seal.fill" md="verified" />
        <NativeTabs.Trigger.Label>Verifiko</NativeTabs.Trigger.Label>
        {waiting ? <NativeTabs.Trigger.Badge>{String(waiting)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="catalogue">
        <NativeTabs.Trigger.Icon sf="books.vertical.fill" md="library_books" />
        <NativeTabs.Trigger.Label>Barnat</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="person" />
        <NativeTabs.Trigger.Label>Profili</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
