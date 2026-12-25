// Banaku light and dark palettes, type, spacing and radii (design/v3). How to use them: docs/KOMPONENTET.md.
import { useMemo } from 'react';
import { Platform, useColorScheme, type TextStyle, type ViewStyle } from 'react-native';

const light = {
  /** Behind everything. A cool neutral with a trace of green. */
  page: '#F2F3F0',
  /** Groups, sheets, hero cards. */
  surface: '#FFFFFF',
  /** Search field, tonal buttons, steppers, keys, a pressed row. */
  raised: '#E8EAE5',
  /** Between rows, and around groups in the dark. */
  hairline: 'rgba(22,36,30,0.12)',
  /** Titles and names. */
  ink: '#16241E',
  /** Meta lines, body text under a title. */
  secondary: '#4D5952',
  /** Timestamps and footnotes. Never for something you must read to act. */
  muted: '#636D66',
  /** Borders of text inputs only. */
  field: '#7D8780',
  green: '#0B7A4B',
  onGreen: '#FFFFFF',
  greenText: '#0B6B42',
  greenSoft: '#E2F3E9',
  /** Doctors and appointments only. */
  blue: '#2450B0',
  onBlue: '#FFFFFF',
  blueText: '#2450B0',
  blueSoft: '#E8EEFA',
  /** Only "low" or "check the stock". Never for "Me recetë". */
  amberText: '#8A5300',
  amberSoft: '#FCF0D4',
  red: '#B3261E',
  onRed: '#FFFFFF',
  redSoft: '#FBE6E3',
  /** A button that can't be pressed yet: flat grey, never a faded copy of its colour. */
  disabled: '#E8EAE5',
  onDisabled: '#7D8780',

  /** @deprecated Use `page`. */
  paper: '#F2F3F0',
  /** @deprecated Use `surface`. */
  card: '#FFFFFF',
  /** @deprecated Use `raised`. */
  card2: '#E8EAE5',
  /** @deprecated Use `hairline`. */
  line: 'rgba(22,36,30,0.12)',
  /** @deprecated Filled amber is gone: use `green`, or `StatusText` with the tone "low". */
  amber: '#F2A007',
  /** @deprecated See `amber`. */
  onAmber: '#16241E',
  /** @deprecated Use `field` for borders or `muted` for text. */
  grey: '#7D8780',
  /** @deprecated Use `raised`, or the `LoadingRows` component. */
  skeleton: '#E8EAE5',
};

export type Palette = typeof light;

const dark: Palette = {
  page: '#0E1110',
  surface: '#171B19',
  raised: '#232826',
  hairline: 'rgba(237,241,236,0.10)',
  ink: '#EDF1EC',
  secondary: '#B1BAB4',
  muted: '#8C968F',
  field: '#6E7A73',
  green: '#3DB27A',
  onGreen: '#04140C',
  greenText: '#6FD09F',
  greenSoft: '#163322',
  blue: '#3563D6',
  onBlue: '#FFFFFF',
  blueText: '#93B2F5',
  blueSoft: '#1A2440',
  amberText: '#F0B34A',
  amberSoft: '#3A2E10',
  red: '#FF8A7A',
  onRed: '#160604',
  redSoft: '#3D1C18',
  disabled: '#232826',
  onDisabled: '#7B8780',

  paper: '#0E1110',
  card: '#171B19',
  card2: '#232826',
  line: 'rgba(237,241,236,0.10)',
  amber: '#F0B34A',
  onAmber: '#04140C',
  grey: '#6E7A73',
  skeleton: '#232826',
};

/**
 * The drawn medicine pack. The same in light and dark, because it is an object, not chrome. The bands carry white text,
 * and none of them is green (available) or blue (doctor), so a pack never looks like a status.
 */
export const pack = {
  bands: ['#A8442A', '#7A5A12', '#3F5560', '#8A2F5A', '#1E6470', '#5E4636'],
  face: '#FFFFFF',
} as const;

/** @deprecated Legacy colours for existing screens. */
export const fixed = {
  white: '#FFFFFF',
  onAmber: '#14211B',
} as const;

/**
 * Text uses the platform's own font (SF Pro on iOS, Roboto on Android, the system UI font on the web), set by weight:
 * no `fontFamily` at all. Archivo Narrow (`f.display`) is only for print: the pack, the pickup code, stock counts and
 * the times in the doctor's timeline.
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

/** The 4-point grid. 20 at the screen edge, 16 inside a row, 12 from picture to text, 32 between groups, 8 to a title. */
export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 32: 32, 40: 40, 56: 56 } as const;

/** Corner radii. Pair them with `borderCurve: 'continuous'`. An inner corner = the outer one minus the padding. */
export const radius = {
  /** Groups and hero cards. */
  group: 16,
  /** Search field, inputs, stepper, time slot, filter button, keypad key. */
  control: 12,
  /** Buttons. */
  capsule: 999,
  packThumb: 6,
  pack: 10,
  sheet: 28,

  /** @deprecated Use `group`. */
  card: 16,
  /** @deprecated Use `group`. */
  label: 16,
  /** @deprecated Use `control`. */
  button: 12,
  /** @deprecated Use `control`. */
  input: 12,
  /** @deprecated A status has no shape: use `StatusText`. */
  pill: 999,
} as const;

export const touch = {
  /** The smallest area a finger gets: 44 pt on iOS and the web, 48 dp on Android. */
  hit: Platform.OS === 'android' ? 48 : 44,
  /** A normal button. */
  button: 52,
  /** Staff answer buttons ("E kemi", "Erdhi"), and form fields. */
  primary: 56,
  /** @deprecated Use `hit`. */
  min: 48,
} as const;

const print = { fontFamily: f.display, fontVariant: ['tabular-nums'] } satisfies TextStyle;
const medName = { fontFamily: f.display, fontSize: 22, textTransform: 'uppercase' } satisfies TextStyle;

export const type = {
  /** Top-level screens (a tab's root). `TopTitle` sets it. */
  largeTitle: { ...sys.heavy, fontSize: 34, lineHeight: 41 },
  /** Sheets and pushed screens. */
  title: { ...sys.heavy, fontSize: 28, lineHeight: 34 },
  /** Above a group: 32 above, 8 below. */
  section: { ...sys.bold, fontSize: 20, lineHeight: 25 },
  /** A pharmacy, a doctor, a medicine, in sentence case. */
  rowTitle: { ...sys.bold, fontSize: 17, lineHeight: 22 },
  body: { ...sys.regular, fontSize: 17, lineHeight: 24 },
  /** One line under a row title, in `secondary`. */
  meta: { ...sys.regular, fontSize: 15, lineHeight: 20 },
  /** Under a group, in `muted`. */
  footnote: { ...sys.regular, fontSize: 13, lineHeight: 18 },
  tabLabel: { ...sys.bold, fontSize: 13 },
  /** The pickup code on the ticket. */
  pickupCode: { ...print, fontSize: 64, lineHeight: 64, letterSpacing: 4 },
  /** Stock counts and timeline times: 22 to 28. */
  number: { ...print, fontSize: 22, lineHeight: 28 },
  /** The medicine name, only inside the drawn pack. */
  packName: { fontFamily: f.display, textTransform: 'uppercase' },

  /** @deprecated A status is `StatusText`, not a pill. */
  pill: { ...sys.bold, fontSize: 14 },
  /** @deprecated In lists use `rowTitle` in sentence case; uppercase narrow is only for the pack (`packName`). */
  medName,
  /** @deprecated See `medName`. */
  medNameLarge: { ...medName, fontSize: 28 },
  /** @deprecated Use `number`. */
  bigNumber: { ...sys.heavy, fontSize: 28, fontVariant: ['tabular-nums'] },
  /** @deprecated Use `pickupCode`. */
  code: { ...print, fontSize: 34 },
} satisfies Record<string, TextStyle>;

/**
 * The one soft shadow, only for the hero object of a screen (ticket, current visit, admin queue) and things that float.
 * Rows and groups have none. In the dark a hairline does the job.
 */
export const heroShadow = (c: Palette): ViewStyle => ({
  boxShadow: c.page === light.page
    ? '0 1px 2px rgba(22,36,30,0.06), 0 10px 28px rgba(22,36,30,0.09)'
    : `0 0 0 1px ${c.hairline}`,
});

/** @deprecated Use `heroShadow`, and only on a hero object. */
export const cardShadow = heroShadow;

export function useIsDark() {
  return useColorScheme() === 'dark';
}

export function useColors(): Palette {
  return useIsDark() ? dark : light;
}

export type RoleKey = 'patient' | 'pharmacy' | 'doctor' | 'admin';
export const roleColor = (c: Palette, role: RoleKey) =>
  role === 'pharmacy' ? c.green : role === 'doctor' ? c.blue : role === 'admin' ? c.amberText : c.ink;

/** `const useStyles = makeStyles((c) => StyleSheet.create({...}))`, then `const st = useStyles()` in the component. */
export function makeStyles<T>(factory: (c: Palette) => T) {
  return function useStyles(): T {
    const c = useColors();
    return useMemo(() => factory(c), [c]);
  };
}

export const palettes = { light, dark };
