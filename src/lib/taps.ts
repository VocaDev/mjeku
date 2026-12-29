export type Tap = { x: number; y: number; at: number; path: string };

/** Longer than the pause between the two taps of a double tap, shorter than it takes to read a new screen and choose. */
const DOUBLE_TAP_MS = 450;
/** How far apart the two taps of one finger land, at most. */
const REACH = 24;

/** The second half of a double tap, at the same place, while another screen has come under the finger in between. */
export const isStrayTap = (first: Tap | undefined, second: Tap) => first !== undefined && first.path !== second.path
  && second.at - first.at < DOUBLE_TAP_MS && Math.abs(second.x - first.x) < REACH && Math.abs(second.y - first.y) < REACH;
