import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, dateRange, dayMonth, dayPhrase, longDate, whenTitle } from '../src/components/doctors/dates.ts';
import { closedIn, closedRows, dayCells, fitsHours, isSettling, mergeSlots, ownVisit, visitNow } from '../src/components/doctors/day.ts';

const at = (d, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
const HOURS = { slotMinutes: 30, days: [null, ...Array.from({ length: 5 }, () => ({ from: 540, to: 960 })), null] };
const visit = (id, start, status = 'booked') => ({ id, start, status, minutes: 30 });

test('dates are Albanian without the browser knowing Albanian', () => {
  assert.equal(longDate(at(28, 14), at(27)), 'E hënë, 28 dhjetor');
  assert.equal(dateRange(at(28), at(31)), '28 deri 31 dhjetor');
  assert.equal(dateRange(at(28), at(34)), '28 dhjetor deri 3 janar');
  assert.equal(dayMonth(new Date(2027, 5, 3).getTime(), at(27)), '3 qershor 2027');
  assert.equal(dayPhrase(at(27, 9), at(27)), 'sot');
  assert.equal(dayPhrase(at(28, 9), at(27)), 'nesër');
  assert.equal(dayPhrase(at(29, 9), at(27)), 'të martën');
  assert.equal(dayPhrase(at(36, 9), at(27)), 'të martën, 5 janar');
  assert.equal(whenTitle(at(29, 14, 30), at(27)), 'Të martën në 14:30');
  // The night the clock goes forward is 23 hours long.
  assert.equal(addDays(new Date(2027, 2, 28).getTime(), 1), new Date(2027, 2, 29).getTime());
});

test('the block shows the patient inside, then the one whose time it is, then an early one', () => {
  const list = [visit('a', at(28, 9, 30), 'arrived'), visit('b', at(28, 10)), visit('c', at(28, 10, 30))];
  assert.equal(visitNow(list, at(28, 10, 5)).id, 'a');
  assert.equal(visitNow(list.slice(1), at(28, 10, 5)).id, 'b');
  assert.equal(visitNow(list.slice(2), at(28, 10, 5)).id, 'c');
  assert.equal(visitNow(list.slice(2), at(28, 9)), undefined);
  // Nobody marked the last visit of the day: it stays until somebody does.
  assert.equal(visitNow(list.slice(2), at(28, 12)).id, 'c');
  assert.equal(visitNow([visit('b', at(28, 10), 'done')], at(28, 10, 5)), undefined);
});

test('after a lost answer the patient finds their own booking, and never somebody else’s hour', () => {
  const mine = [{ ...visit('a', at(29, 10)), doctorId: 'd1' }, { ...visit('b', at(29, 11), 'cancelled'), doctorId: 'd1' }];
  assert.equal(ownVisit(mine, { doctorId: 'd1', start: at(29, 10) })?.id, 'a');
  assert.equal(ownVisit(mine, { doctorId: 'd2', start: at(29, 10) }), undefined);
  assert.equal(ownVisit(mine, { doctorId: 'd1', start: at(29, 11) }), undefined);
  // A move counts only when it is this appointment that stands at the new hour.
  assert.equal(ownVisit(mine, { doctorId: 'd1', start: at(29, 10), move: 'a' })?.id, 'a');
  assert.equal(ownVisit(mine, { doctorId: 'd1', start: at(29, 10), move: 'z' }), undefined);
});

test('free slots become stretches, and the day a row of cells', () => {
  const free = [at(28, 11), at(28, 11, 30), at(28, 13)];
  assert.deepEqual(mergeSlots(free, 30).map((g) => g.slots.length), [2, 1]);
  const closed = closedIn([{ id: 'o', doctorId: 'd', start: at(28, 12), end: at(28, 13) }], HOURS, at(28));
  const cells = dayCells({ visits: [visit('a', at(28, 10))], free, closed, slotMinutes: 30, current: 'a' });
  assert.deepEqual(cells.map((c) => c.state), ['now', 'free', 'free', 'blocked', 'blocked', 'free']);
  assert.equal(closedIn([{ id: 'o', doctorId: 'd', start: at(27), end: at(30) }], HOURS, at(28))[0].longer, true);
});

test('visits outside new hours are found', () => {
  assert.equal(fitsHours(HOURS, visit('a', at(28, 15, 30))), true);
  assert.equal(fitsHours(HOURS, visit('a', at(28, 16))), false);
  assert.equal(fitsHours(HOURS, visit('a', at(27, 10))), false);
});

test('a daily break is one row, two breaks far apart are two', () => {
  const lunch = (d) => ({ id: `l${d}`, doctorId: 'd', start: at(d, 12), end: at(d, 12, 30), note: 'Pushim' });
  const rows = closedRows([lunch(28), lunch(29), lunch(34), { id: 'h', doctorId: 'd', start: at(30), end: at(33) }, lunch(60)]);
  assert.deepEqual(rows.map((r) => r.ids.length), [3, 1, 1]);
  assert.deepEqual(rows[0].hours, { from: 720, to: 750 });
  assert.equal(rows[1].hours, null);
  assert.equal(rows[1].last, at(32));
});

test('"Hape" lets the second tap on "Blloko" pass, and other hours answer at once', () => {
  const change = { start: 100, end: 200, at: 5000 };
  const row = { start: 100, end: 200, shown: 5040 };
  assert.equal(isSettling(change, row, 5600), true, 'two taps 600 ms apart');
  assert.equal(isSettling(change, row, 6100), false, 'a second later it is meant');
  assert.equal(isSettling(change, { ...row, start: 200, end: 300 }, 5600), false, 'the hour after it');
  assert.equal(isSettling(change, { ...row, shown: 4000 }, 4900), false, 'it was there before');
  assert.equal(isSettling(undefined, row, 5600), false);
});
