import assert from 'node:assert/strict';
import { test } from 'node:test';

const { checkCoords, parseCoordinate, parsePair } = await import('../src/lib/coords.ts');

test('a decimal comma counts like a point', () => {
  assert.equal(parseCoordinate(' 42,8914 '), 42.8914);
  assert.equal(parseCoordinate('20.866'), 20.866);
  assert.equal(parseCoordinate('42,89,14'), undefined);
  assert.equal(parseCoordinate('veri'), undefined);
});

test('a pasted pair is split into its two numbers', () => {
  assert.deepEqual(parsePair('42.8914, 20.866'), ['42.8914', '20.866']);
  assert.deepEqual(parsePair('42,8914; 20,8660'), ['42,8914', '20,8660']);
  assert.deepEqual(parsePair('42.8914,20.866'), ['42.8914', '20.866']);
  assert.equal(parsePair('42,8914'), undefined);
});

test('only a spot inside Kosovo is accepted, and no spot at all', () => {
  assert.deepEqual(checkCoords('', ''), { ok: true, coords: undefined });
  assert.deepEqual(checkCoords('42,8914', '20,866'), { ok: true, coords: { latitude: 42.8914, longitude: 20.866 } });
  assert.equal(checkCoords('42,8914', '').ok, false);
  assert.equal(checkCoords('20,866', '42,8914').ok, false);
  assert.equal(checkCoords('41,3275', '19,8187').ok, false);
});
