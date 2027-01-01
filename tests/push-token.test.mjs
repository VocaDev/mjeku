// The phone's push token never stays with an account that signed out. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { createPushToken, PUSH_STATE_KEY } = await import('../src/lib/pushToken.ts');

/** A phone and a server that write down what they were asked; `offline` makes both refuse. */
function setup() {
  const kept = new Map();
  const calls = [];
  const world = { offline: false, calls, state: () => kept.get(PUSH_STATE_KEY) };
  const call = async (name, value) => {
    if (world.offline) throw new Error('offline');
    calls.push(name);
    return value;
  };
  const store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) };
  // A new one is the app starting again on the same phone.
  world.start = () => createPushToken(
    {
      allowed: async () => true,
      token: async () => (world.offline ? undefined : { token: 'T', platform: 'android' }),
      invalidate: () => call('invalidate'),
      clearShown: async () => {},
    },
    { register: () => call('register', world.noServer ? 'not-allowed' : 'ok'), unregister: () => call('unregister', world.refuse ? 'not-allowed' : 'ok') },
    () => store, 50);
  return world;
}

test('an ordinary sign-out removes the token on the server', async () => {
  const world = setup();
  const push = world.start();
  await push.register('a');
  assert.equal(world.state(), 'registered');
  await push.release();
  await push.finishRelease();
  assert.deepEqual(world.calls, ['register', 'unregister']);
  assert.equal(world.state(), undefined);
});

test('a sign-out without a connection is finished later, also after a restart', async () => {
  const world = setup();
  const push = world.start();
  await push.register('a');
  world.offline = true;
  await push.release();
  await push.finishRelease();
  assert.equal(world.state(), 'pending');
  world.offline = false;
  await world.start().finishRelease();
  assert.deepEqual(world.calls, ['register', 'invalidate']);
  assert.equal(world.state(), undefined);
});

test('the next account registers only after the last one is let go', async () => {
  const world = setup();
  const push = world.start();
  await push.register('a');
  world.offline = true;
  await push.release();
  await push.finishRelease();
  world.offline = false;
  await push.register('b');
  assert.deepEqual(world.calls, ['register', 'invalidate', 'register']);
  assert.equal(world.state(), 'registered');
});

test('an expired session lets the phone go too', async () => {
  const world = setup();
  const push = world.start();
  await push.register('a');
  world.refuse = true;
  await push.release();
  await push.finishRelease();
  assert.deepEqual(world.calls, ['register', 'unregister', 'invalidate']);

  // The session ended while the app was closed: nobody signed out, and the app starts with a guest.
  await push.register('a');
  await world.start().finishRelease();
  assert.equal(world.state(), undefined);
});

test('the app shows its own alert only while the server has no token for this account', async () => {
  const world = setup();
  const push = world.start();
  assert.equal(await push.isRegistered(), false);
  // Asked while the registration is still on its way.
  void push.register('a');
  assert.equal(await push.isRegistered(), true);
  await push.release();
  assert.equal(await push.isRegistered(), false);
  world.noServer = true;
  await push.register('b');
  assert.equal(await push.isRegistered(), false);
});

test('a guest who never signed in is left alone', async () => {
  const world = setup();
  await world.start().finishRelease();
  assert.deepEqual(world.calls, []);
});
