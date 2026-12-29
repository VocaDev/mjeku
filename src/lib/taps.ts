// The second tap of a double tap must not press what the first one brought under the finger: the screen behind a form that
// closed, or the opposite of the button itself ("Më njofto" becomes "Hiqmë nga lista", "Blloko" becomes "Hape").
// `DoubleTapGuard` and the kit's `Pressable` ask here, so no screen has to think of it.

export type Tap = {
  x: number;
  y: number;
  at: number;
  /** Asked at the next tap: whether what was pressed here is still at this place, under the same name. */
  stillThere: () => boolean;
};

/** Longer than the pause between the two taps of a double tap, shorter than it takes to read something new and choose. */
const DOUBLE_TAP_MS = 450;
/** How far apart the two taps of one finger land, at most. */
const REACH = 24;

export const isStrayTap = (first: Tap | undefined, second: Pick<Tap, 'x' | 'y' | 'at'>) => first !== undefined
  && second.at - first.at < DOUBLE_TAP_MS && Math.abs(second.x - first.x) < REACH && Math.abs(second.y - first.y) < REACH
  && !first.stillThere();

/** Remembers the last tap and says whether the next one is stray. A third quick tap after a stray one is stray too. */
export function tapWatch() {
  let last: Tap | undefined;
  return (tap: Tap) => {
    const stray = isStrayTap(last, tap);
    last = stray && last ? { ...tap, stillThere: last.stillThere } : tap;
    return stray;
  };
}

/** A button that only counts ("Edhe 3 orë") keeps its name when the number changes. */
export const buttonName = (label: string) => label.replace(/\d+/g, '#').trim();
