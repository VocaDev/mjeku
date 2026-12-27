import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { formKey, formLabel } from '../src/components/ui/forms.ts';

const FORMS = {
  '20 tableta': 'tablete', 'tableta gastrorezistente': 'tablete', pastila: 'tablete', kapsula: 'kapsule',
  shurup: 'shurup', 'suspension oral': 'shurup', 'tretësirë orale': 'shurup', 'pika orale': 'shurup',
  injeksion: 'injeksion', 'pluhur për injeksion': 'injeksion', 'koncentrat për infuzion': 'injeksion', stilolaps: 'stilolaps',
  inhalator: 'inhalator', 'pluhur për inhalim': 'inhalator', 'sprej për hundë': 'sprej', krem: 'krem', 'pomadë për sy': 'krem',
  supozitorë: 'supozitor', 'pluhur për suspension oral': 'qeske', granula: 'qeske', 'pika për sy': 'pika-sy',
  'flaster transdermal': 'flaster',
  // Never the bottle with a spoon, which says "drink it".
  'pika për veshë': 'panjohur', 'pika për hundë': 'panjohur', 'tretësirë për lëkurë': 'panjohur', shampon: 'panjohur',
};

test('the official form names get the right drawing', () => {
  for (const [form, key] of Object.entries(FORMS)) assert.equal(formKey(form), key, form);
  assert.equal(formLabel('pluhur për injeksion'), 'Pluhur për injeksion');
});

test('almost every medicine of the catalogue has a drawing of its own', () => {
  const sql = readFileSync(new URL('../supabase/catalogue/medicines.sql', import.meta.url), 'utf8');
  const rows = JSON.parse(sql.split('$katalogu$')[1]);
  const unknown = rows.filter((row) => formKey(row[2]) === 'panjohur');
  assert.ok(unknown.length < rows.length * 0.03, `${unknown.length} of ${rows.length}`);
});
