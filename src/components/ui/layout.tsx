import type { ReactNode } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { space, useColors } from '@/theme';
import { SurfaceContext } from './group';
import { SCREEN_GAP } from './text';

/**
 * Screen body.
 * - `header` (default): the screen has a native header (large title on iOS). The ScrollView is the root view,
 *   so the large title collapses on scroll and the content sits under the glass tab bar.
 * - `header={false}`: no native header (role chooser), so we pad for the status bar ourselves.
 */
export function Screen({
  children,
  header = true,
  large,
  refreshing,
  onRefresh,
  avoidKeyboard,
}: {
  children: ReactNode;
  header?: boolean;
  /** A top-level screen with a large title (see `TopTitle` in nav.tsx): the native header on iOS, the page itself elsewhere. */
  large?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** iOS: keeps a text field on this screen above the keyboard. Android resizes the window itself. */
  avoidKeyboard?: boolean;
}) {
  const c = useColors();
  if (large) header = Platform.OS === 'ios';
  const scroll = (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.page }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets={avoidKeyboard}
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.secondary} colors={[c.green]} />
        ) : undefined
      }>
      {children}
    </ScrollView>
  );
  if (header) return scroll;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.page }} edges={['top']}>
      {scroll}
    </SafeAreaView>
  );
}

/** Body of a form sheet (sized to its content, see useSheetOptions). Groups inside it take the page colour. */
export function SheetBody({ children }: { children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <SurfaceContext value="surface">
      <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + space[16] }]}>{children}</View>
    </SurfaceContext>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[20], paddingBottom: space[40], gap: SCREEN_GAP },
  sheet: { paddingHorizontal: space[20], paddingTop: space[24], gap: space[16] },
});
