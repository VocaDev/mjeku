import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useReducedMotion } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { radius, sys, touch, type, useColors } from '@/theme';

export function SwipeRow({ children, label, color, onAction }: {
  children: ReactNode; label: string; color: string; onAction: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;
  const foreground = color === c.green ? c.onGreen : c.paper;
  return (
    <ReanimatedSwipeable friction={2} rightThreshold={48} overshootRight={false}
      onSwipeableOpen={() => haptic.tick()}
      renderRightActions={(_progress, _translation, methods) => (
        <Pressable accessibilityRole="button" onPress={() => { methods.close(); onAction(); }}
          style={[styles.action, { backgroundColor: color }]}>
          <Text maxFontSizeMultiplier={1.4} style={[styles.label, { color: foreground }]}>{label}</Text>
        </Pressable>
      )}>
      {children}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  action: { width: 112, minHeight: touch.min, marginLeft: 10, borderRadius: radius.label, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  label: { ...type.meta, ...sys.bold, textAlign: 'center' },
});
