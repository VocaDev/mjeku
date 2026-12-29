// Swallows the second half of a double tap when something else has come under the finger in between: see src/lib/taps.ts.
// The browser tells what lies at a place, so there this guard does all of it. On a phone it sees a change of screen; a
// button that was replaced on the same screen is seen by the kit's `Pressable` (ui/press.tsx).
import { usePathname } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { buttonName, tapWatch } from '@/lib/taps';

const PRESSABLE = 'a, button, [role=button], [role=link], [role=tab], [role=radio], [role=switch], [role=checkbox]';
const buttonAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest(PRESSABLE) ?? null;
const nameOf = (button: Element) => buttonName(button.getAttribute('aria-label') ?? button.textContent ?? '');

export function DoubleTapGuard({ children }: { children: ReactNode }) {
  const path = usePathname();
  const screen = useRef(path);
  const [isStray] = useState(tapWatch);

  useLayoutEffect(() => {
    screen.current = path;
  }, [path]);

  // The browser presses buttons with `click`, which the responder system below does not stop.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let swallow = false;
    const down = (event: PointerEvent) => {
      const { clientX: x, clientY: y } = event;
      const from = screen.current;
      const button = buttonAt(x, y);
      const name = button && nameOf(button);
      swallow = event.isPrimary !== false && isStray({
        x, y, at: Date.now(),
        stillThere: () => screen.current === from && (!button || (buttonAt(x, y) === button && nameOf(button) === name)),
      });
      if (swallow) event.stopPropagation();
    };
    const follow = (event: Event) => {
      if (swallow) event.stopPropagation();
    };
    const click = (event: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      event.stopPropagation();
      event.preventDefault();
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('mousedown', follow, true);
    document.addEventListener('touchstart', follow, true);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('mousedown', follow, true);
      document.removeEventListener('touchstart', follow, true);
      document.removeEventListener('click', click, true);
    };
  }, [isStray]);

  return (
    <View style={styles.fill} onStartShouldSetResponderCapture={Platform.OS === 'web' ? undefined
      : ({ nativeEvent: e }) => {
        const from = screen.current;
        return e.touches.length < 2 && isStray({ x: e.pageX, y: e.pageY, at: Date.now(), stillThere: () => screen.current === from });
      }}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
