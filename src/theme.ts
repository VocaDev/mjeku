// Etiketa light and dark palettes (design/v2).
import { useMemo } from 'react';
import { Platform, useColorScheme, type TextStyle, type ViewStyle } from 'react-native';

const light = {
  paper: '#F6F4EE',
  card: '#FFFFFF',
  card2: '#FBFAF6',
  ink: '#16241E',
  muted: '#55615A',
  line: '#E2DED3',
  field: '#7D8780',
  green: '#0B7A4B',
  onGreen: '#FFFFFF',
  greenSoft: '#E2F3E9',
  greenText: '#0B6B42',
  blue: '#2450B0',
  onBlue: '#FFFFFF',
  blueSoft: '#E7EEFB',
  blueText: '#2450B0',
  amber: '#F2A007',
  onAmber: '#16241E',
  amberSoft: '#FCF0D4',
  amberText: '#8A5300',
  red: '#B3261E',
  onRed: '#FFFFFF',
  redSoft: '#FBE6E3',
  grey: '#7D8780',
  skeleton: '#E2DED3',
  /** A button that can't be pressed yet: flat grey, never a faded copy of its colour. */
  disabled: '#E6E3DA',
  onDisabled: '#868F89',
};

export type Palette = typeof light;

const dark: Palette = {
  paper: '#0F1513',
  card: '#18211D',
  card2: '#1F2A25',
  ink: '#EDF1EC',
  muted: '#A7B1AB',
  line: '#2B3631',
  field: '#6E7A73',
  green: '#3CCB82',
  onGreen: '#08140E',
  greenSoft: '#12301F',
  greenText: '#5ED99A',
  // A saturated mid blue with white text: the light pastel with dark text looked washed out on a dark screen.
  blue: '#3B6FE0',
  onBlue: '#FFFFFF',
  blueSoft: '#1A2744',
  blueText: '#86A9F2',
  amber: '#F3B23E',
  onAmber: '#08140E',
  amberSoft: '#3A2E10',
  amberText: '#F3B23E',
  red: '#FF8172',
  onRed: '#08140E',
  redSoft: '#3D1C18',
  grey: '#6E7A73',
  skeleton: '#2B3631',
  disabled: '#26302B',
  onDisabled: '#7B8780',
};

/** Legacy colours for existing screens. */
export const fixed = {
  white: '#FFFFFF',
  onAmber: '#14211B',
} as const;

/**
 * Text uses the platform's own font (SF Pro on iOS, Roboto on Android, the system UI font on the web), set by weight:
 * no `fontFamily` at all. Only the medicine label and the pickup code keep a display face (`f.display`, Archivo Narrow),
 * because they imitate print on a medicine box.
 */
export const f = {
  display: 'ArchivoNarrow_700Bold',
} as const;

/** Weights for the system font: spread them into a text style (`...sys.bold`). */
export const sys = {
  regular: { fontWeight: '400' },
  /** Buttons, labels, names: semibold, like iOS. */
  bold: { fontWeight: '600' },
  /** Titles and big numbers. */
  heavy: { fontWeight: '700' },
} as const satisfies Record<string, TextStyle>;

export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 32: 32 } as const;
/**
 * Corner radii. iOS and the web: roomy, drawn with continuous corners (`borderCurve`, see `ui.tsx`).
 * Android (Material 3): tighter cards and fields. Real buttons are capsules everywhere (`capsule`); `button` is the
 * rounded rectangle for controls that are not buttons (tiles, steppers, keys).
 */
export const radius = Platform.select({
  android: { card: 16, label: 12, button: 12, input: 12, pill: 999, capsule: 999 },
  default: { card: 20, label: 16, button: 14, input: 14, pill: 999, capsule: 999 },
});
export const touch = { min: 48, primary: 56 } as const;

const medName = { fontFamily: f.display, fontSize: 22, textTransform: 'uppercase' } satisfies TextStyle;

export const type = {
  title: { ...sys.heavy, fontSize: 28, lineHeight: 34 },
  section: { ...sys.bold, fontSize: 20, lineHeight: 26 },
  body: { ...sys.regular, fontSize: 17, lineHeight: 25 },
  meta: { ...sys.regular, fontSize: 15, lineHeight: 21 },
  pill: { ...sys.bold, fontSize: 14 },
  tabLabel: { ...sys.bold, fontSize: 13 },
  medName,
  medNameLarge: { ...medName, fontSize: 28 },
  bigNumber: { ...sys.heavy, fontSize: 28, fontVariant: ['tabular-nums'] },
  /** A pickup code: printed-label look, like the medicine name. */
  code: { fontFamily: f.display, fontSize: 34, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

const lightCardShadow: ViewStyle = {
  boxShadow: '0 1px 2px rgba(22,36,30,0.06), 0 8px 24px rgba(22,36,30,0.06)',
};

export const cardShadow = (c: Palette) => c.paper === light.paper ? lightCardShadow : undefined;

export function useIsDark() {
  return useColorScheme() === 'dark';
}

export function useColors(): Palette {
  return useIsDark() ? dark : light;
}

export type RoleKey = 'patient' | 'pharmacy' | 'doctor' | 'admin';
export const roleColor = (c: Palette, role: RoleKey) =>
  role === 'pharmacy' ? c.green : role === 'doctor' ? c.blue : role === 'admin' ? c.amber : c.ink;

/** `const useStyles = makeStyles((c) => StyleSheet.create({...}))`, then `const st = useStyles()` in the component. */
export function makeStyles<T>(factory: (c: Palette) => T) {
  return function useStyles(): T {
    const c = useColors();
    return useMemo(() => factory(c), [c]);
  };
}

export const palettes = { light, dark };
