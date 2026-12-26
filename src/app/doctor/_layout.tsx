import { useFonts } from 'expo-font';
import { Stack, router, usePathname } from 'expo-router';
import medium from 'expo-symbols/androidWeights/medium';
import { Platform, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useStackOptions } from '@/components/nav';
import { ToastHost } from '@/components/Toast';
import { Button, Screen, Skeleton } from '@/components/ui';
import { touch } from '@/theme';

const WEB_FONTS = Platform.OS === 'web' ? { [medium.name]: medium.font } : {};

export default function DoctorLayout() {
  const options = useStackOptions(false);
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const tabBarHeight = Platform.OS === 'web' ? 74 : touch.primary;
  const [fontsLoaded, fontError] = useFonts(WEB_FONTS);

  if (Platform.OS === 'web' && !fontsLoaded && !fontError) {
    return <Screen header={false}><Skeleton lines={3} /></Screen>;
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ ...options, animation: reduced ? 'none' : 'default' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{
          title: 'Njoftimet',
          headerBackVisible: false,
          headerLeft: () => (
            <Button label="Kthehu" small variant="ghost" onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/doctor');
            }} />
          ),
        }} />
        <Stack.Screen name="time-off" options={{
          title: 'Mbyll kohën',
          headerBackVisible: false,
          headerLeft: () => (
            <Button label="Kthehu" small variant="ghost" onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/doctor/hours');
            }} />
          ),
        }} />
      </Stack>
      <ToastHost bottomOffset={pathname === '/doctor/notifications' || pathname === '/doctor/time-off' ? 0 : tabBarHeight} />
    </View>
  );
}
