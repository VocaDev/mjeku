import { Stack } from 'expo-router';

import { useStackOptions } from '@/components/nav';

export default function Layout() {
  const options = useStackOptions(false);
  return <Stack screenOptions={{ ...options, headerShown: false }} />;
}
