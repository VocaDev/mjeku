import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useReducedMotion } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { space, type, useColors } from '@/theme';
import { Pressable } from '@/components/ui/press';

/**
 * A row that slides left to show one action, red unless `color` says otherwise. Only for something that can be undone, and never
 * the only way to do it: the same action also is a button. With "Reduce motion" the row simply doesn't slide.
 */
export function SwipeRow({ children, label, color, accessibilityLabel, disabled, onAction }: {
  children: ReactNode; label: string; color?: string; accessibilityLabel?: string; disabled?: boolean; onAction: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;
  const ground = color ?? c.red;
  const text = ground === c.red ? c.onRed : ground === c.green ? c.onGreen : c.onBlue;
  return (
    <ReanimatedSwipeable friction={2} rightThreshold={48} overshootRight={false} enabled={!disabled}
      onSwipeableOpen={() => haptic.tick()}
      renderRightActions={(_progress, _translation, methods) => (
        <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={() => { methods.close(); onAction(); }}
          style={[styles.action, { backgroundColor: ground }]}>
          <Text maxFontSizeMultiplier={1.4} style={[type.buttonSmall, styles.label, { color: text }]}>{label}</Text>
        </Pressable>
      )}>
      {children}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  action: { width: 112, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[8] },
  label: { textAlign: 'center' },
});
