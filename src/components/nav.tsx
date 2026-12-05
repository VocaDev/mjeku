// Native navigation chrome: large-title headers, tab stacks and sheet presentation.
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Title } from '@/components/ui';
import { space, sys, touch, useColors } from '@/theme';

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
    headerTitleStyle: { ...sys.bold, color: c.ink },
    // No fontSize: the large title keeps the system size (34 pt on iOS).
    headerLargeTitleStyle: { ...sys.heavy, color: c.ink },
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

/**
 * iOS only: turns the native header of this screen into a large title that collapses on scroll. The screen must be a
 * `<Screen large>` (a ScrollView first, with automatic content inset). Renders nothing on other platforms.
 */
export function LargeTitle({ title, right }: { title: string; right?: ReactNode }) {
  const options = useStackOptions(true);
  if (Platform.OS !== 'ios') return null;
  return <Stack.Screen options={{ ...options, headerShown: true, title, headerRight: right ? () => right : undefined }} />;
}

/**
 * The title of a top-level screen (a tab's root), the same on every one: on iOS the native large title, on Android and
 * the web a large in-page title with the same action on its right. `children` sit right under the title.
 */
export function TopTitle({ title, right, children }: { title: string; right?: ReactNode; children?: ReactNode }) {
  if (Platform.OS === 'ios') {
    return (
      <>
        <LargeTitle title={title} right={right} />
        {children}
      </>
    );
  }
  return (
    <>
      <View style={styles.row}>
        <View style={styles.title}>
          <Title>{title}</Title>
        </View>
        {right}
      </View>
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12], minHeight: touch.min },
  title: { flex: 1, flexShrink: 1 },
});
