import { useFonts } from 'expo-font';
import { Stack, router, usePathname } from 'expo-router';
import medium from 'expo-symbols/androidWeights/medium';
import { Platform, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { webBack } from '@/components/doctors/web-back';
import { useStackOptions } from '@/components/nav';
import { ToastHost } from '@/components/Toast';
import { Button, LoadingRows, Screen } from '@/components/ui';
import { touch } from '@/theme';

const WEB_FONTS = Platform.OS === 'web' ? { [medium.name]: medium.font } : {};

/** Screens without the tab bar under them. */
const OVER_TABS = ['/doctor/notifications', '/doctor/time-off', '/doctor/visit'];

export default function DoctorLayout() {
  const options = useStackOptions(false);
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const tabBarHeight = Platform.OS === 'web' ? 74 : touch.primary;
  const [fontsLoaded, fontError] = useFonts(WEB_FONTS);

  if (Platform.OS === 'web' && !fontsLoaded && !fontError) {
    return <Screen header={false}><LoadingRows /></Screen>;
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
        <Stack.Screen name="time-off" options={{ title: 'Mbyll kohën', ...webBack('/doctor/hours') }} />
        <Stack.Screen name="visit" options={{ title: 'Vizita', ...webBack('/doctor') }} />
      </Stack>
      <ToastHost bottomOffset={OVER_TABS.includes(pathname) ? 0 : tabBarHeight} />
    </View>
  );
}
