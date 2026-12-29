// Pieces the patient's screens share.
import { router, Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { HeaderAction, OfflineNote, StatusText } from '@/components/ui';
import { useOnline } from '@/lib/useApi';
import { space } from '@/theme';

import { pharmaciesHaveIt } from './words';

/** Up to this many boxes the number itself is said: "Edhe 2 kuti". */
const LOW_STOCK = 3;

/** "Ka në stok", or how many are left when it is a few. */
export const stockWords = (qty: number) =>
  qty <= 0 ? "S'ka tani" : qty > LOW_STOCK ? 'Ka në stok' : qty === 1 ? 'Edhe 1 kuti' : `Edhe ${qty} kuti`;

/** The same, in its colour. */
export const StockWords = ({ qty }: { qty: number }) => (
  <StatusText tone={qty <= 0 ? 'neutral' : qty > LOW_STOCK ? 'ok' : 'low'} icon={null} label={stockWords(qty)} />
);

/** How many pharmacies have a medicine. Green with a tick, or red with a cross: it is the answer a search is about. */
export const WhoHasIt = ({ count }: { count: number }) =>
  <StatusText tone={count ? 'ok' : 'out'} label={count ? pharmaciesHaveIt(count) : "S'e ka asnjë barnatore tani"} />;

/** The note over data that may be old: the last read failed, or the server can't be reached. Nothing otherwise. */
export function Offline({ failed, onRetry }: { failed?: boolean; onRetry: () => void }) {
  const online = useOnline();
  return failed || !online ? <View style={{ marginBottom: space[8] }}><OfflineNote onRetry={onRetry} /></View> : null;
}

const home = () => router.replace('/patient');

/** The header of a pushed screen. Opened directly by its address there is nothing behind it: then it leads home. */
export function PageHeader({ title = '', right }: { title?: string; right?: ReactNode }) {
  return (
    <Stack.Screen options={{
      headerShown: true,
      title,
      // The browser's header has no margin of its own on the right.
      headerRight: right ? () => (Platform.OS === 'web' ? <View style={{ marginRight: space[20] }}>{right}</View> : right) : undefined,
      // The browser's own way back does this by itself (`headerBack`).
      ...(Platform.OS === 'web' || router.canGoBack() ? {} : {
        headerLeft: () => <HeaderAction icon={{ ios: 'chevron.left', md: 'arrow_back' }} accessibilityLabel="Barnat" onPress={home} />,
      }),
    }} />
  );
}
