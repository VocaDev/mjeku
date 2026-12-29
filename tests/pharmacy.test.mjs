import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  handoverProblem, hoursText, parseHours, pharmacyQueue, shiftTime, stockUnsure, together,
} from '../src/components/pharmacy/logic.ts';
import { barcodeProblem, validPhone, wholeBarcode } from '../src/data/data-contract.ts';
import { connectionLost, SourceError } from '../src/data/news.ts';
import { isStrayTap } from '../src/lib/taps.ts';
import { openStatus } from '../src/components/hours.ts';

const MIN = 60_000;
const now = new Date(2026, 11, 28, 12, 0).getTime();
const question = (id, minutes, myAnswer = null) => ({ id, createdAt: now - minutes * MIN, myAnswer });
const reservation = (id, minutes, status = 'pending', more = {}) =>
  ({ id, createdAt: now - minutes * MIN, status, pharmacyId: 'ph1', pharmacy: { name: 'Barnatorja Ibri' }, ...more });

test('the queue: whoever waited longest first, but a reservation about to close goes before', () => {
  const order = (requests, reservations) => pharmacyQueue(requests, reservations, now).map((t) => t.key.split(':')[1]);
  assert.deepEqual(order([question('q7', 7), question('q35', 35)], [reservation('r12', 12)]), ['q35', 'r12', 'q7']);
  assert.deepEqual(order([question('q300', 300)], [reservation('r45', 45), reservation('r5', 5)]), ['r45', 'q300', 'r5']);
});

test('the queue leaves out what is answered, confirmed or already closed', () => {
  assert.deepEqual(pharmacyQueue([question('a', 5, 'has'), question('b', 5, 'no')],
    [reservation('c', 5, 'confirmed'), reservation('d', 61), reservation('e', 5, 'picked')], now), []);
});

test('a handover is refused with the reason', () => {
  const ready = reservation('r', 30, 'confirmed', { expiresAt: now + MIN });
  assert.equal(handoverProblem(ready, 'ph1', now), undefined);
  assert.match(handoverProblem(ready, 'ph2', now), /te Barnatorja Ibri/);
  assert.match(handoverProblem(null, 'ph1', now), /nuk është te barnatorja jote/);
  assert.match(handoverProblem({ ...ready, expiresAt: now }, 'ph1', now), /skadoi në 12:00/);
  for (const status of ['pending', 'picked', 'cancelled', 'rejected', 'unanswered', 'expired']) {
    assert.ok(handoverProblem({ ...ready, status, closedAt: now }, 'ph1', now), status);
  }
});

test('a stock change with a lost answer says what is known, and asks to look first when nothing is', () => {
  assert.equal(stockUnsure(5, 17), 'Lidhja u ndërpre dhe nuk dihet nëse u ruajt. Para kësaj ishin 5 kuti, tani në sistem janë 17 kuti.');
  assert.match(stockUnsure(undefined, 17), /Tani në sistem janë 17 kuti\.$/);
  assert.match(stockUnsure(5, undefined), /Kontrollo stokun para se ta provosh përsëri\.$/);
});

test('hours are written in the form the app and the database read', () => {
  for (const text of ['08:00–22:00', '22:00–06:00', '07:30–00:00', '24 orë']) {
    assert.equal(hoursText(parseHours(text)), text);
    assert.equal(openStatus(text, new Date(now)).known, true, text);
  }
  for (const text of ['08:00-22:00', '8–22', 'Hën–Pre 08:00–20:00', '']) assert.equal(parseHours(text), undefined, text);
});

test('the time moves by half an hour and goes round midnight', () => {
  assert.equal(shiftTime(8 * 60, 1), 8 * 60 + 30);
  assert.equal(shiftTime(8 * 60 + 10, 1), 8 * 60 + 30);
  assert.equal(shiftTime(8 * 60 + 10, -1), 8 * 60);
  assert.equal(shiftTime(0, -1), 23 * 60 + 30);
  assert.equal(shiftTime(23 * 60 + 30, 1), 0);
});

test('a phone number is groups of digits, not only signs', () => {
  for (const ok of ['', '028 000 101', '+383 44 000 000', '044/000-000', '(028) 000 101', '+383 (0)44 000 000', '044 - 000 000', ' 044000000 ']) {
    assert.equal(validPhone(ok), true, ok);
  }
  for (const bad of ['12345', 'telefon', '044 abc 000', '((((((123456', '123456((((', '(044 000 000', '044) 000 000', '044----000000',
    '+-044000000', '1234567890123456', '1'.repeat(40) + 'x']) {
    assert.equal(validPhone(bad), false, bad);
  }
});

test('a barcode with a wrong or swapped digit is refused: EAN-13, EAN-8 and UPC-A', () => {
  for (const ok of ['2000000000015', '4006381333931', '96385074', '036000291452']) assert.equal(barcodeProblem(ok), undefined, ok);
  for (const bad of ['2000000000016', '4006381333913', '96385075', '036000291453']) assert.match(barcodeProblem(bad), /nuk përputhet/, bad);
  for (const bad of ['', '123', '123456789', '40063813339310', 'abcdefgh']) assert.match(barcodeProblem(bad), /8, 12 ose 13/, bad);
  assert.equal(wholeBarcode('036000291452'), '0036000291452');
  assert.equal(barcodeProblem(wholeBarcode('036000291452')), undefined);
  assert.equal(wholeBarcode('96385074'), '96385074');
});

test('the second half of a double tap is recognised only when the screen changed under it', () => {
  const first = { x: 100, y: 400, at: 1000, path: '/register' };
  assert.equal(isStrayTap(first, { x: 103, y: 398, at: 1200, path: '/patient' }), true);
  assert.equal(isStrayTap(first, { x: 103, y: 398, at: 1200, path: '/register' }), false);
  assert.equal(isStrayTap(first, { x: 103, y: 398, at: 1600, path: '/patient' }), false);
  assert.equal(isStrayTap(first, { x: 180, y: 398, at: 1200, path: '/patient' }), false);
  assert.equal(isStrayTap(undefined, first), false);
});

test('news that did not load blames the connection only when nothing answered', () => {
  const unreachable = new TypeError('Network request failed');
  assert.equal(connectionLost([unreachable, unreachable]), true);
  assert.equal(connectionLost([unreachable, new SourceError('HTTP 500')]), false);
  assert.equal(connectionLost([unreachable], true), false);
  assert.equal(connectionLost([unreachable], false), true);
});

test('a number keeps its unit and a name its initial, long strengths can still wrap', () => {
  assert.equal(together('Ibuprofen 400 mg'), 'Ibuprofen 400\u00a0mg');
  assert.equal(together('Liridon K., me recetë'), 'Liridon\u00a0K., me recetë');
  assert.equal(together('Caffetin 250 mg + 210 mg'), 'Caffetin 250\u00a0mg + 210\u00a0mg');
  assert.equal(together('Insulinë Lantus'), 'Insulinë Lantus');
});
