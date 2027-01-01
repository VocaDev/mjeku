/** Onest in the menu's weight is at most this wide per letter, as a part of its size. Checked with the names in tests/tabs.test.mjs. */
const LETTER = 0.54;
/** Above this the name would leave the bar's own height. */
const MOST = 1.5;

/**
 * The size to ask for so that the longest name of the bottom menu stays whole. Android multiplies it by the phone's text
 * size, without a limit, and cuts a name that is wider than its tab ("Rezervi…"). So the names grow with the phone's text
 * only as far as the longest one still fits.
 */
export function tabLabelSize(names: readonly string[], base: number, width: number, fontScale: number): number {
  const tab = width / names.length - 2;
  const fits = tab / (Math.max(...names.map((name) => name.length)) * LETTER * base);
  return (base * Math.min(fontScale, MOST, fits)) / fontScale;
}
