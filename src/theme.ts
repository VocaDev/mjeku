// Etiketa light and dark palettes (design/v2).
import { useMemo } from 'react';
import { useColorScheme, type TextStyle, type ViewStyle } from 'react-native';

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
  blue: '#86A9F2',
  onBlue: '#08140E',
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
};

/** Legacy colours for existing screens. */
export const fixed = {
  white: '#FFFFFF',
  onAmber: '#14211B',
} as const;

export const f = {
  display: 'ArchivoNarrow_700Bold',
  displaySemi: 'ArchivoNarrow_600SemiBold',
  body: 'AtkinsonHyperlegible_400Regular',
  bodyBold: 'AtkinsonHyperlegible_700Bold',
} as const;

export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 32: 32 } as const;
export const radius = { card: 18, label: 16, button: 14, input: 16, pill: 999 } as const;
export const touch = { min: 48, primary: 56 } as const;

const medName = { fontFamily: f.display, fontSize: 22, textTransform: 'uppercase' } satisfies TextStyle;

export const type = {
  title: { fontFamily: f.bodyBold, fontSize: 28, lineHeight: 34 },
  section: { fontFamily: f.bodyBold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: f.body, fontSize: 17, lineHeight: 25 },
  meta: { fontFamily: f.body, fontSize: 15, lineHeight: 21 },
  pill: { fontFamily: f.bodyBold, fontSize: 14 },
  tabLabel: { fontFamily: f.bodyBold, fontSize: 13 },
  medName,
  medNameLarge: { ...medName, fontSize: 28 },
  bigNumber: { fontFamily: f.display, fontSize: 28, fontVariant: ['tabular-nums'] },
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
