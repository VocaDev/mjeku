// The demo layer follows the database's rules, so a screen behaves the same with either one.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const demo = await import('../src/data/demo.ts');
const { DataError, rxStatus } = await import('../src/data/data-contract.ts');
const { openStatus } = await import('../src/components/hours.ts');
const { cancelledText, isAhead, visitorLine } = await import('../src/components/doctors/day.ts');
const { similarity, suggestNames } = await import('../src/data/suggest.ts');

const MIN = 60_000;
const throws = (code, run) => assert.throws(run, (error) => error instanceof DataError && error.code === code);
const at = (hour) => new Date(2027, 0, 11, hour);

/** An hour range that is closed now, whatever the time the test runs. */
function closedNow() {
  const hour = new Date().getHours();
  const two = (n) => String(n % 24).padStart(2, '0');
  return `${two(hour + 2)}:00–${two(hour + 3)}:00`;
}

const [first] = demo.getState().pharmacies;
/** Waits for the admin in the demo, with a licence: only such a profile can be suspended. */
const waiting = demo.getState().pharmacies.find((p) => p.verification === 'pending' && p.license);
const setHours = (id, hours) => demo.updatePharmacyContact(id, { phone: '+383 28 000 000', hours });
const ask = (patientId, medId, pharmacyId = first.id) =>
  demo.reserve({ medId, pharmacyId, patientId, patientName: 'Provë Prova', forWhom: 'self' });
const statusOf = (id) => demo.getState().reservations.find((r) => r.id === id).status;

test('a pharmacy on duty is open at any hour', () => {
  assert.equal(openStatus('08:00–20:00', at(23)).open, false);
  assert.deepEqual(openStatus('08:00–20:00', at(23), true), { open: true, known: true, label: 'kujdestare, e hapur tani' });
  assert.equal(openStatus('08:00–20:00', at(10), true).label, 'hapur deri 20:00');
});

test('reserving follows the opening hours, the duty and the verification', () => {
  setHours(first.id, closedNow());
  demo.setOnDuty(first.id, false);
  throws('pharmacy-closed', () => ask('t-hours', 'm1'));
  demo.setOnDuty(first.id, true);
  assert.equal(ask('t-hours', 'm1').status, 'pending');

  setHours(waiting.id, '24 orë');
  throws('not-allowed', () => ask('t-hours', 'm1', waiting.id));
  assert.equal(demo.decideVerification('pharmacy', waiting.id, 'verified'), true);
  const { id } = ask('t-hours', 'm1', waiting.id);
  assert.equal(demo.suspendProvider('pharmacy', waiting.id, 'Provë'), true);
  assert.equal(statusOf(id), 'cancelled');
  throws('not-allowed', () => ask('t-hours', 'm1', waiting.id));
  assert.equal(demo.restoreProvider('pharmacy', waiting.id), true);
  assert.equal(ask('t-hours', 'm1', waiting.id).status, 'pending');
});

test('asking twice gives the open reservation, and five open ones are the limit', () => {
  const reservation = ask('t-limit', 'm1');
  assert.equal(ask('t-limit', 'm1').id, reservation.id);
  for (const medId of ['m2', 'm3', 'm4', 'm5']) ask('t-limit', medId);
  throws('limit-reached', () => ask('t-limit', 'm6'));
  assert.equal(ask('t-limit', 'm1').id, reservation.id);
});

test('refusing or cancelling too late records what happened', () => {
  const refused = ask('t-late', 'm1');
  assert.equal(demo.rejectReservation(refused.id, refused.createdAt + 61 * MIN), true);
  assert.equal(statusOf(refused.id), 'unanswered');
  const cancelled = ask('t-late', 'm2');
  assert.equal(demo.cancelReservation(cancelled.id, 'patient', cancelled.createdAt + 61 * MIN), true);
  assert.equal(statusOf(cancelled.id), 'unanswered');
  const inTime = ask('t-late', 'm3');
  assert.equal(demo.cancelReservation(inTime.id), true);
  assert.equal(statusOf(inTime.id), 'cancelled');
});

test('a wrong code is counted, and the fifth says that the typed code is locked, but not the QR', () => {
  demo.setStock(first.id, 'm7', 5);
  const { id } = ask('t-code', 'm7');
  assert.equal(demo.confirmReservation(id), 'ok');
  const { code, pickupToken } = demo.getState().reservations.find((r) => r.id === id);
  const wrong = code === '1000' ? '1001' : '1000';
  for (let i = 0; i < 4; i++) assert.equal(demo.handOver(id, Date.now(), wrong), 'not-allowed');
  assert.equal(demo.handOver(id, Date.now(), wrong), 'code-blocked');
  assert.equal(demo.handOver(id, Date.now(), code), 'code-blocked');
  assert.equal(demo.handOver(id, Date.now(), pickupToken), 'ok');
  assert.equal(statusOf(id), 'picked');

  // The pharmacy's own limit is ten, whatever they were typed for: the tenth says so.
  const locked = (error) => error.code === 'too-many-attempts';
  for (let i = 0; i < 4; i++) assert.equal(demo.findReservationByCode(first.id, '0000'), undefined);
  for (let i = 0; i < 2; i++) assert.throws(() => demo.findReservationByCode(first.id, '0000'), locked);
});

test('the names suggested on the home screen find a medicine without its id', () => {
  for (const name of ['Paracetamol', 'Ibuprofen', 'Aspirin']) {
    assert.ok(demo.searchMedicines(demo.getState(), name)[0]?.name.startsWith(name), name);
  }
});

test('a name and a strength find the medicine in any order, with or without a space', () => {
  const names = (query) => demo.searchMedicines(demo.getState(), query).map((m) => `${m.name} ${m.strength}`);
  for (const typed of ['aspirin 100', 'Aspirin 100mg', '100 mg aspirin', '100mg  ASPIRIN', 'aspirin 100 m', 'acetilsalicilik 100']) {
    assert.ok(names(typed).includes('Aspirin 100 mg'), typed);
  }
  assert.equal(names('aspirin 100')[0], 'Aspirin 100 mg');
  for (const typed of ['ventolin 100', '100 mcg ventolin', 'ventolin 100µg', 'astma 100']) assert.ok(names(typed).includes('Ventolin 100 mcg'), typed);
  // Another strength, another unit or only a sign is not the medicine.
  for (const typed of ['aspirin 200', 'aspirin 100 ml', 'aspirin 1 g', 'ventolin 100 mg', '/', '%%']) {
    assert.deepEqual(names(typed).filter((name) => /^(Aspirin|Ventolin) 100/.test(name)), [], typed);
  }

  const add = (strength) => demo.addMedicine({ name: 'Provë-doza', strength, form: 'tableta', rx: false, aliases: [] });
  ['50 mg', '2,5 mg', '5 mg', '250 mg/5 ml'].forEach(add);
  assert.equal(names('prove-doza 5')[0], 'Provë-doza 5 mg');
  assert.deepEqual(names('2.5 doza'), ['Provë-doza 2,5 mg']);
  assert.deepEqual(names('prove 250mg/5ml'), ['Provë-doza 250 mg/5 ml']);
  assert.equal(demo.searchStock(demo.getState(), first.id, '5mg prove')[0].strength, '5 mg');
});

test('a word with a typo suggests the names it looks like, and each of them finds something', () => {
  const { medicines } = demo.getState();
  for (const [typed, name] of [['paracetmol', 'Paracetamol'], ['parecetamol', 'Paracetamol'], ['ibuprofn', 'Ibuprofen'], ['asprin', 'Aspirin'], ['PARACETMOL 500 mg', 'Paracetamol']]) {
    const names = suggestNames(medicines, typed);
    assert.equal(names[0], name, typed);
    assert.ok(names.length <= 3);
    for (const found of names) assert.ok(demo.searchMedicines(demo.getState(), found).length, found);
  }
  for (const typed of ['', 'par', 'zzzz', 'xyzqq']) assert.deepEqual(suggestNames(medicines, typed), [], typed);
  // The numbers PostgreSQL gives for the same words.
  assert.equal(similarity('word', 'two words').toFixed(6), '0.363636');
  assert.equal(similarity('abc', 'xyz'), 0);
});

test('the notices of a booked and a cancelled visit say for whom, when it is not for the patient of the account', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const tomorrow = new Date().setHours(48, 0, 0, 0);
  const slots = Array.from({ length: 5 }, (_, i) => demo.freeSlots(demo.getState(), doctor.id, tomorrow + i * 24 * 60 * MIN)).flat();
  const told = (start, forName) => {
    const latest = () => demo.getState().notifications.find((n) => n.recipientId === 't-for');
    const { appointment } = demo.bookAppointment({ doctorId: doctor.id, patientId: 't-for', patientName: 'Provë Prova', start, reason: '', forName });
    const booked = latest();
    assert.ok(demo.cancelAppointmentByDoctor(appointment.id, 'Jam në trajnim'));
    assert.deepEqual([booked.title, latest().title], ['Termini u caktua', 'Mjeku e anuloi terminin']);
    return [booked.body, latest().body];
  };
  for (const body of told(slots.at(-1), 'Ana Prova')) assert.ok(body.startsWith(`${doctor.name}, për Ana P., `), body);
  for (const body of told(slots.at(-2))) assert.doesNotMatch(body, /për /);
});

test('a cancelled appointment says who cancelled it, and stays ahead until its day is over', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const tomorrow = new Date().setHours(72, 0, 0, 0);
  const slots = Array.from({ length: 5 }, (_, i) => demo.freeSlots(demo.getState(), doctor.id, tomorrow + i * 24 * 60 * MIN)).flat();
  const book = (start) => demo.bookAppointment({ doctorId: doctor.id, patientId: 't-who', patientName: 'Provë Prova', start, reason: '' }).appointment.id;
  const [mine, theirs] = [book(slots[0]), book(slots[1])];
  assert.ok(demo.setAppointmentStatus(mine, 'cancelled'));
  assert.ok(demo.cancelAppointmentByDoctor(theirs, 'Jam në trajnim'));
  const row = (id) => demo.getState().appointments.find((a) => a.id === id);
  assert.equal(cancelledText(row(mine)), 'E anulove ti');
  assert.equal(cancelledText(row(theirs)), 'E anuloi mjeku: Jam në trajnim');
  assert.equal(cancelledText({}), undefined);
  assert.equal(isAhead(row(theirs), Date.now()), true);
  assert.equal(isAhead(row(theirs), new Date(row(theirs).start).setHours(23, 59)), true);
  assert.equal(isAhead(row(theirs), new Date(row(theirs).start).setHours(24, 1)), false);
  assert.equal(isAhead({ start: 10, status: 'booked' }, 10), false);
});

test('the waiting list hears about an hour the patient gives up, not one the doctor cancels', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const DAY = 24 * 60 * MIN;
  const today = new Date().setHours(0, 0, 0, 0);
  const slots = Array.from({ length: 14 }, (_, i) => demo.freeSlots(demo.getState(), doctor.id, new Date(today + (i + 1) * DAY + DAY / 2).setHours(0, 0, 0, 0))).flat();
  const book = (start) => {
    const booked = demo.bookAppointment({ doctorId: doctor.id, patientId: 't-visit', patientName: 'Provë Prova', start, reason: '' });
    assert.ok(booked.ok);
    return booked.appointment.id;
  };
  const told = () => demo.getState().notifications.filter((n) => n.recipientId === 't-waits' && n.title === 'U lirua një orë').length;
  const [byDoctor, byPatient] = [book(slots[0]), book(slots[1])];
  assert.equal(demo.joinWaitlist(doctor.id, 't-waits'), true);
  assert.equal(demo.cancelAppointmentByDoctor(byDoctor, 'Jam në trajnim'), true);
  assert.equal(told(), 0);
  assert.equal(demo.setAppointmentStatus(byPatient, 'cancelled'), true);
  assert.equal(told(), 1);
});

test('a patient books at most ten times in an hour, also when they cancel, and has five ahead', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const tomorrow = new Date().setHours(48, 0, 0, 0);
  const slots = Array.from({ length: 5 }, (_, i) => demo.freeSlots(demo.getState(), doctor.id, tomorrow + i * 24 * 60 * MIN)).flat();
  const book = (patientId, start, now) =>
    demo.bookAppointment({ doctorId: doctor.id, patientId, patientName: 'Provë Prova', start, reason: '' }, now);
  const limited = (error) => error instanceof DataError && error.code === 'limit-reached';
  const now = Date.now();
  for (let i = 0; i < 10; i += 1) {
    const booked = book('t-loop', slots[0], now);
    assert.ok(booked.ok);
    assert.ok(demo.setAppointmentStatus(booked.appointment.id, 'cancelled'));
  }
  assert.throws(() => book('t-loop', slots[0], now), limited);
  assert.ok(book('t-loop', slots[0], now + 61 * MIN).ok);
  for (let i = 1; i <= 5; i += 1) assert.ok(book('t-five', slots[i], now).ok);
  assert.throws(() => book('t-five', slots[6], now), limited);
});

test('a visit for somebody else has their name, and the histories of one account do not mix', () => {
  const [doctor, other] = demo.getState().doctors.filter((d) => d.verification === 'verified');
  const DAY = 24 * 60 * MIN;
  const today = new Date().setHours(12, 0, 0, 0);
  const slots = Array.from({ length: 14 }, (_, i) => demo.freeSlots(demo.getState(), doctor.id, new Date(today + (i + 1) * DAY).setHours(0, 0, 0, 0))).flat();
  const account = { doctorId: doctor.id, patientId: 't-parent', patientName: 'Prind P.' };
  const own = demo.bookAppointment({ ...account, start: slots[0], reason: '' }).appointment;
  const ana = demo.bookAppointment({ ...account, forName: ' Ana Prova ', start: slots[1], reason: 'Kollë' }).appointment;
  assert.deepEqual([own.patientName, own.bookedBy, 'forName' in own], ['Prind P.', undefined, false]);
  assert.deepEqual([ana.patientName, ana.bookedBy, ana.reason, 'forName' in ana], ['Ana Prova', 'Prind P.', 'Kollë', false]);
  assert.deepEqual([visitorLine(own), visitorLine(ana)], [undefined, 'Për Ana Prova']);
  // Moving it keeps who comes and who booked.
  const moved = demo.rescheduleAppointment(ana.id, slots.at(-1)).appointment;
  assert.deepEqual([moved.patientName, moved.bookedBy, moved.reason], ['Ana Prova', 'Prind P.', 'Kollë']);
  assert.ok(demo.getState().notifications.some((n) => n.recipientId === doctor.id && n.title === 'Termini u zhvendos' && n.body.startsWith('Ana P.: ')));
  assert.ok(demo.getState().notifications.some((n) => n.recipientId === doctor.id && n.title === 'Termin i ri' && n.body.startsWith('Ana P., ')));
  for (const forName of ['', '  ', 'a'.repeat(121)]) {
    assert.throws(() => demo.bookAppointment({ ...account, forName, start: slots[2], reason: '' }), /invalid name/);
  }

  const past = (id, days, more = {}) => demo.getState().appointments.push({
    id, ...account, start: slots[0] - days * DAY, reason: '', status: 'done', ...more,
  });
  const forAna = { patientName: 'ANA  prova', bookedBy: 'Prind P.' };
  past('h-own', 10);
  past('h-ana-1', 40, forAna);
  past('h-ana-2', 30, forAna);
  past('h-ben', 20, { patientName: 'Ben Prova', bookedBy: 'Prind P.' });
  past('h-old', 400, forAna);
  past('h-missed', 50, { ...forAna, status: 'noshow' });
  past('h-other-doctor', 31, { ...forAna, doctorId: other.id });
  past('h-other-account', 32, { ...forAna, patientId: 't-somebody' });
  const earlier = (visit, doctorId = doctor.id) => demo.earlierVisits(visit.id, doctorId).map((a) => a.id);
  assert.deepEqual(earlier(ana), ['h-ana-2', 'h-ana-1']);
  assert.deepEqual(earlier(own), ['h-own']);
  assert.deepEqual([earlier(ana, other.id), demo.earlierVisits(ana.id), demo.earlierVisits('nothing', doctor.id)], [[], [], []]);
});

test('a request reaches only the pharmacies it was sent to', () => {
  const med = demo.getState().medicines.at(-1).id;
  const { id } = demo.broadcastRequest({ medId: med, patientId: 't-request', patientName: 'Provë Prova' });
  const later = demo.getState().pharmacies.find((p) => p.verification === 'pending' && p.license).id;
  assert.equal(demo.decideVerification('pharmacy', later, 'verified'), true);
  assert.equal(demo.inStockList(demo.getState(), first.id, med), true);
  assert.equal(demo.inStockList(demo.getState(), later, med), false);
  assert.equal(demo.answerRequest(id, later, 'has'), false);
  assert.equal(demo.answerRequest(id, first.id, 'has'), true);
});

test('every confirmed reservation of the demo has a QR ticket', () => {
  const confirmed = demo.getState().reservations.filter((r) => r.status === 'confirmed');
  assert.ok(confirmed.some((r) => r.id === 'r-s2'));
  for (const r of confirmed) assert.match(r.pickupToken, /^[0-9a-f]{32}$/, r.id);
});

test('the admin can confirm an unknown prescription, and saving alone does not', () => {
  const { id, rxKnown, ...medicine } = demo.getState().medicines.find((m) => m.rxKnown === false);
  const input = { name: medicine.name, strength: medicine.strength, form: medicine.form, rx: true, aliases: [] };
  const status = () => rxStatus(demo.getState().medicines.find((m) => m.id === id));
  assert.equal(rxKnown, false);
  assert.equal(demo.updateMedicine(id, input).ok, true);
  assert.equal(status(), 'unknown');
  assert.equal(demo.updateMedicine(id, { ...input, rxKnown: true }).ok, true);
  assert.equal(status(), 'yes');
});

test('"E kemi" confirms the reservation at once and closes the request', () => {
  const med = demo.getState().medicines.at(-2).id;
  const request = demo.broadcastRequest({ medId: med, patientId: 't-yes', patientName: 'Provë Prova' });
  assert.equal(demo.answerRequest(request.id, first.id, 'has'), true);
  const reservation = ask('t-yes', med);
  assert.equal(reservation.status, 'confirmed');
  assert.ok(reservation.pickupToken && reservation.expiresAt > Date.now());
  assert.equal(demo.getState().requests.find((r) => r.id === request.id).status, 'closed');
});

test('"Nuk e kemi" takes back only the box that "E kemi" put in stock', () => {
  const stock = (med) => demo.getState().stock[first.id]?.[med] ?? 0;
  const meds = [1, 2, 3, 4, 5, 6].map((n) => demo.addMedicine({ name: `Provë ${n}`, strength: '1 mg', form: 'tableta', rx: false, aliases: [] }).medicine.id);
  const seen = (med) => demo.pharmaciesWith(demo.getState(), med).filter((x) => x.pharmacy.id === first.id).length;
  const [plain, held, counted, same, shared, wanted] = meds.map((med, i) => {
    const { id } = demo.broadcastRequest({ medId: med, patientId: `t-ek${i}`, patientName: 'Provë Prova' });
    assert.equal(stock(med), 0);
    return { med, id, say: (answer) => assert.equal(demo.answerRequest(id, first.id, answer), true) };
  });

  // Said by mistake, twice: no patient sees the box any more, and the history has every change.
  for (let i = 0; i < 2; i += 1) {
    plain.say('has');
    assert.equal(seen(plain.med), 1);
    plain.say('no');
    assert.deepEqual([stock(plain.med), seen(plain.med)], [0, 0]);
  }
  const history = demo.getState().stockHistory.filter((m) => m.medId === plain.med);
  assert.deepEqual(history.map((m) => m.after), [0, 1, 0, 1]);
  assert.equal(history[0].by, 'Përgjigje "Nuk e kemi" te një kërkesë');

  // Held for a patient: it stays theirs when the next one hears "Nuk e kemi".
  const next = demo.broadcastRequest({ medId: held.med, patientId: 't-ek-next', patientName: 'Provë Prova' });
  held.say('has');
  assert.equal(ask('t-ek1', held.med).status, 'confirmed');
  assert.equal(demo.answerRequest(next.id, first.id, 'has'), true);
  assert.equal(demo.answerRequest(next.id, first.id, 'no'), true);
  assert.deepEqual([stock(held.med), seen(held.med)], [1, 0]);

  // Promised to one patient: a no to another leaves it, whether or not they had heard yes. The last no takes it back.
  const { id: other } = demo.broadcastRequest({ medId: shared.med, patientId: 't-ek-other', patientName: 'Provë Prova' });
  const sayOther = (answer) => assert.equal(demo.answerRequest(other, first.id, answer), true);
  shared.say('has');
  sayOther('no');
  assert.equal(stock(shared.med), 1);
  sayOther('has');
  shared.say('no');
  assert.equal(stock(shared.med), 1);
  sayOther('no');
  assert.equal(stock(shared.med), 0);

  // Reserved by somebody who had not asked: that waits for the pharmacy, and is refused and told why when the box goes.
  wanted.say('has');
  const waits = ask('t-ek-waits', wanted.med);
  assert.equal(waits.status, 'pending');
  wanted.say('no');
  assert.deepEqual([stock(wanted.med), statusOf(waits.id)], [0, 'rejected']);
  const [told, ...more] = demo.getState().notifications.filter((n) => n.recipientId === 't-ek-waits');
  assert.match(told.body, /nuk e ka më Provë 6 1 mg/);
  assert.equal(more.length, 0);

  // Counted by hand since, also when the count is the same: newer than the answer.
  counted.say('has');
  demo.setStock(first.id, counted.med, 6);
  counted.say('no');
  assert.equal(stock(counted.med), 6);
  same.say('has');
  demo.setStock(first.id, same.med, 1);
  same.say('no');
  assert.equal(stock(same.med), 1);
});

test('a patient moves visits at most 10 times in an hour', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const DAY = 24 * 60 * MIN;
  const from = new Date().setHours(12, 0, 0, 0) + 15 * DAY;
  const slots = Array.from({ length: 10 }, (_, i) => demo.freeSlots(demo.getState(), doctor.id, new Date(from + i * DAY).setHours(0, 0, 0, 0))).flat();
  const book = (patientId, start) => demo.bookAppointment({ doctorId: doctor.id, patientId, patientName: 'Pacient', start, reason: '' }).appointment;
  const visit = book('t-moves', slots[0]);
  const other = book('t-moves-2', slots[1]);
  const now = Date.now();
  // A try that moves nothing is not counted.
  for (let i = 0; i < 12; i++) assert.deepEqual(demo.rescheduleAppointment(visit.id, slots[1], now), { ok: false, reason: 'slot-taken' });
  for (let i = 0; i < 10; i++) assert.ok(demo.rescheduleAppointment(visit.id, slots[2 + i], now).ok, `move ${i + 1}`);
  assert.throws(() => demo.rescheduleAppointment(visit.id, slots[13], now), { code: 'limit-reached' });
  assert.equal(demo.getState().appointments.find((a) => a.id === visit.id).start, slots[11]);
  assert.ok(demo.rescheduleAppointment(other.id, slots[14], now).ok);
  assert.ok(demo.rescheduleAppointment(visit.id, slots[13], now + 61 * MIN).ok);
});

test('a suspended doctor does not read the visits until the profile is restored', async () => {
  const { demoApi } = await import('../src/data/demo-api.ts');
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified' && demo.getState().appointments.some((a) => a.doctorId === d.id && a.status === 'done'));
  const done = demo.getState().appointments.find((a) => a.doctorId === doctor.id && a.status === 'done');
  const person = { doctorId: doctor.id, patientId: 't-suspended', patientName: 'Pacient', reason: 'Kollë', status: 'done', minutes: 30 };
  demo.getState().appointments.push({ id: 's-1', ...person, start: done.start - 2 * 24 * 60 * MIN }, { id: 's-2', ...person, start: done.start });
  const reads = async () => [
    (await demoApi.listDoctorAppointments(doctor.id, 0, Number.MAX_SAFE_INTEGER)).some((a) => a.id === 's-2'),
    demo.earlierVisits('s-2', doctor.id).length,
  ];
  assert.deepEqual(await reads(), [true, 1]);
  assert.ok(demo.suspendProvider('doctor', doctor.id, 'Licenca skadoi'));
  assert.deepEqual(await reads(), [false, 0]);
  assert.ok(demo.restoreProvider('doctor', doctor.id, Date.now() - 1000));
  assert.deepEqual(await reads(), [true, 1]);
});

test('every approved sample profile can be suspended and restored by the admin', () => {
  const { pharmacies, doctors } = demo.getState();
  for (const [kind, list] of [['pharmacy', pharmacies], ['doctor', doctors]]) {
    const active = list.filter((p) => p.verification === 'verified' && /^(ph|d)[1-5]$/.test(p.id));
    assert.equal(active.length, 5);
    for (const { id, license } of active) {
      assert.ok(license.number && license.decidedAt < Date.now(), id);
    }
    const [{ id }] = active.slice(-1);
    const status = () => demo.getState()[kind === 'pharmacy' ? 'pharmacies' : 'doctors'].find((p) => p.id === id).verification;
    assert.equal(demo.suspendProvider(kind, id, 'Provë'), true);
    assert.equal(status(), 'suspended');
    assert.equal(demo.restoreProvider(kind, id), true);
    assert.equal(status(), 'verified');
  }
});

test('a suspended licence is shown to the admin when somebody signs up with it again', () => {
  const signUp = (name, number) => demo.addPharmacyAccount({
    email: `${name}@example.invalid`, password: 'prove-prove', ownerName: 'Provë', name, address: 'Rruga 1', phone: '1',
    license: { number, fileName: 'a.pdf', responsible: 'Provë' },
  });
  const old = signUp('Pezull', 'PR-0000 77');
  demo.decideVerification('pharmacy', old.pharmacy.id, 'verified');
  assert.equal(demo.suspendProvider('pharmacy', old.pharmacy.id, 'Licenca u tërhoq'), true);
  assert.equal(demo.suspendedBefore('pharmacy', 'PR-0000 77', old.pharmacy.id), undefined);
  const again = signUp('Përsëri', 'pr000077').pharmacy;
  const seen = () => demo.suspendedBefore('pharmacy', again.license.number, again.id);
  assert.equal(seen().reason, 'Licenca u tërhoq');
  assert.equal(demo.deleteAccount(old.account), 'ok');
  assert.deepEqual([seen().name, seen().reason], ['Pezull', 'Licenca u tërhoq']);
  assert.equal(demo.suspendedBefore('doctor', 'PR-0000 77', 'x'), undefined);
  assert.equal(demo.suspendedBefore('pharmacy', 'PR-0000-78', 'x'), undefined);
});

test('the waiting list hears when the doctor opens hours, once', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const hours = doctor.workingHours;
  const told = () => demo.getState().notifications.filter((n) => n.recipientId === 't-wait' && n.title === 'Ka orë të lira').length;
  const closed = { slotMinutes: 30, days: Array(7).fill(null) };
  const open = { slotMinutes: 30, days: Array(7).fill({ from: 540, to: 960 }) };
  demo.setWorkingHours(doctor.id, closed);
  assert.equal(demo.joinWaitlist(doctor.id, 't-wait'), true);
  demo.setWorkingHours(doctor.id, open);
  assert.equal(told(), 1);
  demo.setWorkingHours(doctor.id, hours);
  assert.equal(told(), 1);
  const off = demo.addTimeOff(doctor.id, Date.now() + 9 * 24 * 60 * MIN, Date.now() + 10 * 24 * 60 * MIN);
  demo.removeTimeOff(off.id);
  assert.equal(told(), 1);
});

test('opened hours are told at most every 6 hours', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const hours = doctor.workingHours;
  const told = () => demo.getState().notifications.filter((n) => n.recipientId === 't-often' && n.title === 'Ka orë të lira').length;
  const closed = { slotMinutes: 30, days: Array(7).fill(null) };
  const now = Date.now();
  const reopen = (minutes) => {
    demo.setWorkingHours(doctor.id, closed, now + minutes * MIN);
    demo.setWorkingHours(doctor.id, { slotMinutes: 30, days: Array(7).fill({ from: 540, to: 960 }) }, now + minutes * MIN);
  };
  demo.setWorkingHours(doctor.id, closed);
  assert.equal(demo.joinWaitlist(doctor.id, 't-often'), true);
  reopen(0);
  reopen(5);
  assert.equal(told(), 1);
  // Joining again does not start the 6 hours over.
  assert.equal(demo.joinWaitlist(doctor.id, 't-often'), true);
  reopen(359);
  assert.equal(told(), 1);
  reopen(360);
  assert.equal(told(), 2);
  demo.leaveWaitlist(doctor.id, 't-often');
  demo.setWorkingHours(doctor.id, hours);
});

test('an hour the doctor cancelled does not count as open for the waiting list', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const hours = doctor.workingHours;
  const told = () => demo.getState().notifications.filter((n) => n.recipientId === 't-away' && n.title === 'Ka orë të lira').length;
  const day = new Date();
  day.setDate(day.getDate() + 3);
  day.setHours(0, 0, 0, 0);
  // One hour a week, booked, then cancelled by the doctor.
  const only = (to) => ({ slotMinutes: 30, days: Array.from({ length: 7 }, (_, i) => (i === day.getDay() ? { from: 1200, to } : null)) });
  demo.setWorkingHours(doctor.id, only(1230));
  const [start] = demo.freeSlots(demo.getState(), doctor.id, day.getTime());
  const booked = demo.bookAppointment({ doctorId: doctor.id, patientId: 't-gone', patientName: 'Provë Prova', start, reason: '' });
  assert.ok(booked.ok);
  assert.equal(demo.joinWaitlist(doctor.id, 't-away'), true);
  assert.equal(demo.cancelAppointmentByDoctor(booked.appointment.id, 'Jam në trajnim'), true);
  demo.setWorkingHours(doctor.id, only(1230));
  assert.equal(told(), 0);
  // The doctor counted as full, so one more hour is news, and it is the hour in the notice.
  demo.setWorkingHours(doctor.id, only(1260));
  assert.equal(told(), 1);
  assert.match(demo.getState().notifications.find((n) => n.recipientId === 't-away').body, /20:30/);
  demo.leaveWaitlist(doctor.id, 't-away');
  demo.setWorkingHours(doctor.id, hours);
});

test('whoever gives an hour up while on the list counts as told', () => {
  const doctor = demo.getState().doctors.find((d) => d.verification === 'verified');
  const today = new Date().setHours(12, 0, 0, 0);
  const [start] = Array.from({ length: 14 }, (_, i) => demo.freeSlots(demo.getState(), doctor.id, new Date(today + (i + 1) * 24 * 60 * MIN).setHours(0, 0, 0, 0))).flat();
  const booked = demo.bookAppointment({ doctorId: doctor.id, patientId: 't-gives', patientName: 'Provë Prova', start, reason: '' });
  assert.ok(booked.ok);
  assert.equal(demo.joinWaitlist(doctor.id, 't-gives'), true);
  assert.equal(demo.setAppointmentStatus(booked.appointment.id, 'cancelled'), true);
  assert.equal(demo.getState().notifications.some((n) => n.recipientId === 't-gives' && n.title === 'U lirua një orë'), false);
  assert.ok(demo.waiting(doctor.id).find((w) => w.patientId === 't-gives').notifiedAt);
  demo.leaveWaitlist(doctor.id, 't-gives');
});

test('a refused licence is corrected and sent again, a suspended one is not', () => {
  const { account, pharmacy } = demo.addPharmacyAccount({
    email: 'riderguar@example.invalid', password: 'prove-prove', ownerName: 'Provë', name: 'Ridërguar', address: 'Rruga 1', phone: '1',
    license: { number: 'RD-1', fileName: 'e-vjeter.pdf', responsible: 'Provë' },
  });
  const file = { uri: 'file:///e-re.pdf', name: 'e-re.pdf', mimeType: 'application/pdf', data: new ArrayBuffer(8) };
  const now = () => demo.getState().pharmacies.find((p) => p.id === pharmacy.id);
  const told = () => demo.getState().notifications.filter((n) => n.body.startsWith('Ridërguar e dërgoi përsëri')).length;
  assert.equal(demo.resubmitLicense(account, 'RD-2', file), 'not-allowed');
  demo.decideVerification('pharmacy', pharmacy.id, 'rejected', 'Numri nuk është në regjistër');
  assert.equal(demo.refusedBefore(now()), undefined);
  assert.equal(demo.resubmitLicense(account, '  ', file), 'invalid-number');
  assert.equal(demo.resubmitLicense(account, '9'.repeat(101), file), 'invalid-number');
  assert.equal(demo.resubmitLicense(account, 'RD-2', { ...file, mimeType: 'text/plain' }), 'invalid-file');
  assert.equal(demo.resubmitLicense(undefined, 'RD-2', file), 'not-allowed');
  // One single way: the file alone is only for a licence that still waits.
  assert.equal(demo.uploadLicense(account, file), 'not-allowed');
  assert.deepEqual([now().verification, now().license.number, told()], ['rejected', 'RD-1', 0]);

  assert.equal(demo.resubmitLicense(account, ' RD-2 ', file), 'ok');
  assert.equal(demo.resubmitLicense(account, 'RD-3', file), 'not-allowed');
  const { number, fileName, note, decidedAt } = now().license;
  assert.deepEqual([now().verification, number, fileName, note, decidedAt, told()], ['pending', 'RD-2', 'e-re.pdf', undefined, undefined, 1]);
  assert.equal(demo.refusedBefore(now()).reason, 'Numri nuk është në regjistër');
  // What the admin opens is the new file.
  assert.deepEqual(demo.licenseFile(account, 'pharmacy', pharmacy.id), { url: 'file:///e-re.pdf', mimeType: 'application/pdf' });

  assert.equal(demo.decideVerification('pharmacy', pharmacy.id, 'verified'), true);
  assert.equal(demo.refusedBefore(now()), undefined);
  assert.equal(demo.resubmitLicense(account, 'RD-2', file), 'not-allowed');
  demo.suspendProvider('pharmacy', pharmacy.id, 'Provë');
  assert.equal(demo.resubmitLicense(account, 'RD-2', file), 'not-allowed');
  assert.equal(demo.uploadLicense(account, file), 'not-allowed');
  assert.equal(now().verification, 'suspended');
});

test('only the admin adds a barcode to the shared catalogue', () => {
  const medicine = demo.getState().medicines[0];
  const pharmacist = { id: 'u-ph', role: 'pharmacy', linkedId: 'ph1', name: 'F', email: 'f@example.test' };
  assert.equal(demo.addMedicineBarcode(pharmacist, medicine.id, '40000001'), 'not-allowed');
  assert.equal(demo.addMedicineBarcode(undefined, medicine.id, '40000001'), 'not-allowed');
  assert.equal(demo.findMedicineByBarcode('40000001'), null);
  assert.equal(demo.addMedicineBarcode({ ...pharmacist, id: 'u-a', role: 'admin', linkedId: undefined }, medicine.id, '40000001'), 'ok');
  assert.equal(demo.findMedicineByBarcode('40000001').id, medicine.id);
});

test('the demo barcodes in docs/DEMO.md are real EAN-13 numbers and find their medicines', () => {
  const doc = fs.readFileSync(new URL('../docs/DEMO.md', import.meta.url), 'utf8');
  const rows = [...doc.matchAll(/^\| `(\d{13})` \| (.+) \|$/gm)];
  assert.equal(rows.length, 3);
  for (const [, code, name] of rows) {
    const sum = [...code].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
    assert.equal(sum % 10, 0, code);
    const medicine = demo.findMedicineByBarcode(code);
    assert.equal(`${medicine.name} ${medicine.strength}`, name);
  }
});
