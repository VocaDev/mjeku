import { ArchivoNarrow_700Bold } from '@expo-google-fonts/archivo-narrow';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { ConfigProblem } from '@/components/ConfigProblem';
import { useStackOptions } from '@/components/nav';
import { DATA_SOURCE } from '@/data/api';
import { supabaseConfigProblem } from '@/data/supabase-client';
import { PushNotifications } from '@/lib/pushDevice';
import { useReservationExpiry } from '@/lib/useApi';
import { useColors, useIsDark } from '@/theme';
import '@/web.css';

SplashScreen.preventAutoHideAsync();

// Supabase mode without its variables: say so instead of starting an app that can't load anything.
const configProblem = DATA_SOURCE === 'supabase' ? supabaseConfigProblem() : null;

export default function RootLayout() {
  // Only the display face (medicine names and pickup codes) is loaded; every other text uses the system font.
  const [loaded, error] = useFonts({ ArchivoNarrow_700Bold });
  const dark = useIsDark();
  const c = useColors();

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  // The navigation theme matches our palette, so there is no white flash between screens.
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, background: c.paper, card: c.paper, text: c.ink, border: c.line, primary: c.green },
  };

  if (configProblem) return <ConfigProblem text={configProblem} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <AuthProvider>
          <StatusBar style="auto" />
          <RootStack />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

// Without an account the app is the patient area, as a guest. Each staff role only sees its own area: when it signs in or
// out the guards flip, and the router goes through "/" (index.tsx) to the right one.
//
// The auth screens stay open to patients too, on purpose. A guard that closes the screen in front replaces it with the
// fallback route, which would drop what the guest was doing, so `useFinishSignIn` (auth/gate.ts) closes them instead.
function RootStack() {
  const { user } = useAuth();
  useReservationExpiry();
  const role = user?.role;
  const options = useStackOptions(false);

  return (
    <>
      <PushNotifications user={user} />
      <Stack screenOptions={{ ...options, headerShown: false }}>
        <Stack.Screen name="index" />
        {/* Open to every role: it ends the session and still shows that the account is gone. */}
        <Stack.Screen name="delete-account" options={{ headerShown: true, title: '' }} />
        <Stack.Protected guard={!user || role === 'patient'}>
          <Stack.Screen name="patient" />
          <Stack.Screen name="staff" options={{ headerShown: true, title: '' }} />
          <Stack.Screen name="login" options={{ headerShown: true, title: '' }} />
          <Stack.Screen name="register" options={{ headerShown: true, title: '' }} />
          <Stack.Screen name="forgot" options={{ headerShown: true, title: '' }} />
        </Stack.Protected>
        <Stack.Protected guard={role === 'pharmacy'}>
          <Stack.Screen name="pharmacy" />
        </Stack.Protected>
        <Stack.Protected guard={role === 'doctor'}>
          <Stack.Screen name="doctor" />
        </Stack.Protected>
        <Stack.Protected guard={role === 'admin'}>
          <Stack.Screen name="admin" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
