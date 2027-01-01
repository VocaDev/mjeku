// Medicine reminders (src/lib/reminders.ts) and the words for a closed pharmacy (src/components/hours.ts).
import assert from 'node:assert/strict';
import test from 'node:test';

const { opensLabel } = await import('../src/components/hours.ts');
const {
  createReminders, daysLabel, draftProblem, EVERY_DAY, MAX_ALERTS, nextTime, planAlerts, reminderLabel, REMINDERS_KEY,
} = await import('../src/lib/reminders.ts');

const draft = { medId: 'm1', medicine: 'Paracetamol 500 mg', form: 'tabletë', note: ' pas mëngjesit ', times: ['20:00', '08:00', '08:00'], days: EVERY_DAY };
const memory = () => {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
};

test('a reminder is kept per account, tidied, and is there after a restart', () => {
  const store = memory();
  const reminders = createReminders(() => store);
  let changes = 0;
  reminders.subscribe(() => changes++);
  const saved = reminders.save('p1', draft);
  assert.deepEqual(saved.times, ['08:00', '20:00']);
  assert.equal(saved.note, 'pas mëngjesit');
  assert.equal(changes, 1);
  assert.deepEqual(reminders.list('p2'), []);
  assert.deepEqual(reminders.list(undefined), []);
  assert.equal(reminders.list('p1'), reminders.list('p1'));
  assert.deepEqual(createReminders(() => store).list('p1'), [saved]);
});

test('every day is one alert per time, chosen days one per time and day, Sunday is 1', () => {
  const reminders = createReminders(memory);
  const daily = reminders.save('p1', draft);
  assert.deepEqual(planAlerts('p1', [daily]).map(({ hour, minute, weekday }) => [hour, minute, weekday]), [[8, 0, undefined], [20, 0, undefined]]);
  const some = { ...daily, days: [0, 1], times: ['07:30'] };
  assert.deepEqual(planAlerts('p1', [some]).map(({ hour, minute, weekday }) => [hour, minute, weekday]), [[7, 30, 1], [7, 30, 2]]);
  assert.equal(planAlerts('p1', [daily])[0].body, 'pas mëngjesit');
});

test('a change replaces the old alerts; a paused or deleted one has none', () => {
  const store = memory();
  const reminders = createReminders(() => store);
  const first = reminders.save('p1', draft);
  const before = planAlerts('p1', reminders.list('p1')).map((alert) => alert.id);
  reminders.save('p1', { ...draft, note: 'me ujë' }, first.id);
  const after = planAlerts('p1', reminders.list('p1')).map((alert) => alert.id);
  assert.equal(reminders.list('p1').length, 1);
  assert.equal(after.some((id) => before.includes(id)), false);
  reminders.setPaused('p1', first.id, true);
  assert.deepEqual(planAlerts('p1', reminders.list('p1')), []);
  reminders.setPaused('p1', first.id, false);
  assert.deepEqual(planAlerts('p1', reminders.list('p1')).map((alert) => alert.id), after);
  reminders.remove('p1', first.id);
  assert.deepEqual(reminders.list('p1'), []);
});

test('a reminder that could not be kept is not shown as saved', () => {
  const reminders = createReminders(() => ({ getItem: () => null, setItem: () => { throw new Error('full'); } }));
  assert.throws(() => reminders.save('p1', draft));
  assert.deepEqual(reminders.list('p1'), []);
  const broken = createReminders(() => ({ getItem: (key) => (key === REMINDERS_KEY ? '{oops' : null), setItem() {} }));
  assert.deepEqual(broken.list('p1'), []);
});

test('the form says what is missing, and stops before the phone runs out of room', () => {
  assert.equal(draftProblem({ times: ['08:00'], days: EVERY_DAY }, []), undefined);
  assert.match(draftProblem({ times: [], days: EVERY_DAY }, []), /orë/);
  assert.match(draftProblem({ times: ['25:00'], days: EVERY_DAY }, []), /orën/);
  assert.match(draftProblem({ times: ['08:00'], days: [] }, []), /ditë/);
  const full = Array.from({ length: MAX_ALERTS }, (_, i) => ({ ...draft, id: `r${i}`, times: ['08:00'], paused: true, rev: 1 }));
  assert.match(draftProblem({ times: ['08:00'], days: EVERY_DAY }, full), /shumë kujtesa/);
  assert.equal(draftProblem({ times: ['08:00'], days: EVERY_DAY }, full.slice(1)), undefined);
});

test('the words read like a sentence', () => {
  assert.equal(reminderLabel({ times: ['08:00', '14:00', '20:00'], days: EVERY_DAY }), 'Çdo ditë në 08:00, 14:00 dhe 20:00');
  assert.equal(daysLabel([0, 1, 3]), 'Hën, Mër, Die');
  assert.equal(nextTime(['08:00']), '20:00');
  assert.equal(nextTime(['08:00', '20:00', '14:00']), '07:00');
});

test('a closed pharmacy says when it opens', () => {
  const at = (hour) => new Date(2026, 11, 2, hour, 0);
  assert.equal(opensLabel('08:00–20:00', at(6)), 'Hapet në 08:00');
  assert.equal(opensLabel('08:00–20:00', at(21)), 'Hapet nesër në 08:00');
  assert.equal(opensLabel('08:00–20:00', at(12)), undefined);
  assert.equal(opensLabel('20:00–06:00', at(12)), 'Hapet në 20:00');
  assert.equal(opensLabel('24 orë', at(3)), undefined);
  assert.equal(opensLabel('sipas marrëveshjes', at(3)), undefined);
});

test('a deleted account leaves no reminders, and the other accounts keep theirs', () => {
  const kept = new Map();
  const store = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
  const reminders = createReminders(() => store);
  reminders.save('p1', draft);
  reminders.save('p2', draft);
  let told = 0;
  reminders.subscribe(() => told++);
  reminders.forget('p1');
  assert.equal(told, 1);
  assert.deepEqual(planAlerts('p1', reminders.list('p1')), []);
  const reopened = createReminders(() => store);
  assert.deepEqual(reopened.list('p1'), []);
  assert.equal(reopened.list('p2').length, 1);
  assert.ok(!kept.get(REMINDERS_KEY).includes('"p1"'));
});

// ---------- putting them on the phone (src/lib/reminderSync.ts) ----------

const { ALL_RING, createReminderSync, silentReason } = await import('../src/lib/reminderSync.ts');

const phoneWith = (changes = {}) => {
  const waiting = new Map();
  return {
    shown: waiting,
    waiting: async () => [...waiting.keys()],
    cancel: async (id) => void waiting.delete(id),
    allowed: async () => true,
    channel: async () => 'reminders',
    schedule: async (alert, channelId) => void waiting.set(alert.id, channelId),
    ...changes,
  };
};
const planOf = (...drafts) => {
  const reminders = createReminders(memory);
  const list = drafts.map((one, i) => ({ ...reminders.save('p1', one), id: `r${i}` }));
  return { list, planned: planAlerts('p1', list) };
};

test('a phone that cannot make the channel still gets the reminder, without a channel', async () => {
  const phone = phoneWith({ channel: async () => { throw new Error('NullPointerException'); } });
  const sync = createReminderSync(phone);
  const { list, planned } = planOf(draft);
  await sync.sync(planned);
  assert.deepEqual([...phone.shown], planned.map(({ id }) => [id, undefined]));
  assert.equal(silentReason(sync.silent(), 'p1', list[0]), undefined);
});

test('a reminder the phone did not take is not shown as active, and trying again helps', async () => {
  let broken = true;
  const phone = phoneWith();
  const take = phone.schedule;
  phone.schedule = async (alert, channelId) => {
    if (broken && alert.title.includes('Ibuprofen')) throw new Error('no');
    return take(alert, channelId);
  };
  const sync = createReminderSync(phone);
  let changes = 0;
  sync.subscribe(() => changes++);
  const { list, planned } = planOf(draft, { ...draft, medicine: 'Ibuprofen 400 mg' });
  await sync.sync(planned);
  assert.deepEqual(list.map((r) => silentReason(sync.silent(), 'p1', r)), [undefined, 'failed']);
  assert.equal(silentReason(sync.silent(), 'p1', { ...list[1], paused: true }), undefined);
  broken = false;
  await sync.sync(planned);
  assert.equal(silentReason(sync.silent(), 'p1', list[1]), undefined);
  assert.equal(phone.shown.size, planned.length);
  assert.equal(changes, 2);
});

test('without the permission no reminder rings, also one that was on the phone before', async () => {
  let allowed = true;
  const phone = phoneWith({ allowed: async () => allowed });
  const sync = createReminderSync(phone);
  const { list, planned } = planOf(draft);
  await sync.sync(planned);
  assert.equal(sync.silent(), ALL_RING);
  allowed = false;
  await sync.sync(planned);
  assert.equal(silentReason(sync.silent(), 'p1', list[0]), 'blocked');
  await sync.sync([]);
  assert.equal(phone.shown.size, 0);
  assert.equal(sync.silent().blocked, false);
});

test('a phone that does not answer leaves every reminder marked, and the next call runs', async () => {
  let broken = true;
  const phone = phoneWith();
  const read = phone.waiting;
  phone.waiting = async () => {
    if (broken) throw new Error('no');
    return read();
  };
  const sync = createReminderSync(phone);
  const { list, planned } = planOf(draft);
  await sync.sync(planned);
  assert.equal(silentReason(sync.silent(), 'p1', list[0]), 'failed');
  broken = false;
  await sync.sync(planned);
  assert.equal(silentReason(sync.silent(), 'p1', list[0]), undefined);
});
