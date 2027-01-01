import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { space, useColors } from '@/theme';
import { BlockEdgeContext } from './block';
import { SurfaceContext } from './group';
import { AboveKeyboard } from './keyboard';
import { SCREEN_GAP } from './text';

type ScreenProps = {
  children: ReactNode;
  /** A native header is above the screen (the default). `false`: none, so the screen keeps clear of the status bar itself. */
  header?: boolean;
  /** A top-level screen with a `TopTitle` (nav.tsx): the native header on iOS, the page itself elsewhere. */
  large?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** iOS: keeps a text field on this screen above the keyboard. On Android every screen does (`AboveKeyboard`). */
  avoidKeyboard?: boolean;
};

/**
 * Screen body. Three kinds:
 * - a home screen: `bar` (a `TopBar`) and, when there is something to do now, `block` (a `NowBlock`);
 * - any other tab: `large`, with a `TopTitle` as its first child;
 * - a pushed screen: nothing extra, the native header is above it.
 */
export function Screen({ children, header = true, large, refreshing, onRefresh, avoidKeyboard, bar, block, tone = 'green' }: ScreenProps & {
  /** The line at the very top of a home screen. It needs `headerShown: false`. */
  bar?: ReactNode;
  /** A `NowBlock`, or nothing. It takes the top of the screen, under the status bar, and holds the `bar`. */
  block?: ReactNode;
  /** The colour of the block: `blue` for the doctor. */
  tone?: 'green' | 'blue';
}) {
  const c = useColors();
  const edge = !!(bar || block);
  if (large) header = Platform.OS === 'ios';
  const scroll = (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.page }}
      contentContainerStyle={[styles.content, edge && styles.contentUnderBar]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets={avoidKeyboard}
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh}
            tintColor={block ? c.onBlock : c.secondary} colors={[c.green]} />
        ) : undefined
      }>
      {edge ? (
        <View key="top" style={[styles.edge, !!block && styles.edgeBlock]}>
          {block ? (
            <>
              {/* iOS pulls the page down past its end: the colour goes on above the block. */}
              <View aria-hidden style={[styles.above, { backgroundColor: tone === 'blue' ? c.blockDoctor : c.block }]} />
              <BlockEdgeContext value={{ tone, bar }}>{block}</BlockEdgeContext>
            </>
          ) : bar}
        </View>
      ) : null}
      {children}
    </ScrollView>
  );
  return (
    <AboveKeyboard>
      {edge ? (
        <EdgeFrame color={block ? (tone === 'blue' ? c.blockDoctor : c.block) : undefined}>{scroll}</EdgeFrame>
      ) : header ? scroll : (
        <SafeAreaView style={{ flex: 1, backgroundColor: c.page }} edges={['top']}>{scroll}</SafeAreaView>
      )}
    </AboveKeyboard>
  );
}

/** Keeps the strip behind the status bar in the colour of the block, also after the block has scrolled away. */
function EdgeFrame({ color, children }: { color?: string; children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      {/* Tabs stay mounted, so only the one in front may decide about the status bar. */}
      {focused && color ? <StatusBar style="light" /> : null}
      <View style={{ height: insets.top, backgroundColor: color ?? c.page }} />
      {children}
    </View>
  );
}

/** Body of a form sheet (sized to its content, see useSheetOptions). */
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
  content: { flexGrow: 1, padding: space[20], paddingBottom: space[40], gap: SCREEN_GAP },
  edgeBlock: { marginBottom: SCREEN_GAP },
  contentUnderBar: { paddingTop: 0 },
  edge: { marginHorizontal: -space[20] },
  above: { position: 'absolute', left: 0, right: 0, bottom: '100%', height: 600 },
  sheet: { paddingHorizontal: space[20], paddingTop: space[24], gap: space[16] },
});
