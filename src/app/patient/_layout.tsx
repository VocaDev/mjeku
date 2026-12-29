import { Stack } from 'expo-router';
import { useContext } from 'react';

import { AccountContext } from '@/auth/account';
import { useSheetOptions, useStackOptions } from '@/components/nav';
import { StockAlertBridge } from '@/components/StockAlertBridge';
import { ReminderBridge } from '@/lib/useReminders';

export default function PatientLayout() {
  const options = useStackOptions(false);
  const sheet = useSheetOptions();
  const left = useContext(AccountContext);
  return (
    <>
      <StockAlertBridge />
      <ReminderBridge />
      {/* A new key after sign-out: screens that stay open start empty, without what the last person typed. */}
      <Stack key={left} screenOptions={options}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="medicine/[id]" options={{ title: '' }} />
        <Stack.Screen name="medicine/map" options={{ title: 'Harta' }} />
        <Stack.Screen name="pharmacy/[id]" options={{ title: '' }} />
        <Stack.Screen name="reminder" options={{ title: 'Kujtesa' }} />
        <Stack.Screen name="history" options={{ title: 'Të kaluarat' }} />
        <Stack.Screen name="visit/[id]" options={{ title: '' }} />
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
