import { Stack } from 'expo-router';

import { useSheetOptions, useStackOptions } from '@/components/nav';

export default function PharmacyLayout() {
  const options = useStackOptions(false);
  const sheet = useSheetOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="handover" options={sheet} />
      <Stack.Screen name="stock-history" options={{ title: 'Historiku i stokut' }} />
      <Stack.Screen name="notifications" options={{ title: 'Njoftimet' }} />
    </Stack>
  );
}
