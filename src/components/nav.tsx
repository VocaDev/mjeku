// Native navigation chrome: large-title headers, tab stacks and sheet presentation.
import { Stack } from 'expo-router';

import { f, useColors } from '@/theme';

/** Native stack header in the app's look: large title on iOS, minimal back button, no hairline. */
export function useStackOptions(large = true) {
  const c = useColors();
  return {
    headerLargeTitleEnabled: large,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerStyle: { backgroundColor: c.paper },
    headerLargeStyle: { backgroundColor: c.paper },
    headerTintColor: c.ink,
    headerTitleStyle: { fontFamily: f.bodyBold, color: c.ink },
    headerLargeTitleStyle: { fontFamily: f.display, color: c.ink },
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: c.paper },
  };
}

/** Bottom sheet that sizes to its content, with a grabber; swipe down to close. */
export function useSheetOptions() {
  const c = useColors();
  return {
    presentation: 'formSheet' as const,
    sheetAllowedDetents: 'fitToContents' as const,
    sheetGrabberVisible: true,
    sheetCornerRadius: 28,
    headerShown: false,
    contentStyle: { backgroundColor: c.card },
  };
}

/** A tab's own stack, so the tab root gets a native large title. */
export function TabStack({ title }: { title: string }) {
  const options = useStackOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: title.toUpperCase() }} />
    </Stack>
  );
}
