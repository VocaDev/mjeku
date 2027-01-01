// Native navigation chrome: large-title headers, tab stacks and sheet presentation.
import { router, Stack, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { HeaderAction } from '@/components/ui';
import { radius, space, sys, touch, type, useColors } from '@/theme';

/**
 * The arrow at the left of a header, with or without the name of the screen it leads to. The browser's header has no margin
 * of its own, so there the arrow gets one and stands above the content.
 */
export function HeaderBack({ label, accessibilityLabel, onPress }: { label?: string; accessibilityLabel?: string; onPress: () => void }) {
  return (
    <View style={Platform.OS !== 'web' ? undefined : label ? styles.back : styles.backIcon}>
      <HeaderAction icon={{ ios: 'chevron.left', md: 'arrow_back' }} label={label} accessibilityLabel={accessibilityLabel} onPress={onPress} />
    </View>
  );
}

/**
 * The way back in a header. Phones keep the system's own button, which is large enough. The browser's is 30 by 30, reads
 * "(tabs), back" and is missing on a page opened by its address, so there it is ours and leads to `home`.
 */
export const headerBack = (home: Href) => ({
  // Read by VoiceOver; the minimal button does not show it.
  headerBackTitle: 'Kthehu',
  ...(Platform.OS === 'web' ? {
    headerBackVisible: false,
    headerLeft: () => (
      <HeaderBack accessibilityLabel="Kthehu" onPress={() => (router.canGoBack() ? router.back() : router.replace(home))} />
    ),
  } : {}),
});

/** Native stack header in the app's look: large title on iOS, minimal back button, no hairline. `home`: see `headerBack`. */
export function useStackOptions(large = true, home: Href = '/') {
  const c = useColors();
  return {
    headerLargeTitleEnabled: large,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerStyle: { backgroundColor: c.page },
    headerLargeStyle: { backgroundColor: c.page },
    headerTintColor: c.ink,
    headerTitleStyle: { ...sys.bold, color: c.ink },
    headerLargeTitleStyle: { ...sys.bold, fontSize: type.title.fontSize, color: c.ink },
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: c.page },
    ...headerBack(home),
  };
}

/**
 * Bottom sheet that sizes to its content; the screen puts its content in a `SheetFrame`. On iOS the native form sheet, with
 * a grabber. On Android and on the web a see-through screen on which `SheetFrame` draws the sheet.
 */
export function useSheetOptions() {
  const c = useColors();
  const reduced = useReducedMotion();
  if (Platform.OS !== 'ios') {
    return {
      presentation: 'transparentModal' as const,
      animation: reduced || Platform.OS === 'web' ? 'none' as const : 'fade' as const,
      headerShown: false,
      contentStyle: { backgroundColor: 'transparent' },
    };
  }
  return {
    animation: reduced ? 'none' as const : 'default' as const,
    presentation: 'formSheet' as const,
    sheetAllowedDetents: 'fitToContents' as const,
    sheetGrabberVisible: true,
    sheetCornerRadius: radius.sheet,
    headerShown: false,
    contentStyle: { backgroundColor: c.surface },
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
  const c = useColors();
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
        <Text style={[styles.title, { color: c.ink }]} maxFontSizeMultiplier={1.3} accessibilityRole="header">{title}</Text>
        {right}
      </View>
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  // The sign itself starts 4 inside its box, and 10 further in when there is no label.
  back: { marginLeft: space[16] },
  backIcon: { marginLeft: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12], minHeight: touch.hit, marginBottom: space[4] },
  title: { ...type.title, flex: 1 },
});
