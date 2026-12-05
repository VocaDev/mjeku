import { Stack } from 'expo-router';

import { useStackOptions } from '@/components/nav';

export default function DoctorLayout() {
  const options = useStackOptions(false);
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ title: 'Njoftimet' }} />
    </Stack>
  );
}
