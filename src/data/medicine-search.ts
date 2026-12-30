// What a medicine search means, the same everywhere: the words as typed, or a name and a strength in any order ("aspirin
// 100", "100mg aspirin"). The database does the same in 20261231001000_search_name_and_strength.sql.
import { fold } from './data-contract';

type Searchable = { name: string; strength: string; aliases: string[]; substances?: string[] };

/**
 * Plain words with one space between them. "2,5" is written "2_5", and a number and its unit are held together by "~":
 * "100mg" and "100 MG" are both "100~mg". A unit that is still being typed ("100 m") counts too.
 */
export const doseText = (text: string) => fold(text)
  .replace(/_/g, ' ')
  .replace(/([0-9])[.,](?=[0-9])/g, '$1_')
  .replace(/[^a-z0-9%_µμ]+/g, ' ')
  .replace(/(^|[0-9 ])([µμ]g|ug)(?= |$)/g, '$1mcg')
  .replace(/(^| )([0-9_]+) ?(mcg|mg|ml|iu|ui|g|l|%|mc|m|i)(?= |$)/g, '$1$2~$3')
  .trim();

export type SearchTerms = {
  /** As typed. */
  phrase: string;
  /** The same as `doseText` writes it. */
  whole: string;
  /** What has to be in the name, a substance, another name or the strength. */
  words: string[];
  /** The numbers, with their unit when it was typed. */
  doses: string[];
  /** What the order of the results goes by: the words without the numbers and the units. */
  name: string;
};

const UNITS = ['mcg', 'mg', 'g', 'ml', 'l', 'iu', 'ui', '%'];
/** A repeated word counts once, and only the first 5 words and 5 numbers count, as in the database. */
const MOST = 5;

export function searchTerms(query: string): SearchTerms {
  const phrase = fold(query.slice(0, 160).trim());
  const whole = doseText(phrase);
  const parts = [...new Set(whole.split(' ').filter(Boolean))];
  const words = parts.filter((part) => !/^[0-9]/.test(part)).slice(0, MOST);
  const doses = parts.filter((part) => /^[0-9]/.test(part)).slice(0, MOST);
  const name = doses.length ? words.filter((word) => !UNITS.includes(word)).join(' ') : '';
  return { phrase, whole, words, doses, name: name || phrase };
}

type Prepared = { name: string; others: string[]; dose: string };
const prepared = new WeakMap<Searchable, Prepared>();

/** The medicine's words without capitals and accents, worked out once. */
export function wordsOf(m: Searchable): Prepared {
  let found = prepared.get(m);
  if (!found) {
    found = { name: fold(m.name), others: [...(m.substances ?? []), ...m.aliases].map(fold), dose: ` ${doseText(`${m.name} ${m.strength}`)} ` };
    prepared.set(m, found);
  }
  return found;
}

/** The whole name and strength, as on the pack: always this medicine, and first in every list. */
export const isWhole = (m: Searchable, { whole }: SearchTerms) => !!whole && wordsOf(m).dose === ` ${whole} `;

/**
 * A number is found from its start, so "10" already shows 100 mg while somebody types; `rightDose` puts the real 10 first.
 * A strength alone finds nothing: at least one word that is not a unit has to be in the name, a substance or another name.
 */
export function matchesTerms(m: Searchable, terms: SearchTerms): boolean {
  const { phrase, words, doses } = terms;
  if (!phrase) return false;
  const { name, others, dose } = wordsOf(m);
  const named = (word: string) => name.includes(word) || others.some((other) => other.includes(word));
  return named(phrase) || isWhole(m, terms) ||
    (words.some((word) => !UNITS.includes(word) && named(word)) && words.every((word) => named(word) || dose.includes(word)) && doses.every((number) => dose.includes(` ${number}`)));
}

const apart = (text: string) => text.replaceAll('~', ' ');
export const rightDose = (m: Searchable, { doses }: SearchTerms) =>
  doses.every((number) => apart(wordsOf(m).dose).includes(` ${apart(number)} `));
