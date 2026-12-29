import { Stack, usePathname } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useSheetOptions, useStackOptions } from '@/components/nav';
import { PharmacyProvider } from '@/components/PharmacyActions';
import { ToastHost } from '@/components/Toast';
import { useColors } from '@/theme';

export default function PharmacyLayout() {
  const path = usePathname();
  const options = useStackOptions(false, '/pharmacy');
  const sheet = useSheetOptions();
  const c = useColors();
  const reduced = useReducedMotion();
  const onTabs = ['/pharmacy', '/pharmacy/stock', '/pharmacy/reservations', '/pharmacy/profile'].includes(path);
  const onKeypad = path === '/pharmacy/stock-keypad';
  return (
    <PharmacyProvider>
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <Stack screenOptions={{ ...options, animation: reduced ? 'none' : 'default' }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="handover" options={{ title: 'Dorëzimi' }} />
          <Stack.Screen name="receive" options={{ title: 'Pranim malli' }} />
          <Stack.Screen name="stock-history" options={{ title: 'Historiku i stokut' }} />
          <Stack.Screen name="contact" options={{ title: 'Telefoni dhe orari' }} />
          <Stack.Screen name="stock-keypad" options={{ ...sheet, animation: reduced ? 'none' : 'default' }} />
          <Stack.Screen name="notifications" options={{ headerShown: false }} />
        </Stack>
        <View pointerEvents="box-none" style={[styles.toastLayer, onKeypad && styles.aboveKeypad]}>
          <ToastHost bottomOffset={onTabs ? (Platform.OS === 'web' ? 72 : 64) : 0} />
        </View>
      </View>
    </PharmacyProvider>
  );
}

const styles = StyleSheet.create({
  toastLayer: { ...StyleSheet.absoluteFill, zIndex: 10 },
  aboveKeypad: { bottom: '85%' },
});
