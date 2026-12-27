// Design v4 "Tani": light and dark palettes, grounds, type, spacing and radii. How to use them: docs/KOMPONENTET.md.
import { createContext, use, useMemo } from 'react';
import { Platform, useColorScheme, type TextStyle, type ViewStyle } from 'react-native';

const light = {
  /** Behind everything: plain white. What separates things is space and a hairline, never a grey page. */
  page: '#FFFFFF',
  /** Sheets, and anything that floats. */
  surface: '#FFFFFF',
  /** Tonal buttons, steppers, keys, a pressed row. */
  raised: '#EDF1EF',
  /** Between rows. */
  hairline: '#DCE3DF',
  /** Titles and names, and the border of the search field. */
  ink: '#10231C',
  /** Meta lines, body text under a title. */
  secondary: '#46564F',
  /** Timestamps and footnotes. Never for something you must read to act. */
  muted: '#5F6D66',
  /** Borders of text inputs only. */
  field: '#74827B',
  green: '#0B7A4B',
  onGreen: '#FFFFFF',
  greenText: '#0B6B42',
  greenSoft: '#E9F2ED',
  /** Doctors and appointments only. */
  blue: '#2450B0',
  onBlue: '#FFFFFF',
  blueText: '#2450B0',
  blueSoft: '#ECF0FA',
  /** Only "low" or "check the stock". Never for "Me recetë". */
  amberText: '#8A5300',
  amberSoft: '#FCF0D4',
  red: '#B3261E',
  onRed: '#FFFFFF',
  redSoft: '#FBE6E3',
  /** A button that can't be pressed yet: flat grey, never a faded copy of its colour. */
  disabled: '#EDF1EF',
  onDisabled: '#74827B',

  /** The one dark block of a screen (`NowBlock`), for the patient and the pharmacy. */
  block: '#0C3B2E',
  onBlock: '#FFFFFF',
  onBlockSecondary: '#C4DACF',
  blockLine: '#2F5A4C',
  /** The outline of the second button on a block. */
  blockField: '#85A095',
  /** The same block for the doctor. */
  blockDoctor: '#1B2F63',
  onBlockDoctorSecondary: '#C9D4F0',
  blockDoctorLine: '#43578C',
  blockDoctorField: '#8D9ABF',
  /** The whole ticket in its last 30 minutes. Nothing else is ever this colour. */
  warnGround: '#F4B740',
  onWarnGround: '#241A04',
  onWarnSecondary: '#4A3808',
  warnLine: '#D39A25',
  warnField: '#7A5B12',
  /** The whole ticket once it has expired. */
  offGround: '#E4E8E6',
  /** The box and the buttons on it. */
  offRaised: '#FFFFFF',

  /** The three colours of the medicine drawings (`FormIcon`). */
  formLine: '#14352A',
  formBody: '#FFFFFF',
  formAccent: '#A9CDBB',

  /** @deprecated Use `page`. */
  paper: '#FFFFFF',
  /** @deprecated Use `surface`. */
  card: '#FFFFFF',
  /** @deprecated Use `raised`. */
  card2: '#EDF1EF',
  /** @deprecated Use `hairline`. */
  line: '#DCE3DF',
  /** @deprecated Filled amber is gone: use `green`, or `StatusText` with the tone "low". */
  amber: '#F2A007',
  /** @deprecated See `amber`. */
  onAmber: '#16241E',
  /** @deprecated Use `field` for borders or `muted` for text. */
  grey: '#74827B',
  /** @deprecated Use `raised`, or the `LoadingRows` component. */
  skeleton: '#EDF1EF',
};

export type Palette = typeof light;

const dark: Palette = {
  page: '#101614',
  surface: '#18201D',
  raised: '#232D29',
  hairline: '#29332F',
  ink: '#ECF2EE',
  secondary: '#AEBBB4',
  muted: '#909D96',
  field: '#74817A',
  green: '#3DB27A',
  onGreen: '#04140C',
  greenText: '#6FD09F',
  greenSoft: '#1C2723',
  blue: '#3563D6',
  onBlue: '#FFFFFF',
  blueText: '#93B2F5',
  blueSoft: '#1B2338',
  amberText: '#F0B34A',
  amberSoft: '#3A2E10',
  red: '#FF8A7A',
  onRed: '#160604',
  redSoft: '#3D1C18',
  disabled: '#232D29',
  onDisabled: '#7B8780',

  block: '#0F4636',
  onBlock: '#FFFFFF',
  onBlockSecondary: '#C2DACE',
  blockLine: '#35685A',
  blockField: '#87A79B',
  blockDoctor: '#233C7A',
  onBlockDoctorSecondary: '#CBD6F2',
  blockDoctorLine: '#4A62A0',
  blockDoctorField: '#94A4D0',
  warnGround: '#F4B740',
  onWarnGround: '#241A04',
  onWarnSecondary: '#4A3808',
  warnLine: '#D39A25',
  warnField: '#7A5B12',
  offGround: '#262E2B',
  offRaised: '#35403B',

  formLine: '#DCE9E2',
  formBody: '#1B2622',
  formAccent: '#4F7F6B',

  paper: '#101614',
  card: '#18201D',
  card2: '#232D29',
  line: '#29332F',
  amber: '#F0B34A',
  onAmber: '#04140C',
  grey: '#74817A',
  skeleton: '#232D29',
};

export const palettes = { light, dark };

// ---------- grounds ----------

/**
 * What a piece of the screen lies on. Everything inside a `Ground` (ui/ground.tsx) gets the colours that read on it, from
 * the same `useColors()`: a `Button`, a `FormIcon` or the bell work on a dark block without a single extra prop.
 * - `block`, `blockDoctor`: the dark block.
 * - `warn`, `off`: the ticket in its last 30 minutes, and expired.
 * - `panel`: always white, also in the dark, so a QR code scans.
 */
export type GroundName = 'page' | 'block' | 'blockDoctor' | 'warn' | 'off' | 'panel';

/** One text colour, a white main button, an outlined second one. A solid colour carries no second hue (red, amber, green). */
function solid(base: Palette, look: {
  ground: string; ink: string; secondary: string; line: string; field: string; main: string; onMain: string;
}): Palette {
  const { ground, ink, secondary, line, field, main, onMain } = look;
  return {
    ...base,
    page: ground, surface: ground, raised: line, hairline: line, ink, secondary, muted: secondary, field,
    green: main, onGreen: onMain, greenText: ink, greenSoft: line,
    blue: main, onBlue: onMain, blueText: ink, blueSoft: line,
    amberText: ink, amberSoft: line, red: ink, onRed: ground, redSoft: line,
    disabled: line, onDisabled: secondary,
    paper: ground, card: ground, card2: line, line, grey: field, skeleton: line,
  };
}

function groundsOf(base: Palette): Record<GroundName, Palette> {
  const white = { main: light.surface, onMain: light.ink };
  return {
    page: base,
    block: {
      ...solid(base, { ground: base.block, ink: base.onBlock, secondary: base.onBlockSecondary, line: base.blockLine, field: base.blockField, ...white }),
      formLine: '#E3F0E9', formBody: '#174A3B', formAccent: '#5E9680',
    },
    blockDoctor: {
      ...solid(base, { ground: base.blockDoctor, ink: base.onBlock, secondary: base.onBlockDoctorSecondary, line: base.blockDoctorLine, field: base.blockDoctorField, ...white }),
      formLine: '#E6ECFA', formBody: '#2A4180', formAccent: '#7C92CC',
    },
    warn: {
      ...solid(base, {
        ground: base.warnGround, ink: base.onWarnGround, secondary: base.onWarnSecondary, line: base.warnLine, field: base.warnField,
        main: base.onWarnGround, onMain: '#FFFFFF',
      }),
      formLine: base.onWarnGround, formBody: '#FFFFFF', formAccent: base.warnLine,
    },
    off: { ...base, page: base.offGround, surface: base.offGround, paper: base.offGround, raised: base.offRaised, greenSoft: base.offRaised },
    panel: light,
  };
}

const grounds = { light: groundsOf(light), dark: groundsOf(dark) };

/** Set by `Ground` (ui/ground.tsx). Screens don't use it directly. */
export const GroundContext = createContext<GroundName>('page');

// ---------- type ----------

/**
 * One font for everything: Onest, the same on every phone. `useAppFonts` (ui/fonts.ts) loads its four weights under this
 * one name, so a weight is just `fontWeight`. If it can't be loaded, the phone's own font takes over with the same weights.
 */
export const FONT_NAME = 'MjekuOnest';
// A browser without the font would fall back to a serif, so the web gets a full list.
const FONT = Platform.OS === 'web' ? `${FONT_NAME}, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` : FONT_NAME;
export const f = {
  family: FONT,
  /** @deprecated Archivo Narrow is gone: everything is Onest. */
  display: FONT,
} as const;

/** The weights: spread them into a text style (`...sys.bold`). */
export const sys = {
  regular: { fontFamily: FONT, fontWeight: '400' },
  medium: { fontFamily: FONT, fontWeight: '500' },
  /** Titles, names, buttons. */
  bold: { fontFamily: FONT, fontWeight: '600' },
  /** Counts and the time that is left. */
  heavy: { fontFamily: FONT, fontWeight: '700' },
} as const satisfies Record<string, TextStyle>;

/** The 4-point grid. 20 at the screen edge, 12 from picture to text, 32 between groups, 4 to a title. */
export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 32: 32, 40: 40, 56: 56 } as const;

/** Corner radii. Pair them with `borderCurve: 'continuous'`. */
export const radius = {
  /** Buttons, search field, inputs, stepper, keypad key. */
  control: 12,
  /** The 48-high button at the end of a row, a time slot. */
  rowButton: 10,
  /** The white panel of the ticket. */
  panel: 20,
  sheet: 28,

  /** @deprecated Rows have no box any more. Only the old `Card` still uses it. */
  group: 12,
  /** @deprecated A button is `control`. */
  capsule: 12,
  /** @deprecated Use `control`. */
  card: 12,
  /** @deprecated Use `control`. */
  label: 12,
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
  /** The button at the end of a row. */
  row: 48,
  /** The main action of a screen, search and form fields. */
  button: 56,
  /** @deprecated Use `button`: every main action is 56 high. */
  primary: 56,
  /** @deprecated Use `hit`. */
  min: 48,
} as const;

/** Fixed-width digits, for codes, times and counts that stand alone. Never in running text: it leaves a gap after a "1". */
const digits = { fontVariant: ['tabular-nums'] } satisfies TextStyle;
const title = { ...sys.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.45 } satisfies TextStyle;

export const type = {
  /** The title of a screen, a sheet and the block. */
  title,
  /** The title of a block inside a page, under something else. */
  blockTitle: { ...sys.bold, fontSize: 25, lineHeight: 31, letterSpacing: -0.3 },
  /** Above rows: 32 above it, 4 below. */
  section: { ...sys.bold, fontSize: 20, lineHeight: 26 },
  /** A pharmacy, a doctor, a medicine, in sentence case. */
  rowTitle: { ...sys.bold, fontSize: 17, lineHeight: 23 },
  body: { ...sys.regular, fontSize: 17, lineHeight: 24 },
  /** The line under a row title, in `secondary`. The smallest size for anything needed to decide. */
  meta: { ...sys.regular, fontSize: 15, lineHeight: 21 },
  /** A note under a group, in `muted`. */
  footnote: { ...sys.regular, fontSize: 14, lineHeight: 20 },
  /** The label of a 56-high button. */
  button: { ...sys.bold, fontSize: 18, lineHeight: 24 },
  /** The label of a 48-high button, and a filter tab. */
  buttonSmall: { ...sys.bold, fontSize: 16, lineHeight: 22 },
  tabLabel: { ...sys.bold, fontSize: 12 },
  /** The pickup code on the ticket: read from across the counter. */
  pickupCode: { ...sys.bold, ...digits, fontSize: 88, lineHeight: 92, letterSpacing: 2 },
  /** The time left on the ticket. */
  timeLeft: { ...sys.heavy, fontSize: 22, lineHeight: 28 },
  /** A count or a stock number. */
  number: { ...sys.heavy, ...digits, fontSize: 20, lineHeight: 26 },
  /** The hour at the start of a row in the doctor's day. */
  time: { ...sys.bold, ...digits, fontSize: 17, lineHeight: 23 },

  /** @deprecated The same as `title`. */
  largeTitle: title,
  /** @deprecated A status is `StatusText`, not a pill. */
  pill: { ...sys.bold, fontSize: 14 },
  /** @deprecated Use `rowTitle`. */
  medName: { ...sys.bold, fontSize: 20, lineHeight: 26 },
  /** @deprecated Use `title`. */
  medNameLarge: { ...sys.bold, fontSize: 26, lineHeight: 32 },
  /** @deprecated Use `number`. */
  bigNumber: { ...sys.heavy, ...digits, fontSize: 28 },
  /** @deprecated Use `pickupCode`. */
  code: { ...sys.bold, ...digits, fontSize: 34 },
} satisfies Record<string, TextStyle>;

/** The one soft shadow, only for things that float over the page: the undo message, a map card. Nothing in the page has one. */
export const floatShadow = (c: Palette): ViewStyle => ({
  boxShadow: c.page === dark.page ? `0 0 0 1px ${c.hairline}` : '0 1px 2px rgba(16,35,28,0.08), 0 8px 24px rgba(16,35,28,0.12)',
});

/** @deprecated Nothing in the page has a shadow any more: this is only a hairline around it. What floats uses `floatShadow`. */
export const cardShadow = (c: Palette): ViewStyle => ({ boxShadow: `0 0 0 1px ${c.hairline}` });

// ---------- hooks ----------

export function useIsDark() {
  return useColorScheme() === 'dark';
}

/** The palette of the current theme, on the current ground. */
export function useColors(): Palette {
  const ground = use(GroundContext);
  return grounds[useIsDark() ? 'dark' : 'light'][ground];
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
