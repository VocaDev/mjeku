import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SlideIn } from '@/components/motion';
import { AboveKeyboard } from '@/components/ui/keyboard';
import { makeStyles, palettes } from '@/theme';

/** The second half of a double tap on the button that opened the sheet must not close it. */
const SETTLE_MS = 500;

/**
 * The frame of a sheet screen: as tall as its content, never taller than the screen, and it scrolls when there is more.
 * iOS has the native form sheet around it (see `useSheetOptions`). On Android and on the web this draws the sheet itself,
 * over a backdrop: Android's own sheet keeps the height it had when something else covered it (signing in, for one), and
 * the rest of the content was then out of reach.
 */
export function SheetFrame({ children }: { children: ReactNode }) {
  const st = useStyles();
  const { top } = useSafeAreaInsets();
  const [openedAt] = useState(() => Date.now());
  if (Platform.OS === 'ios') return <ScrollView keyboardShouldPersistTaps="handled" style={st.native}>{children}</ScrollView>;
  return (
    <AboveKeyboard style={[st.backdrop, { paddingTop: top }]}>
      {/* As on every Android sheet. Not for the screen reader: each sheet has a button that closes it. */}
      {Platform.OS === 'android' ? (
        <Pressable style={StyleSheet.absoluteFill} accessible={false} importantForAccessibility="no"
          onPress={() => { if (Date.now() - openedAt > SETTLE_MS && router.canGoBack()) router.back(); }} />
      ) : null}
      <SlideIn from="bottom" duration={340} style={st.sheet}>
        {Platform.OS === 'web' ? <View style={st.grabber} aria-hidden /> : null}
        <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </SlideIn>
    </AboveKeyboard>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  native: { flexGrow: 0 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: `${palettes.dark.paper}66` },
  sheet: { width: '100%', maxWidth: 540, maxHeight: '100%', alignSelf: 'center', backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  grabber: { width: 40, height: 5, borderRadius: 3, borderCurve: 'continuous', marginTop: 10, alignSelf: 'center', backgroundColor: c.line },
}));
