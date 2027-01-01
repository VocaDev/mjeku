import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** Android: whether the keyboard is on the screen, so the bottom menu can make room for the page. Always false elsewhere. */
export function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}
