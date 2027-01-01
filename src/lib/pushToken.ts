// Which account this phone's push token belongs to: registering it, letting go of it at sign-out, and finishing that
// later when the server could not be reached. No React and no React Native here, so plain node can test it.
import type { ActionResult, PushPlatform } from '@/data/data-contract';

export type PushPhone = {
  /** Whether notifications are allowed right now. Never asks. */
  allowed(): Promise<boolean>;
  token(): Promise<{ token: string; platform: PushPlatform } | undefined>;
  /** Makes the token stop working on the phone itself. It needs no account; it fails when it could not be done. */
  invalidate(): Promise<void>;
  clearShown(): Promise<void>;
};
export type PushServer = {
  register(token: string, platform: PushPlatform): Promise<ActionResult>;
  unregister(token: string): Promise<ActionResult>;
};
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Kept on the phone: `registered` while an account may have the token, `pending` when a sign-out could not remove it. */
export const PUSH_STATE_KEY = 'mjeku.push-token';

export function createPushToken(phone: PushPhone, server: PushServer, store: () => Store | undefined, limitMs: number) {
  let accountId: string | undefined;
  /** The token sent to the server in this run, so sign-out doesn't have to ask the phone for it again. */
  let knownToken: string | undefined;
  let registered: string | undefined;
  /** True while sign-out removes the token, so nothing registers it again in between. */
  let releasing = false;
  let queue: Promise<void> = Promise.resolve();

  const enqueue = (step: () => Promise<void>) => (queue = queue.then(step).catch(() => {}));

  async function invalidate() {
    await phone.invalidate();
    store()?.removeItem(PUSH_STATE_KEY);
    knownToken = undefined;
    registered = undefined;
  }

  /**
   * Registers this phone for the signed-in account, only when notifications are already allowed. Never throws: without
   * a permission, a token or a connection nothing happens, and it is tried again later.
   */
  function register(userId?: string): Promise<void> {
    if (releasing) return queue;
    if (userId) accountId = userId;
    return enqueue(async () => {
      const account = accountId;
      if (!account) return;
      // The last account's sign-out first. If that still fails, the server moves the token to this account below.
      if (store()?.getItem(PUSH_STATE_KEY) === 'pending') await invalidate().catch(() => {});
      if (!(await phone.allowed())) return;
      const device = await phone.token();
      // Signed out while the phone was answering.
      if (!device || accountId !== account) return;
      knownToken = device.token;
      const key = `${account} ${device.token}`;
      if (registered === key) return;
      // Before the request: the server may have stored the token even when its answer never arrives.
      store()?.setItem(PUSH_STATE_KEY, 'registered');
      if (await server.register(device.token, device.platform) === 'ok' && accountId === account) registered = key;
    });
  }

  /**
   * Removes this phone's token from the signed-in account and clears its notifications from the phone. It has to run
   * while the session is still valid, so call it before the sign-out. It never throws and never holds the sign-out back
   * longer than the limit. What the server did not confirm, the phone does itself, now or as soon as it can.
   */
  async function release(): Promise<void> {
    releasing = true;
    accountId = undefined;
    let removed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      removed = await Promise.race([
        (async () => {
          // A registration already on its way finishes first, so it is removed too.
          await queue;
          let token = knownToken;
          // Without the permission there was never a token to register, so don't ask the phone for one.
          if (!token && (await phone.allowed())) token = (await phone.token())?.token;
          return !!token && await server.unregister(token) === 'ok';
        })(),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), limitMs);
        }),
      ]);
    } catch {
      // Signing out matters more than tidying the token.
    } finally {
      clearTimeout(timer);
      knownToken = undefined;
      registered = undefined;
      if (removed) store()?.removeItem(PUSH_STATE_KEY);
      else if (store()?.getItem(PUSH_STATE_KEY)) {
        store()?.setItem(PUSH_STATE_KEY, 'pending');
        void enqueue(invalidate);
      }
      releasing = false;
      void phone.clearShown();
    }
  }

  /**
   * With nobody signed in, no account may keep this phone: finishes a sign-out that could not reach the server, and
   * covers a session that ended by itself. Does nothing when there is nothing left to do.
   */
  function finishRelease(): Promise<void> {
    return enqueue(async () => {
      if (!accountId && store()?.getItem(PUSH_STATE_KEY)) await invalidate();
    });
  }

  /** The account's screens are gone; a registration on its way must not count for it any more. */
  function leave() {
    accountId = undefined;
  }

  /** Whether the server has this phone for the signed-in account, so that it sends the notifications itself. */
  async function isRegistered(): Promise<boolean> {
    // A registration already on its way counts.
    await queue;
    return !!accountId && !!registered?.startsWith(`${accountId} `);
  }

  return { register, release, finishRelease, leave, isRegistered };
}
