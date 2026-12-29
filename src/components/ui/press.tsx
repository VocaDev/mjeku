// `Pressable` for the whole app: import it from here, not from react-native, so that a double tap stays one tap.
// And the press feedback: buttons shrink a little, rows light up. Nothing else in the app does either.
import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { Platform, Pressable as NativePressable, StyleSheet, type PressableProps } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { buttonName, tapWatch } from '@/lib/taps';
import { radius, useColors } from '@/theme';

const isStray = tapWatch();

/**
 * React Native's own, but the second half of a double tap does not press a button that has just taken the place of the
 * one that was pressed (src/lib/taps.ts). It needs the name to notice: give an `accessibilityLabel`, or the visible label.
 */
export function Pressable({ onPress, accessibilityLabel, ...props }: ComponentProps<typeof NativePressable>) {
  // The name while the button is on screen.
  const shown = useRef<string>(undefined);
  useLayoutEffect(() => {
    shown.current = buttonName(accessibilityLabel ?? '');
    return () => { shown.current = undefined; };
  }, [accessibilityLabel]);
  // In the browser `DoubleTapGuard` does this, before the press gets here.
  const guarded: PressableProps['onPress'] = !onPress || Platform.OS === 'web' ? onPress : (event) => {
    const name = shown.current;
    const { pageX: x, pageY: y } = event.nativeEvent;
    if (!isStray({ x, y, at: Date.now(), stillThere: () => shown.current === name })) onPress(event);
  };
  return <NativePressable {...props} accessibilityLabel={accessibilityLabel} onPress={guarded} />;
}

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

/** The iOS row highlight: there at once, gone in 150 ms, a little wider than the row. Android draws its own ripple instead. */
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
    <Animated.View pointerEvents="none" aria-hidden style={[styles.highlight, { backgroundColor: c.raised }, style]} />
  );
}

const styles = StyleSheet.create({
  highlight: { position: 'absolute', top: 0, bottom: 0, left: -12, right: -12, borderRadius: radius.rowButton, borderCurve: 'continuous' },
});
