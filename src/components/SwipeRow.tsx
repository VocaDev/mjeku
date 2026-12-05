import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { haptic } from '@/lib/haptics';
import { f, fixed } from '@/theme';

/** Swipe left to reveal one quick action. It is a shortcut: the same action is always a visible button too. */
export function SwipeRow({
  children,
  label,
  color,
  onAction,
}: {
  children: ReactNode;
  label: string;
  color: string;
  onAction: () => void;
}) {
  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={48}
      overshootRight={false}
      onSwipeableOpen={() => haptic.tick()}
      renderRightActions={(_p, _t, methods) => (
        <Pressable
          onPress={() => {
            methods.close();
            onAction();
          }}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={[st.action, { backgroundColor: color }]}>
          <Text style={st.label}>{label}</Text>
        </Pressable>
      )}>
      {children}
    </ReanimatedSwipeable>
  );
}

const st = StyleSheet.create({
  action: { width: 104, marginLeft: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: f.bodyBold, fontSize: 16, color: fixed.white },
});
