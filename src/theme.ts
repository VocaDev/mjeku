// Design direction B, "Kutia e barit" (see design/mjeku-ui.html). Light + dark palettes.
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

const light = {
  paper: '#F7F5EF',
  card: '#FFFFFF',
  ink: '#14211B',
  muted: '#5B6660',
  line: '#E3E0D6',
  green: '#00A651',
  greenSoft: '#E3F5EA',
  blue: '#2563C9',
  blueSoft: '#E6EEFA',
  amber: '#F2A007',
  amberSoft: '#FDF1D6',
  grey: '#8A958F',
  red: '#C8372D',
  redSoft: '#FBE7E5',
  skeleton: '#ECE9E0',
};

export type Palette = typeof light;

const dark: Palette = {
  paper: '#0F1512',
  card: '#19211D',
  ink: '#ECEFEA',
  muted: '#A3ADA7',
  line: '#2A3430',
  green: '#22C26B',
  greenSoft: '#123222',
  blue: '#6B9BEF',
  blueSoft: '#172540',
  amber: '#F2A007',
  amberSoft: '#3A2E10',
  grey: '#7D8882',
  red: '#F0705F',
  redSoft: '#3D1C18',
  skeleton: '#232C28',
};

/** Fixed colours that read well on both themes (text on solid green/blue/amber). */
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
