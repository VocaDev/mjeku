import { useWindowDimensions } from 'react-native';

import { space } from '@/theme';

/** The width of a bold letter, as a part of the font size: "Paracetamol" is 0.54, with a little to spare. */
const LETTER = 0.56;
/** No title gets smaller than this. */
const SMALLEST = 18;

/** How wide the longest word of a title is. */
const longestWord = (text: string, fontSize: number) =>
  Math.max(...text.split(/[\s-]+/).map((word) => word.length)) * LETTER * fontSize;

/**
 * Keeps a title from breaking inside a word ("Paracetam/ol") on a narrow phone or with large text. `beside` is what stands
 * next to it on the same line, with its gap. `fits` says it as a question, `style` is the smaller size when one is needed.
 */
export function useWordFit(text: string, { fontSize, maxScale }: { fontSize: number; maxScale: number }, beside = 0) {
  const { width, fontScale } = useWindowDimensions();
  const room = width - 2 * space[20] - beside;
  const need = longestWord(text, fontSize * Math.min(fontScale, maxScale));
  if (need <= room) return { fits: true, style: undefined };
  const size = Math.max(SMALLEST, Math.floor((fontSize * room) / need));
  return { fits: false, style: { fontSize: size, lineHeight: Math.round(size * 1.2) } };
}
