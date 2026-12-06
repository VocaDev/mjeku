import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { SlideIn } from '@/components/motion';
import { makeStyles, palettes } from '@/theme';

/**
 * The frame of a sheet screen. On a phone the native form sheet (see `useSheetOptions`) already is the frame, so the
 * content is returned as it is. On the web there is no native sheet: this draws the same bottom sheet over a backdrop.
 */
export function SheetFrame({ children }: { children: ReactNode }) {
  const st = useStyles();
  if (Platform.OS !== 'web') return <>{children}</>;
  return (
    <>
      <Stack.Screen options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <View style={st.backdrop}>
        <SlideIn from="bottom" duration={340} style={st.webSheet}>
          <View style={st.grabber} aria-hidden />
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </SlideIn>
      </View>
    </>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: `${palettes.dark.paper}66` },
  webSheet: { width: '100%', maxWidth: 540, maxHeight: '100%', alignSelf: 'center', backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  grabber: { width: 40, height: 5, borderRadius: 3, borderCurve: 'continuous', marginTop: 10, alignSelf: 'center', backgroundColor: c.line },
}));
