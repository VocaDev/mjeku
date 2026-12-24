// Lets go of this phone's push token before the person signs out, so a stock alert for the old account is never
// delivered to a phone that now belongs to someone else.
import { unregisterPushToken } from '@/data/api';
import { remotePushToken } from '@/lib/alertPush';

/** The sign-out never waits longer than this for the server. */
const LIMIT_MS = 3000;

/**
 * Removes this phone's token from the signed-in account. It has to run while the session is still valid, so call it
 * before the sign-out. It never throws and never holds the sign-out back: no token, no network or a slow server just
 * means the token stays with the old account until another account registers this phone (the server then moves it).
 */
export async function releasePushDevice(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      (async () => {
        const device = await remotePushToken();
        if (device) await unregisterPushToken(device.token);
      })(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LIMIT_MS);
      }),
    ]);
  } catch {
    // Signing out matters more than tidying the token.
  } finally {
    clearTimeout(timer);
  }
}
