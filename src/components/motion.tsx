import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { type, useColors } from '@/theme';

const easeOut = Easing.out(Easing.cubic);
// React Native Web skips undefined style updates, so clear the height cap explicitly.
const openMaxHeight = Platform.OS === 'web' ? 'none' as ViewStyle['maxHeight'] : undefined;

function useEntrance(duration: number, delay = 0) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  useLayoutEffect(() => {
    if (reduced) {
      progress.set(1);
      return;
    }
    progress.set(0);
    const enter = withTiming(1, { duration, easing: easeOut });
    progress.set(delay > 0 ? withDelay(delay, enter) : enter);
    return () => cancelAnimation(progress);
  }, [delay, duration, progress, reduced]);

  return progress;
}

export function StampIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const progress = useEntrance(420);
  const entry = useAnimatedStyle(() => {
    const remaining = 1 - progress.get();
    return {
      opacity: 1 - remaining,
      transform: [{ translateY: -12 * remaining }, { scale: 1 + 0.8 * remaining }, { rotate: `${6 * remaining}deg` }],
    };
  });
  return <Animated.View style={[styles.stamp, style, entry]}>{children}</Animated.View>;
}

export function TickNumber({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  const reduced = useReducedMotion();
  const c = useColors();
  const [roll, setRoll] = useState({ previous: value, current: value });
  if (!Object.is(roll.current, value)) setRoll({ previous: roll.current, current: value });
  const textStyle = [type.bigNumber, { color: c.ink }, style];
  if (reduced || Object.is(roll.current, roll.previous)) return <Text style={textStyle}>{value}</Text>;
  return <RollingNumber key={value} value={value} previous={roll.previous} style={textStyle} />;
}

function RollingNumber({ value, previous, style }: {
  value: number;
  previous: number;
  style: StyleProp<TextStyle>;
}) {
  const progress = useEntrance(180);
  const height = useSharedValue(0);
  const direction = value > previous ? 1 : -1;
  const nextStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * height.get() * direction }],
  }));
  const previousStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
    transform: [{ translateY: -progress.get() * height.get() * direction }],
  }));
  return (
    <View style={styles.clip} onLayout={({ nativeEvent }) => height.set(nativeEvent.layout.height)}>
      <Animated.Text style={[style, nextStyle]}>{value}</Animated.Text>
      <Animated.Text aria-hidden style={[style, styles.previous, previousStyle]}>{previous}</Animated.Text>
    </View>
  );
}

export function RiseDigits({ text, style, delay = 0 }: {
  text: string;
  style?: StyleProp<TextStyle>;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  const c = useColors();
  const textStyle = [type.bigNumber, { color: c.ink }, style];
  if (reduced) return <Text style={textStyle}>{text}</Text>;
  return (
    <View accessible accessibilityLabel={text} style={styles.digits}>
      {Array.from(text, (digit, i) => (
        <RisingDigit key={i} digit={digit} delay={delay + i * 40} style={textStyle} />
      ))}
    </View>
  );
}

function RisingDigit({ digit, delay, style }: { digit: string; delay: number; style: StyleProp<TextStyle> }) {
  const progress = useEntrance(320, delay);
  const entry = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: 12 * (1 - progress.get()) }],
  }));
  return <Animated.Text aria-hidden style={[style, entry]}>{digit}</Animated.Text>;
}

const PULSE_CYCLES = 3;

/** Slow rings while something is awaited. They stop after three cycles, or as soon as `active` ends: nothing loops for ever. */
export function PulseRings({ color, size, active, children }: {
  color: string;
  size: number;
  active: boolean;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  useLayoutEffect(() => {
    if (!active || reduced) return;
    progress.set(0);
    progress.set(withTiming(PULSE_CYCLES, { duration: 2400 * PULSE_CYCLES, easing: Easing.linear }));
    return () => cancelAnimation(progress);
  }, [active, progress, reduced]);
  return (
    <View style={[styles.pulse, { minWidth: size, minHeight: size }]}>
      {active && !reduced && [0, 1 / 3, 2 / 3].map((phase) => (
        <PulseRing key={phase} progress={progress} phase={phase} color={color} size={size} />
      ))}
      {children}
    </View>
  );
}

function PulseRing({ progress, phase, color, size }: {
  progress: ReturnType<typeof useSharedValue<number>>;
  phase: number;
  color: string;
  size: number;
}) {
  const ring = useAnimatedStyle(() => {
    const position = (progress.get() + phase) % 1;
    return { opacity: progress.get() >= PULSE_CYCLES ? 0 : 0.32 * (1 - position), transform: [{ scale: 1 + 0.75 * position }] };
  });
  return (
    <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, styles.pulse]}>
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, borderCurve: 'continuous', borderWidth: 2, borderColor: color }, ring]} />
    </View>
  );
}

export function Collapse({ collapsed, children, onCollapsed }: {
  collapsed: boolean;
  children: ReactNode;
  onCollapsed?: () => void;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const height = useSharedValue(0);
  const latestCallback = useRef(onCollapsed);
  useLayoutEffect(() => {
    latestCallback.current = onCollapsed;
  }, [onCollapsed]);

  useLayoutEffect(() => {
    if (!collapsed) {
      progress.set(0);
      return;
    }
    let cancelled = false;
    const notify = () => {
      if (!cancelled) latestCallback.current?.();
    };
    if (reduced) {
      progress.set(1);
      queueMicrotask(notify);
    } else {
      progress.set(withTiming(1, { duration: 240, easing: easeOut }, (finished) => {
        if (finished) scheduleOnRN(notify);
      }));
    }
    return () => {
      cancelled = true;
      cancelAnimation(progress);
    };
  }, [collapsed, progress, reduced]);

  const closing = useAnimatedStyle<ViewStyle>(() => {
    if (!collapsed) return { maxHeight: openMaxHeight, opacity: 1, display: 'flex' };
    const remaining = reduced ? 0 : 1 - progress.get();
    return { maxHeight: height.get() * remaining, opacity: remaining, display: remaining <= 0 ? 'none' : 'flex' };
  });
  return (
    <Animated.View
      aria-hidden={collapsed}
      importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
      pointerEvents={collapsed ? 'none' : 'auto'}
      style={[collapsed && styles.clip, closing]}>
      <View style={styles.measured} onLayout={({ nativeEvent }) => height.set(nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

export function SlideIn({ children, style, from = 'right', duration = 300 }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  from?: 'right' | 'bottom';
  duration?: number;
}) {
  const progress = useEntrance(duration);
  const entry = useAnimatedStyle(() => {
    const remaining = 1 - progress.get();
    return {
      opacity: progress.get(),
      transform: [{ translateX: from === 'right' ? 16 * remaining : 0 }, { translateY: from === 'bottom' ? 48 * remaining : 0 }],
    };
  });
  return <Animated.View style={[style, entry]}>{children}</Animated.View>;
}

/** Flashes once when `value` changes: green, or red when a number went down. */
export function FlashRow({ value, children, style }: {
  value: string | number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const previous = useRef(value);
  const opacity = useSharedValue(0);
  const fell = useSharedValue(0);
  useLayoutEffect(() => {
    if (Object.is(previous.current, value)) return;
    fell.set(typeof value === 'number' && value < Number(previous.current) ? 1 : 0);
    previous.current = value;
    if (reduced) return;
    opacity.set(1);
    opacity.set(withTiming(0, { duration: 600, easing: easeOut }));
    return () => cancelAnimation(opacity);
  }, [fell, opacity, reduced, value]);
  const { greenSoft, redSoft } = c;
  const flash = useAnimatedStyle(() => ({ opacity: opacity.get(), backgroundColor: fell.get() ? redSoft : greenSoft }));
  return (
    <View style={style}>
      {!reduced && (
        <Animated.View
          pointerEvents="none"
          aria-hidden
          style={[StyleSheet.absoluteFill, { borderRadius: StyleSheet.flatten(style)?.borderRadius, borderCurve: 'continuous' }, flash]}
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  stamp: { alignSelf: 'flex-start', maxWidth: '100%' },
  clip: { overflow: 'hidden' },
  previous: { position: 'absolute', top: 0, left: 0, right: 0 },
  digits: { flexDirection: 'row', flexWrap: 'wrap' },
  pulse: { alignItems: 'center', justifyContent: 'center' },
  measured: { flexShrink: 0 },
});
