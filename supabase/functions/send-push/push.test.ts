// Run with: node --test supabase/functions/send-push/push.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PUSH_BODY, readReceipts, runPushQueue, sendPushes, toMessage, type Delivery, type ExpoPost } from './push.ts';

const delivery = (n: number): Delivery => ({
  id: `d${n}`, to: `ExponentPushToken[${n}]`, title: 'Rezervimi u konfirmua', route: '/patient/reservation/r1',
  notificationId: `n${n}`, ttl: 7200,
});
const many = (count: number) => Array.from({ length: count }, (_, i) => delivery(i));
const answers = (status: number, body: unknown): ExpoPost => async () => ({ status, body });

test('the message carries the title and the screen, and no details', () => {
  const message = toMessage(delivery(1));
  assert.equal(message.title, 'Rezervimi u konfirmua');
  assert.equal(message.body, PUSH_BODY);
  assert.deepEqual(message.data, { route: '/patient/reservation/r1', notificationId: 'n1' });
  assert.equal(message.ttl, 7200);
  assert.equal(message.channelId, 'stock');
});

test('each ticket becomes the result of its own delivery', async () => {
  const results = await sendPushes(
    answers(200, {
      data: [
        { status: 'ok', id: 't0' },
        { status: 'error', message: '', details: { error: 'DeviceNotRegistered' } },
        { status: 'error', message: '', details: { error: 'MessageRateExceeded' } },
        { status: 'error', message: '', details: { error: 'InvalidCredentials' } },
        { status: 'error', message: 'no details' },
      ],
    }),
    many(6),
  );
  assert.deepEqual(results.map((r) => r.outcome), ['sent', 'unregistered', 'retry', 'failed', 'failed', 'retry']);
  assert.equal(results[0].ticket, 't0');
});

test('no answer, 429, 5xx and a refused access token are tried again', async () => {
  const offline: ExpoPost = async () => { throw new Error('offline'); };
  assert.deepEqual(await sendPushes(offline, many(1)), [{ id: 'd0', outcome: 'retry', error: 'network' }]);
  for (const [status, code] of [[429, 'TOO_MANY_REQUESTS'], [401, 'UNAUTHORIZED'], [400, 'UNAUTHORIZED']] as const) {
    const results = await sendPushes(answers(status, { errors: [{ code, message: '' }] }), many(2));
    assert.deepEqual(results.map((r) => [r.outcome, r.error]), [['retry', code], ['retry', code]]);
  }
  assert.equal((await sendPushes(answers(503, null), many(1)))[0].error, 'HTTP 503');
});

test('one message that Expo refuses does not stop the others', async () => {
  const post: ExpoPost = async (_, body) => {
    const messages = body as { to: string }[];
    return messages.some((m) => m.to === 'ExponentPushToken[37]')
      ? { status: 400, body: { errors: [{ code: 'VALIDATION_ERROR', message: '' }] } }
      : { status: 200, body: { data: messages.map((m) => ({ status: 'ok', id: m.to })) } };
  };
  const results = await sendPushes(post, many(100));
  assert.deepEqual(results.map((r) => r.id), many(100).map((d) => d.id));
  assert.deepEqual(results.filter((r) => r.outcome !== 'sent').map((r) => r.id), ['d37']);
});

test('receipts: accepted, unregistered, and nothing for the ones Expo does not have yet', async () => {
  const receipts = ['a', 'b', 'c'].map((ticket) => ({ id: `d-${ticket}`, ticket }));
  const results = await readReceipts(
    answers(200, { data: { a: { status: 'ok' }, b: { status: 'error', details: { error: 'DeviceNotRegistered' } } } }),
    receipts,
  );
  assert.deepEqual(results.map((r) => [r.id, r.outcome]), [['d-a', 'accepted'], ['d-b', 'unregistered']]);
  assert.deepEqual(await readReceipts(answers(500, null), receipts), []);
});

test('the queue is emptied batch by batch, and a failed recording is tried once more', async () => {
  const batches = [many(100), many(3), []];
  let recordings = 0;
  const summary = await runPushQueue(
    async (name) => {
      if (name === 'claim_pushes') return batches.shift();
      if (name === 'claim_push_receipts') return [];
      if (++recordings === 1) throw new Error('database busy');
      return 1;
    },
    async (_, body) => ({ status: 200, body: { data: (body as unknown[]).map((_, i) => ({ status: 'ok', id: `t${i}` })) } }),
  );
  assert.equal(summary.sent, 103);
  assert.equal(recordings, 3);
});
