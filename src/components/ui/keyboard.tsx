import { HeaderHeightContext } from 'expo-router/react-navigation';
import { use, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Around everything that scrolls and has a text field. Android draws the app from edge to edge and keeps the window as tall
 * as it was when the keyboard opens, so the keyboard lies over the page. This gives the page only the room above it, and
 * the scroll view inside then brings the field being typed in into view by itself. `Screen` and `SheetFrame` have it.
 */
export function AboveKeyboard({ children, style, inModal }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Inside a `Modal`, which covers the header of the screen that opened it. */
  inModal?: boolean;
}) {
  // The view knows its place only inside the screen, and the native header is above that.
  const header = use(HeaderHeightContext) ?? 0;
  if (Platform.OS !== 'android') return style ? <View style={style}>{children}</View> : children;
  return <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inModal ? 0 : header} style={[{ flex: 1 }, style]}>{children}</KeyboardAvoidingView>;
}
