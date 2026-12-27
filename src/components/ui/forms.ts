// The drawings of the medicine forms, and which one belongs to a form from the official catalogue. No React here.

export type FormKey =
  | 'tablete' | 'kapsule' | 'shurup' | 'injeksion' | 'stilolaps' | 'inhalator' | 'sprej' | 'krem' | 'supozitor' | 'qeske'
  | 'pika-sy' | 'flaster' | 'panjohur';

/** Lower case, without the dots on ë and ç, one space between words. */
const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

/** A piece of the official form name -> its drawing. The longest piece found in the name wins. */
const NAMES: [string, FormKey][] = ([
  ['tablet', 'tablete'],
  ['pastil', 'tablete'],
  ['kapsul', 'kapsule'],
  ['shurup', 'shurup'],
  ['suspension oral', 'shurup'],
  ['tretësirë orale', 'shurup'],
  ['pika orale', 'shurup'],
  // Not the bottle with the spoon: these are never swallowed.
  ['pika për veshë', 'panjohur'],
  ['pika për hundë', 'panjohur'],
  ['stilolaps', 'stilolaps'],
  ['injeksion', 'injeksion'],
  ['infuzion', 'injeksion'],
  ['ampul', 'injeksion'],
  ['pluhur për injeksion', 'injeksion'],
  ['pluhur për infuzion', 'injeksion'],
  ['inhalator', 'inhalator'],
  ['për inhalim', 'inhalator'],
  ['sprej', 'sprej'],
  ['krem', 'krem'],
  ['pomad', 'krem'],
  ['xhel', 'krem'],
  ['pastë', 'krem'],
  ['supozitor', 'supozitor'],
  ['pluhur', 'qeske'],
  ['granula', 'qeske'],
  ['qesk', 'qeske'],
  ['pluhur për lëkurë', 'panjohur'],
  ['pluhur për suspension oral', 'qeske'],
  ['pluhur për tretësirë orale', 'qeske'],
  ['pika për sy', 'pika-sy'],
  ['flaster', 'flaster'],
] satisfies [string, FormKey][])
  .map(([name, key]): [string, FormKey] => [fold(name), key])
  .sort((a, b) => b[0].length - a[0].length);

/** "pluhur për injeksion" -> `injeksion`, "20 tableta" -> `tablete`, anything unknown -> `panjohur`. */
export function formKey(form: string): FormKey {
  const text = fold(form);
  return NAMES.find(([name]) => text.includes(name))?.[1] ?? 'panjohur';
}

/** The form as it is written beside the drawing: "Stilolaps", "20 tableta". */
export function formLabel(form: string): string {
  const text = form.trim();
  return text ? text[0].toUpperCase() + text.slice(1) : 'Forma e panjohur';
}

/** L = line, B = body, A = accent. 48 x 48, one line weight. */
const SHAPES: Record<FormKey, string> = {
  tablete: '<path d="M7 20v7c0 6.1 7.6 11 17 11s17-4.9 17-11v-7" fill="A"/><ellipse cx="24" cy="20" rx="17" ry="11" fill="B"/><path d="M13.5 24.5 34.5 15.5"/>',
  kapsule: '<g transform="rotate(-45 24 24)"><path d="M24 14.5h9.5a9.5 9.5 0 0 1 0 19H24z" fill="B"/><path d="M24 14.5h-9.5a9.5 9.5 0 0 0 0 19H24z" fill="A"/><path d="M29 19.5h4.5"/></g>',
  // A spoon beside the bottle: a bottle alone looked the same as the spray at list size.
  shurup: '<path d="M12 13v3c0 2.5-6 3.5-6 8.5V40a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3V24.5c0-5-6-6-6-8.5v-3z" fill="B"/><rect x="10" y="5" width="13" height="8" rx="2" fill="A"/><path d="M6 27h21v10H6z" fill="A"/><path d="M38.5 22v21"/><ellipse cx="38.5" cy="14" rx="5.5" ry="8" fill="A"/>',
  injeksion: '<g transform="rotate(45 24 24)"><path d="M24 38v9"/><path d="M18 12h12v22l-3 4h-6l-3-4z" fill="B"/><path d="M18 22h12v12l-3 4h-6l-3-4z" fill="A"/><path d="M14 12h20M24 12V2M19 2h10"/></g>',
  stilolaps: '<g transform="rotate(45 24 24)"><path d="M24 43v5"/><path d="M18 15h12v22l-3.5 6h-5L18 37z" fill="B"/><path d="M19.5 0h9a1.5 1.5 0 0 1 1.5 1.5V15H18V1.5A1.5 1.5 0 0 1 19.5 0z" fill="A"/><path d="M24 21v9" stroke-width="3"/></g>',
  inhalator: '<rect x="22" y="4" width="13" height="16" rx="3" fill="B"/><path d="M19 14h19v21a7 7 0 0 1-7 7H8a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h11z" fill="A"/><path d="M12 29v13"/>',
  // The droplets say "spray" before the bottle does.
  sprej: '<path d="M20 26a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v14a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3z" fill="A"/><path d="M26 15h10v7H26z" fill="B"/><path d="M22 7h13a3 3 0 0 1 3 3v5H25v-3h-3z" fill="B"/><path d="M16 9.5h.01M10.5 5.5h.01M10.5 13.5h.01M5 2.5h.01M5 9.5h.01M5 16.5h.01" stroke-width="3"/>',
  krem: '<path d="M10 5h28v5l-5 25H15l-5-25z" fill="B"/><path d="M10 5h28v5H10z" fill="B"/><path d="M12 19.5h24L34 29H14z" fill="A"/><path d="M17 35h14v6a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2z" fill="B"/>',
  // Two torpedoes in their foil strip: alone, one looked like a bullet or a crayon.
  supozitor: '<rect x="3" y="5" width="42" height="38" rx="3" fill="B"/><path d="M8 37V23c0-7 3.2-13 6.25-13s6.25 6 6.25 13v14z" fill="A"/><path d="M27.5 37V23c0-7 3.2-13 6.25-13S40 16 40 23v14z" fill="A"/><path d="M24 6v36" stroke-dasharray="1.5 3.5"/>',
  qeske: '<path d="M9 8l3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3v32l-3 3-3-3-3 3-3-3-3 3-3-3-3 3-3-3-3 3-3-3z" fill="B"/><path d="M9 17h30v16H9z" fill="A"/><circle cx="24" cy="25" r="4" fill="B"/>',
  'pika-sy': '<path d="M24 3c4 5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0C17.5 11 20 8 24 3z" fill="A"/><path d="M4 34c5.5-7 12-10.5 20-10.5S38.5 27 44 34c-5.5 7-12 10.5-20 10.5S9.5 41 4 34z" fill="B"/><circle cx="24" cy="34" r="6" fill="A"/><circle cx="24" cy="34" r="1.8" fill="L"/>',
  flaster: '<g transform="rotate(-45 24 24)"><rect x="3" y="14" width="42" height="20" rx="10" fill="B"/><path d="M16 14h16v20H16z" fill="A"/><path d="M22 21h.01M26 21h.01M22 27h.01M26 27h.01" stroke-width="2.4"/></g>',
  panjohur: '<path d="M7 15 31 15 31 43 7 43z" fill="B"/><path d="M31 15l9-7v28l-9 7z" fill="A"/><path d="M7 15l9-7h24l-9 7z" fill="B"/><path d="M13 23h12M13 29h8"/>',
};

const cache = new Map<string, string>();

/** The drawing as an image address. Base64, because Android reads a data address only that way. */
export function formUri(key: FormKey, colors: { line: string; body: string; accent: string }): string {
  const id = [key, colors.line, colors.body, colors.accent].join();
  let uri = cache.get(id);
  if (!uri) {
    const shape = SHAPES[key].replace(/fill="([LBA])"/g, (_, role: string) =>
      `fill="${role === 'L' ? colors.line : role === 'B' ? colors.body : colors.accent}"`);
    uri = `data:image/svg+xml;base64,${btoa(
      `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48" fill="none" stroke="${colors.line}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`,
    )}`;
    cache.set(id, uri);
  }
  return uri;
}
