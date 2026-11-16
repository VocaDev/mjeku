import { Stack } from 'expo-router';

import { useSheetOptions, useStackOptions } from '@/components/nav';

export default function AdminLayout() {
  const options = useStackOptions(false);
  const sheet = useSheetOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="verification" options={{ title: 'Verifiko licencën' }} />
      <Stack.Screen name="medicine" options={sheet} />
      <Stack.Screen name="notifications" options={{ title: 'Njoftimet' }} />
    </Stack>
  );
}
