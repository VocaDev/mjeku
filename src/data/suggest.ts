// "Mos deshe Paracetamol?": the names closest to a search that found nothing. The demo works it out here; the database
// does the same in `suggest_medicines` (20261231000400), with pg_trgm.
import { fold } from './data-contract';

type Named = { name: string; substances?: string[]; aliases: string[] };

/** Below this two words only happen to share a few letters. The same number is in the database function. */
const ALIKE = 0.35;
const SUGGESTIONS = 3;

/** The groups of three letters of each word, as pg_trgm cuts them: "asp" gives "  a", " as", "asp", "sp ". */
function trigrams(text: string) {
  const found = new Set<string>();
  for (const word of text.split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) found.add(padded.slice(i, i + 3));
  }
  return found;
}

/** pg_trgm's similarity: the share of all groups that both texts have. 1 is the same words, 0 is nothing in common. */
export function similarity(a: string, b: string) {
  const [first, second] = [trigrams(a), trigrams(b)];
  const both = [...first].filter((group) => second.has(group)).length;
  return both ? both / (first.size + second.size - both) : 0;
}

const firstWord = (text: string) => text.split(' ')[0];

/**
 * At most three names or substances that look like what was typed, the closest first, then the more common one. Each of
 * them finds something. "Paracetamol DC" is left out beside "Paracetamol", which finds it too.
 */
export function suggestNames(medicines: Named[], query: string): string[] {
  const typed = fold(query).trim().replace(/\s+/g, ' ');
  if (typed.length < 4) return [];
  const names = new Map<string, { text: string; count: number }>();
  for (const { name, substances = [], aliases } of medicines) {
    for (const text of [name, ...substances, ...aliases].flatMap((full) => [full, firstWord(full)])) {
      const key = fold(text);
      if (key.length > 3) names.set(key, { text: names.get(key)?.text ?? text, count: (names.get(key)?.count ?? 0) + 1 });
    }
  }
  const alike = [...names]
    .map(([key, name]) => ({ key, ...name, score: Math.max(similarity(key, typed), similarity(key, firstWord(typed))) }))
    .filter(({ score }) => score >= ALIKE);
  return alike
    .filter(({ key }) => !alike.some((other) => other.key !== key && key.startsWith(other.key)))
    .sort((a, b) => b.score - a.score || b.count - a.count || (a.key < b.key ? -1 : 1))
    .slice(0, SUGGESTIONS)
    .map(({ text }) => text[0].toUpperCase() + text.slice(1));
}
