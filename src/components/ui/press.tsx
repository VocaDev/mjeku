// Press feedback: buttons shrink a little, rows light up. Nothing else in the app does either.
import { Platform, Pressable, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useColors } from '@/theme';

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function usePressScale() {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const setPressed = (pressed: boolean) => {
    if (!reduced) scale.set(withTiming(pressed ? 0.97 : 1, { duration: 120, easing: Easing.out(Easing.cubic) }));
  };
  return {
    pressStyle: reduced ? undefined : animatedStyle,
    onPressIn: () => setPressed(true),
    onPressOut: () => setPressed(false),
  };
}

/** The iOS row highlight: there at once, gone in 150 ms. Android draws its own ripple instead. */
export function useRowHighlight() {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);
  return {
    opacity,
    onPressIn: () => opacity.set(1),
    onPressOut: () => opacity.set(reduced ? 0 : withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) })),
  };
}

export function RowHighlight({ opacity }: { opacity: ReturnType<typeof useRowHighlight>['opacity'] }) {
  const c = useColors();
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  if (Platform.OS === 'android') return null;
  return (
    <Animated.View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { backgroundColor: c.raised }, style]} />
  );
}
