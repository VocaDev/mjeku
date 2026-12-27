// The generated catalogue has no leftovers of the source list. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sql = readFileSync(new URL('../supabase/catalogue/medicines.sql', import.meta.url), 'utf8');
const rows = JSON.parse(sql.split('$katalogu$')[1]);

test('substances and strengths are clean', () => {
  const note = /syloid|avicel|overdose|overage|equiv|corresponding|\bwith (?:as|at)\b|=|\?/i;
  assert.deepEqual(rows.filter(([, strength, , , substances]) => strength.includes('?') || substances.some((s) => note.test(s))), []);
});

test('Paracetamol 500 mg is not called a prescription medicine', () => {
  const row = rows.find(([name, strength]) => name === 'Paracetamol' && strength === '500 mg');
  assert.equal(row[3], null);
});
