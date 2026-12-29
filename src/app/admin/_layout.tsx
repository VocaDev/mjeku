import { Stack, usePathname } from 'expo-router';
import { Platform, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useStackOptions } from '@/components/nav';
import { ToastHost } from '@/components/Toast';
import { touch } from '@/theme';

const TAB_PATHS = ['/admin', '/admin/verify', '/admin/catalogue', '/admin/profile'];

export default function AdminLayout() {
  const options = useStackOptions(false, '/admin');
  const reduced = useReducedMotion();
  const path = usePathname();
  const tabBarHeight = Platform.OS === 'web' ? 74 : touch.primary;

  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ ...options, animation: reduced ? 'none' : 'default' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="verification" options={{ headerShown: false }} />
        <Stack.Screen name="medicine" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ title: 'Njoftimet' }} />
      </Stack>
      {/* One snackbar for the whole admin area, above the tab bar when there is one. */}
      <ToastHost bottomOffset={TAB_PATHS.includes(path) ? tabBarHeight : 0} />
    </View>
  );
}
