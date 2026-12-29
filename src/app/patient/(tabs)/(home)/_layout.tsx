import { Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { useStackOptions } from '@/components/nav';

export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  const options = useStackOptions(false, '/patient');
  const reducedMotion = useReducedMotion();

  return (
    <Stack screenOptions={{ ...options, headerShown: false, animation: reducedMotion ? 'none' : 'default' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="news" options={{ title: 'Lajmet' }} />
    </Stack>
  );
}
