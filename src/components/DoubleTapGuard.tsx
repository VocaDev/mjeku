// The second tap of a double tap must not land on the screen that the first one opened or uncovered: "Krijo llogari"
// closes the form, and the tap that follows would open whatever medicine lies at the same place on the home screen.
import { usePathname } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { isStrayTap, type Tap } from '@/lib/taps';

export function DoubleTapGuard({ children }: { children: ReactNode }) {
  const path = usePathname();
  const screen = useRef(path);
  const last = useRef<Tap>(undefined);

  useLayoutEffect(() => {
    screen.current = path;
  }, [path]);

  const stray = (x: number, y: number) => {
    const tap = { x, y, at: Date.now(), path: screen.current };
    const result = isStrayTap(last.current, tap);
    last.current = tap;
    return result;
  };

  // The browser presses buttons with `click`, which the responder system below does not stop.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let swallow = false;
    const down = (event: PointerEvent) => {
      swallow = event.isPrimary !== false && stray(event.clientX, event.clientY);
    };
    const click = (event: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      event.stopPropagation();
      event.preventDefault();
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('click', click, true);
    };
  }, []);

  return (
    <View style={styles.fill} onStartShouldSetResponderCapture={Platform.OS === 'web' ? undefined
      : ({ nativeEvent: e }) => e.touches.length < 2 && stray(e.pageX, e.pageY)}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
