import { Stack } from 'expo-router';

import { useSheetOptions, useStackOptions } from '@/components/nav';
import { StockAlertBridge } from '@/components/StockAlertBridge';

export default function PatientLayout() {
  const options = useStackOptions(false);
  const sheet = useSheetOptions();
  return (
    <>
      <StockAlertBridge />
      <Stack screenOptions={options}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="medicine/[id]" options={{ title: '' }} />
        <Stack.Screen name="doctor/[id]" options={{ title: '' }} />
        <Stack.Screen name="reservation/[id]" options={{ title: 'Rezervimi' }} />
        <Stack.Screen name="notifications" options={{ title: 'Njoftimet' }} />
        <Stack.Screen name="reserve" options={sheet} />
        <Stack.Screen name="medicine-info" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="book" options={sheet} />
      </Stack>
    </>
  );
}
