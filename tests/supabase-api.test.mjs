// The Supabase layer against a fake client: what each call sends, what it returns and which error code a failure gets.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { createSupabaseApi } = await import('../src/data/supabase-api.ts');
const { DataError } = await import('../src/data/data-contract.ts');
const { attempt, errorMessage, toFailure } = await import('../src/lib/errors.ts');
const online = await import('../src/lib/online.ts');

const ok = (data) => ({ data, error: null, status: 200 });
const fail = (error, status = 400) => ({ data: null, error: { message: '', ...error }, status });

/** A client that records every RPC and answers from `answers` (a value, or a function of the parameters). */
function setup(answers = {}, { signedIn = true } = {}) {
  const calls = [];
  const uploads = [];
  const session = signedIn ? { user: { id: 'u1' } } : null;
  const client = {
    async rpc(name, params) {
      calls.push([name, params]);
      const answer = answers[name];
      return typeof answer === 'function' ? answer(params) : answer ?? ok(null);
    },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async () => answers.signIn,
      signOut: async () => ({ error: null }),
    },
    storage: {
      from: (bucket) => ({
        async upload(path, _data, options) {
          uploads.push([bucket, path, options]);
          return answers.upload ?? { data: { path }, error: null };
        },
        async createSignedUrl(path) {
          return { data: { signedUrl: `https://storage.test/${path}` }, error: null };
        },
      }),
    },
  };
  return { api: createSupabaseApi(() => client), calls, uploads };
}

const rejectsWith = (promise, code) =>
  assert.rejects(promise, (error) => error instanceof DataError && error.code === code);

const RESERVE = { medId: 'm1', pharmacyId: 'ph1', forWhom: 'self' };

test('server errors become the app codes', async (t) => {
  const cases = [
    ['limit-reached', fail({ code: 'P0001', message: 'limit-reached' })],
    ['pharmacy-closed', fail({ code: 'P0001', message: 'pharmacy-closed' })],
    ['not-signed-in', fail({ message: 'JWT expired', code: 'PGRST303' }, 401)],
    ['not-allowed', fail({ code: '42501', message: 'permission denied' }, 403)],
    ['network', fail({ message: 'TypeError: Network request failed' }, 0)],
    ['unknown', fail({ code: 'XX000', message: 'boom' }, 500)],
  ];
  for (const [code, answer] of cases) {
    await t.test(code, async () => {
      const { api } = setup({ reserve: answer });
      await rejectsWith(api.reserve(RESERVE), code);
    });
  }
  await t.test('a request that throws', async () => {
    const { api } = setup({ reserve: () => { throw new TypeError('Failed to fetch'); } });
    await rejectsWith(api.reserve(RESERVE), 'network');
  });
  await t.test('an unconfirmed email at sign-in', async () => {
    const { api } = setup({ signIn: { data: { session: null }, error: { code: 'email_not_confirmed', message: 'x' } } });
    await rejectsWith(api.signIn({ email: 'a@b.test', password: 'secret1' }), 'confirm-email');
  });
});

test('reservations send the right parameters and pass refusals through', async () => {
  const row = { id: 'r1', status: 'pending' };
  const { api, calls } = setup({ reserve: ok(row), confirm_reservation: ok('no-stock'), cancel_reservation: ok('ok'), hand_over_reservation: ok('ok') });
  assert.deepEqual(await api.reserve(RESERVE), row);
  assert.deepEqual(calls.at(-1), ['reserve', { p_med_id: 'm1', p_pharmacy_id: 'ph1', p_for_whom: 'self' }]);
  assert.equal(await api.confirmReservation('r1'), 'no-stock');
  assert.equal(await api.cancelReservation('r1'), 'ok');
  const sent = calls.length;
  assert.equal(await api.handOverReservation('r1', '  '), 'not-allowed');
  assert.equal(calls.length, sent, 'no code, no request');
  await api.handOverReservation('r1', ' 1234 ');
  assert.deepEqual(calls.at(-1), ['hand_over_reservation', { p_id: 'r1', p_code: '1234' }]);
});

test('a guest is told to sign in without asking the server', async () => {
  const { api, calls } = setup({}, { signedIn: false });
  await rejectsWith(api.reserve(RESERVE), 'not-signed-in');
  await rejectsWith(api.setStock('ph1', 'm1', 2), 'not-signed-in');
  await rejectsWith(api.cancelAppointment('a1'), 'not-signed-in');
  assert.deepEqual(await api.listPatientReservations(), []);
  assert.deepEqual(calls, []);
});

test('the check for expired reservations makes no screen load again', async () => {
  const { api, calls } = setup();
  let changes = 0;
  const stop = api.onDataChange(() => { changes += 1; });
  assert.equal(await api.expireReservations(), 0);
  await new Promise((resolve) => setTimeout(resolve, 300));
  stop();
  assert.equal(changes, 0);
  assert.equal(calls.length, 0);
});

test('stock writes return the new quantity', async () => {
  const { api, calls } = setup({
    set_stock: ok(4),
    adjust_stock: (params) => ok(params.p_delta === 1 ? 5 : null),
    get_stock: ok([{ medId: 'm1', qty: 4, updatedAt: null }]),
  });
  assert.equal(await api.setStock('ph1', 'm1', 4.9), 4);
  assert.deepEqual(calls.at(-1), ['set_stock', { p_pharmacy_id: 'ph1', p_med_id: 'm1', p_qty: 4 }]);
  assert.equal(await api.adjustStock('ph1', 'm1', 1), 5);
  await rejectsWith(api.adjustStock('ph1', 'm1', -1), 'not-allowed');
  await rejectsWith(api.adjustStock('ph1', 'm1', 0.5), 'unknown');
  assert.deepEqual(await api.getStock('ph1'), [{ medId: 'm1', qty: 4 }]);
});

test('an approval names the licence file that was opened', async () => {
  const files = { ph1: 'u2/a.pdf', d1: 'u3/b.pdf' };
  const { api, calls } = setup({
    license_file: (params) => ok(files[params.p_id] ?? null),
    approve_verification: (params) => ok(params.p_file === files[params.p_id] ? 'ok' : 'license-changed'),
    reject_verification: ok('ok'),
  });
  const checks = { registry: true, address: true };
  const sent = () => calls.filter(([name]) => name === 'approve_verification').at(-1)[1].p_file;
  // Never opened: the server is told so, and refuses.
  assert.equal(await api.approveVerification('pharmacy', 'ph1', checks), 'license-changed');
  assert.equal(sent(), null);
  await api.getLicenseFile('pharmacy', 'ph1');
  await api.getLicenseFile('doctor', 'd1');
  assert.equal(await api.approveVerification('doctor', 'd1', checks), 'ok');
  // The owner replaces it, and the screen reads it again by itself: the one that was seen is still the one that is sent.
  files.ph1 = 'u2/tjeter.pdf';
  await api.getLicenseFile('pharmacy', 'ph1');
  assert.equal(await api.approveVerification('pharmacy', 'ph1', checks), 'license-changed');
  assert.equal(sent(), 'u2/a.pdf');
  await api.getLicenseFile('pharmacy', 'ph1');
  assert.equal(await api.approveVerification('pharmacy', 'ph1', checks), 'ok');
  // A refusal ends it too: the file that comes after it is a new one.
  await api.getLicenseFile('doctor', 'd1');
  assert.equal(await api.rejectVerification('doctor', 'd1', 'Nuk lexohet'), 'ok');
  files.d1 = 'u3/e-re.pdf';
  await api.getLicenseFile('doctor', 'd1');
  assert.equal(await api.approveVerification('doctor', 'd1', checks), 'ok');
  // The same id as another kind of profile is another file.
  await api.approveVerification('doctor', 'ph1', checks);
  assert.equal(sent(), null);
});

test('too many moves of a visit reach the app as the limit', async () => {
  const { api } = setup({ reschedule_appointment: fail({ code: 'P0001', message: 'limit-reached' }) });
  await rejectsWith(api.rescheduleAppointment('a1', 1), 'limit-reached');
});

test('appointment calls map their answers', async () => {
  const appointment = { id: 'a1', start: 1 };
  const { api, calls } = setup({
    book_appointment: (params) => ok(params.p_start === 1 ? { ok: true, appointment } : { ok: false, reason: 'slot-taken' }),
    list_patient_appointments: ok([{ id: 'a1', doctor: { id: 'd1', latitude: 42.89, longitude: 20.86 } }]),
    cancel_appointment: ok('not-allowed'),
    add_time_off: ok({ ok: false, reason: 'has-appointments' }),
    list_free_slots: ok([1, 'x', 2]),
  });
  assert.deepEqual(await api.bookAppointment({ doctorId: 'd1', start: 1, reason: 'r' }), { ok: true, appointment });
  assert.deepEqual(calls.at(-1), ['book_appointment', { p_doctor_id: 'd1', p_start: 1, p_reason: 'r' }]);
  assert.deepEqual(await api.bookAppointment({ doctorId: 'd1', start: 2, reason: 'r' }), { ok: false, reason: 'slot-taken' });
  // For somebody else: the name goes in a field of its own, also when it is empty, so that the server refuses it.
  await api.bookAppointment({ doctorId: 'd1', start: 1, reason: 'r', forName: 'Ana' });
  assert.deepEqual(calls.at(-1), ['book_appointment', { p_doctor_id: 'd1', p_start: 1, p_reason: 'r', p_for_name: 'Ana' }]);
  await api.bookAppointment({ doctorId: 'd1', start: 1, reason: 'r', forName: '' });
  assert.equal(calls.at(-1)[1].p_for_name, '');
  assert.equal((await api.listPatientAppointments())[0].doctor.id, 'd1');
  assert.equal(await api.cancelAppointment('a1'), 'not-allowed');
  assert.deepEqual(await api.addTimeOff('d1', 1, 2), { ok: false, reason: 'has-appointments' });
  assert.deepEqual(await api.listFreeSlots('d1', 0), [1, 2]);
});

test('attempt() gives every failed write an Albanian message and never throws', async () => {
  const limit = await attempt(() => Promise.reject(new DataError('limit-reached')));
  assert.deepEqual(limit, { ok: false, code: 'limit-reached', message: errorMessage('limit-reached') });
  assert.equal((await attempt(async () => 'not-allowed')).code, 'not-allowed');
  assert.equal((await attempt(async () => ({ ok: false, reason: 'not-allowed' }))).code, 'not-allowed');
  for (const code of ['too-many-attempts', 'code-blocked']) {
    assert.deepEqual(await attempt(async () => code), { ok: false, code, message: errorMessage(code) });
  }
  assert.deepEqual(await attempt(async () => 'no-stock'), { ok: true, value: 'no-stock' });
  assert.deepEqual(toFailure(new Error('relation does not exist')), { code: 'unknown', message: errorMessage('unknown') });
  for (const code of ['limit-reached', 'not-signed-in', 'not-allowed', 'network', 'unknown', 'confirm-email', 'pharmacy-closed',
    'too-many-attempts', 'code-blocked']) {
    assert.ok(errorMessage(code).length > 10, code);
  }
});

test('a failed request marks the app offline and the next answer brings it back', async () => {
  const real = globalThis.fetch;
  let reconnects = 0;
  const stop = online.onReconnect(() => reconnects++);
  try {
    globalThis.fetch = async () => { throw Object.assign(new Error('cancelled'), { name: 'AbortError' }); };
    await assert.rejects(online.trackedFetch('https://example.test'));
    assert.equal(online.isOnline(), true);
    globalThis.fetch = async () => { throw new TypeError('Network request failed'); };
    await assert.rejects(online.trackedFetch('https://example.test'));
    assert.equal(online.isOnline(), false);
    globalThis.fetch = async () => new Response('', { status: 500 });
    await online.trackedFetch('https://example.test');
    assert.equal(online.isOnline(), true);
    assert.equal(reconnects, 1);
  } finally {
    globalThis.fetch = real;
    stop();
  }
});

test('a licence sent again is uploaded first, and a bad one is not uploaded', async () => {
  const file = { name: 'licenca e re.pdf', mimeType: 'application/pdf', data: new ArrayBuffer(8) };
  const { api, calls, uploads } = setup({ resubmit_license: ok('ok') });
  assert.equal(await api.resubmitLicense(' ', file), 'invalid-number');
  assert.equal(await api.resubmitLicense('L-1', { ...file, mimeType: 'text/plain' }), 'invalid-file');
  assert.deepEqual([calls.length, uploads.length], [0, 0]);

  assert.equal(await api.resubmitLicense(' L-1 ', file), 'ok');
  const [[bucket, path, options]] = uploads;
  assert.equal(bucket, 'licenses');
  assert.match(path, /^u1\/[^/]+-licenca-e-re\.pdf$/);
  assert.deepEqual(options, { contentType: 'application/pdf', upsert: false });
  assert.deepEqual(calls, [['resubmit_license', { p_number: 'L-1', p_path: path }]]);

  const refused = setup({ upload: { data: null, error: { message: 'denied', statusCode: '403', status: 403 } } });
  assert.equal(await refused.api.resubmitLicense('L-1', file), 'not-allowed');
  assert.deepEqual(refused.calls, []);
  const signedOut = setup({}, { signedIn: false });
  assert.equal(await signedOut.api.resubmitLicense('L-1', file), 'not-allowed');
  assert.deepEqual(signedOut.uploads, []);
});

test('what was missed while Realtime or the app was away is read again', async () => {
  const joins = [];
  const channel = { on: () => channel, subscribe: (status) => { joins.push(status); return channel; } };
  const client = {
    rpc: async () => ok(null),
    auth: { getSession: async () => ({ data: { session: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
    channel: () => channel,
    removeChannel: async () => {},
  };
  const api = createSupabaseApi(() => client);
  let reloads = 0;
  const stop = api.onDataChange(() => reloads++);
  const after = async (act) => {
    act();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return reloads;
  };
  // The screens have just read everything, so the first join asks for nothing.
  assert.equal(await after(() => joins[0]('SUBSCRIBED')), 0);
  assert.equal(await after(() => joins[0]('CHANNEL_ERROR')), 0);
  assert.equal(await after(() => joins[0]('SUBSCRIBED')), 1);
  assert.equal(await after(online.resumed), 2);
  // Both at once are one reload.
  assert.equal(await after(() => { online.resumed(); joins[0]('SUBSCRIBED'); }), 3);
  // Offline there is nothing to read from; the reload comes with the connection.
  online.setOnline(false);
  assert.equal(await after(online.resumed), 3);
  online.setOnline(true);
  stop();
  assert.equal(await after(() => { online.resumed(); joins[0]('SUBSCRIBED'); }), 3);

  // A first join that failed: the screens may have missed something before the second one.
  const again = api.onDataChange(() => reloads++);
  assert.equal(await after(() => { joins[1]('TIMED_OUT'); joins[1]('SUBSCRIBED'); }), 4);
  again();
});

test('the reset link is a one-time code, and a link that carries a session is refused', async () => {
  const exchanged = [];
  const session = { user: { id: 'u1' } };
  const profile = { id: 'u1', role: 'patient', name: 'Provë', email: 'prove@example.test' };
  const client = {
    rpc: async (name) => ok(name === 'get_my_profile' ? profile : null),
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
      exchangeCodeForSession: async (code) => {
        exchanged.push(code);
        return code === 'good' ? { data: { session }, error: null } : { data: { session: null }, error: { message: 'expired', code: 'flow_state_expired' } };
      },
    },
  };
  const api = createSupabaseApi(() => client);
  assert.deepEqual(await api.openRecoveryLink('mjeku://reset-password?code=good'), { ok: true, user: profile });
  assert.deepEqual(await api.openRecoveryLink('mjeku://reset-password?code=old'), { ok: false, reason: 'invalid' });
  for (const url of ['', 'mjeku://reset-password#error_code=otp_expired',
    'mjeku://reset-password#access_token=a&refresh_token=b&type=recovery']) {
    assert.deepEqual(await api.openRecoveryLink(url), { ok: false, reason: 'invalid' });
  }
  assert.deepEqual(exchanged, ['good', 'old']);
});

test('registration says where the confirmation link comes back to', async () => {
  let sent;
  const client = { auth: { signUp: async (input) => { sent = input; return { data: { user: { id: 'u1', identities: [{}] }, session: null }, error: null }; } } };
  const api = createSupabaseApi(() => client, () => 'mjeku://login');
  await rejectsWith(api.register({ name: 'Provë', email: 'prove@example.test', password: crypto.randomUUID() }), 'confirm-email');
  assert.equal(sent.options.emailRedirectTo, 'mjeku://login');
});

test('names for a mistyped search come from the server, and only names', async () => {
  const { api, calls } = setup({ suggest_medicines: ok(['Paracetamol', null, 3]) });
  assert.deepEqual(await api.suggestMedicines('paracetmol'), ['Paracetamol']);
  assert.deepEqual(calls.at(-1), ['suggest_medicines', { p_query: 'paracetmol' }]);
});
