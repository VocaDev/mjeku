// Pieces the patient's screens share.
import { router, Stack } from 'expo-router';
import type { ReactNode } from 'react';

import { HeaderAction, OfflineNote, StatusText } from '@/components/ui';
import { useOnline } from '@/lib/useApi';

/** Up to this many boxes the number itself is said: "Edhe 2 kuti". */
const LOW_STOCK = 3;

/** "Ka në stok", or how many are left when it is a few. */
export const stockWords = (qty: number) =>
  qty <= 0 ? "S'ka tani" : qty > LOW_STOCK ? 'Ka në stok' : qty === 1 ? 'Edhe 1 kuti' : `Edhe ${qty} kuti`;

/** The same, in its colour. */
export const StockWords = ({ qty }: { qty: number }) => (
  <StatusText tone={qty <= 0 ? 'neutral' : qty > LOW_STOCK ? 'ok' : 'low'} icon={null} label={stockWords(qty)} />
);

/** The note over data that may be old: the last read failed, or the server can't be reached. Nothing otherwise. */
export function Offline({ failed, onRetry }: { failed?: boolean; onRetry: () => void }) {
  const online = useOnline();
  return failed || !online ? <OfflineNote onRetry={onRetry} /> : null;
}

const home = () => router.replace('/patient');

/** The header of a pushed screen. Opened directly by its address there is nothing behind it: then it leads home. */
export function PageHeader({ title = '', right }: { title?: string; right?: ReactNode }) {
  return (
    <Stack.Screen options={{
      headerShown: true,
      title,
      headerRight: right ? () => right : undefined,
      headerLeft: router.canGoBack() ? undefined
        : () => <HeaderAction icon={{ ios: 'chevron.left', md: 'arrow_back' }} accessibilityLabel="Barnat" onPress={home} />,
    }} />
  );
}
