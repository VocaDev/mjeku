// The search of the app over the WHOLE catalogue that goes to the database, not only the demo's part of it.
// The database checks itself the same way: supabase/catalogue/check_search.sql.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { doseInMg, doseText, isWhole, matchesTerms, searchTerms } = await import('../src/data/medicine-search.ts');
const demo = await import('../src/data/demo.ts');

const sql = readFileSync(new URL('../supabase/catalogue/medicines.sql', import.meta.url), 'utf8');
const medicines = JSON.parse(sql.split('$katalogu$')[1]).map(([name, strength, form, rx, substances, , , aliases], i) =>
  ({ id: `c${i}`, name, strength, form, rx: rx !== false, substances, aliases }));

test('every medicine of the catalogue is found by its own name and strength, and comes first', () => {
  assert.ok(medicines.length > 3000);
  const ask = (m) => searchTerms(`${m.name} ${m.strength}`);
  assert.deepEqual(medicines.filter((m) => !matchesTerms(m, ask(m))).map((m) => `${m.name} ${m.strength}`), []);
  // First: only another medicine with the same words can stand before it. The search shows 50.
  const same = new Map();
  for (const m of medicines) same.set(ask(m).whole, (same.get(ask(m).whole) ?? 0) + 1);
  assert.ok(medicines.every((m) => isWhole(m, ask(m)) || ask(m).phrase.length >= 159));
  assert.ok(Math.max(...same.values()) < 10);
});

test('every strength is also found in the other unit, 1000 mg for 1 g and 0,1 mg for 100 mcg', () => {
  let checked = 0;
  for (const m of medicines) {
    const [, number, unit, rest] = /^([0-9]+(?:,[0-9]+)?) (g|mg|mcg)((?![a-z]).*)$/.exec(m.strength) ?? [];
    if (!unit || number.endsWith(',000')) continue;
    // Ten decimals are more than any strength has, and hide the rounding of this test's own sum.
    const other = String(Number((Number(number.replace(',', '.')) * (unit === 'g' ? 1000 : 0.001)).toFixed(10)));
    if (other.includes('e')) continue;
    const query = `${m.name} ${other.replace('.', ',')} ${unit === 'mg' ? 'g' : 'mg'}${rest}`;
    assert.ok(matchesTerms(m, searchTerms(query)), query);
    checked += 1;
  }
  assert.ok(checked > 2500, String(checked));
  const answer = (query) => medicines.filter((m) => matchesTerms(m, searchTerms(query))).map((m) => `${m.name} ${m.strength}`);
  assert.deepEqual(answer('metformin 1g'), answer('metformin 1000mg'));
  assert.ok(answer('metformin 1g').includes('Glucophage 1 g') && answer('metformin 1g').includes('Glucophage XR 1000 mg'));
  assert.deepEqual(answer('metformin 0.5 g'), answer('metformin 500 mg'));
  assert.ok(answer('metformin 0,5 g').length > 0);
});

test('only weights are turned into mg', () => {
  for (const [text, mg] of [['1 g', '1000~mg'], ['0,5 g', '500~mg'], ['2,250 g', '2250~mg'], ['0,50 mg', '0_5~mg'], ['100 µg', '0_1~mg'],
    ['0,25 mcg', '0_00025~mg'], ['1.000 mg', '1000~mg'], ['0,000 mg', '0~mg'], ['007 mg', '7~mg'], ['1200 mcg', '1_2~mg'],
    ['5 ml', '5~ml'], ['1,000 IU', '1_000~iu'], ['0,1%', '0_1~%'], ['2 l', '2~l'], ['1000', '1000'], ['100 m', '100~m'], ['3 mg/ml', '3~mg ml']]) {
    assert.equal(doseInMg(doseText(text)), mg, text);
  }
});

test('the strength as on the pack finds the medicine, for the patient and in the stock', () => {
  const state = { ...demo.getState(), medicines };
  const first = (query) => demo.searchMedicines(state, query, 50).slice(0, 1).map((m) => `${m.name} ${m.strength}`)[0];
  assert.equal(first('Adozin 3 mg/ml'), 'Adozin 3 mg/ml');
  assert.equal(first('3mg/ml adozin'), 'Adozin 3 mg/ml');
  const long = medicines.find((m) => m.strength === '(160 mg + 1 mg + 15 mg)/5 ml');
  assert.equal(first(`${long.name} ${long.strength}`), `${long.name} ${long.strength}`);
  assert.equal(demo.searchStock(state, 'ph1', 'Adozin 3 mg/ml')[0].name, 'Adozin');
  // Another strength, or a unit alone, is not the medicine.
  assert.equal(first('Adozin 7 mg/ml'), undefined);
  assert.equal(first('mg/ml'), undefined);
});

test('a repeated word counts once, and only the first five words and numbers count', () => {
  const { words, doses } = searchTerms(`a b c d e f g h${' 1'.repeat(40)} 2 3 4 5 6 7`);
  assert.deepEqual([words, doses], [['a', 'b', 'c', 'd', 'e'], ['1', '2', '3', '4', '5']]);
});
