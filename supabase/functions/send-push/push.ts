// Sending logic for Expo Push, without Deno APIs so that `node --test` can run it.
// https://docs.expo.dev/push-notifications/sending-notifications/

export type Delivery = {
  id: string;
  to: string;
  title: string;
  route: string | null;
  notificationId: string;
  /** Seconds for which the push is still useful. */
  ttl: number;
};
export type Receipt = { id: string; ticket: string };
export type Outcome = 'sent' | 'accepted' | 'retry' | 'unregistered' | 'failed';
export type Result = { id: string; outcome: Outcome; ticket?: string; error?: string };

/** Posts JSON to Expo. Rejects only when there is no answer at all. */
export type ExpoPost = (path: '/send' | '/getReceipts', body: unknown) => Promise<{ status: number; body: unknown }>;
/** Calls a database function as service_role. */
export type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export type Summary = Record<Outcome, number>;

/**
 * The text on the lock screen. The notification's own body names the medicine, the patient or the pickup code, and a
 * push passes through Expo and Apple or Google, so the details stay in the app.
 */
export const PUSH_BODY = 'Hape aplikacionin për hollësitë.';

/**
 * The Android channel the app creates (CHANNEL_ID in src/lib/alertPush.ts). A push for a channel the phone does not have
 * is never shown, so the two names have to stay the same.
 */
export const ANDROID_CHANNEL = 'stock';

type ExpoAnswer = { status?: string; id?: string; message?: string; details?: { error?: string } };

export function toMessage(d: Delivery) {
  return {
    to: d.to,
    title: d.title,
    body: PUSH_BODY,
    data: { route: d.route, notificationId: d.notificationId },
    ttl: d.ttl,
    priority: 'high',
    sound: 'default',
    channelId: ANDROID_CHANNEL,
    // A push that is sent twice replaces itself: collapseId on iOS, tag on Android.
    collapseId: d.notificationId,
    tag: d.notificationId,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function failure(answer: ExpoAnswer): Pick<Result, 'outcome' | 'error'> {
  const error = answer.details?.error ?? 'unknown';
  if (error === 'DeviceNotRegistered') return { outcome: 'unregistered', error };
  // The other codes (MessageTooBig, InvalidCredentials, MismatchSenderId...) need a person, not another attempt.
  return { outcome: error === 'MessageRateExceeded' ? 'retry' : 'failed', error };
}

/** The first `errors[].code` of a request Expo refused as a whole. */
function requestError(status: number, body: unknown): string {
  const errors = isObject(body) && Array.isArray(body.errors) ? body.errors : [];
  const code = isObject(errors[0]) ? errors[0].code : undefined;
  return typeof code === 'string' ? code : `HTTP ${status}`;
}

/** Sends at most 100 deliveries and returns one result for each. */
export async function sendPushes(post: ExpoPost, deliveries: Delivery[]): Promise<Result[]> {
  if (!deliveries.length) return [];
  const all = (outcome: Outcome, error: string): Result[] => deliveries.map((d) => ({ id: d.id, outcome, error }));

  let answer: { status: number; body: unknown };
  try {
    answer = await post('/send', deliveries.map(toMessage));
  } catch {
    return all('retry', 'network');
  }

  if (answer.status < 200 || answer.status >= 300) {
    const error = requestError(answer.status, answer.body);
    // One bad message, or tokens of two Expo projects, refuse the whole request. Halving it saves the others.
    if (answer.status === 400 && error !== 'UNAUTHORIZED') {
      if (deliveries.length === 1) return all('failed', error);
      const middle = Math.ceil(deliveries.length / 2);
      return [
        ...(await sendPushes(post, deliveries.slice(0, middle))),
        ...(await sendPushes(post, deliveries.slice(middle))),
      ];
    }
    return all('retry', error);
  }

  const tickets = isObject(answer.body) && Array.isArray(answer.body.data) ? (answer.body.data as ExpoAnswer[]) : [];
  return deliveries.map((d, i): Result => {
    const ticket = tickets[i];
    if (!isObject(ticket)) return { id: d.id, outcome: 'retry', error: 'no-ticket' };
    if (ticket.status === 'ok') return { id: d.id, outcome: 'sent', ticket: ticket.id };
    return { id: d.id, ...failure(ticket) };
  });
}

/** Receipts that Expo does not have yet are left out; the database asks for them again later. */
export async function readReceipts(post: ExpoPost, receipts: Receipt[]): Promise<Result[]> {
  if (!receipts.length) return [];
  let answer: { status: number; body: unknown };
  try {
    answer = await post('/getReceipts', { ids: receipts.map((r) => r.ticket) });
  } catch {
    return [];
  }
  if (answer.status !== 200 || !isObject(answer.body) || !isObject(answer.body.data)) return [];
  const data = answer.body.data as Record<string, ExpoAnswer>;
  return receipts.flatMap((r): Result[] => {
    const receipt = data[r.ticket];
    if (!isObject(receipt)) return [];
    return [receipt.status === 'ok' ? { id: r.id, outcome: 'accepted' } : { id: r.id, ...failure(receipt) }];
  });
}

async function record(rpc: Rpc, results: Result[], summary: Summary): Promise<void> {
  if (!results.length) return;
  for (const r of results) summary[r.outcome]++;
  // Expo already has these messages. Losing the results would send them again, so try twice.
  try {
    await rpc('record_push_results', { p_results: results });
  } catch {
    await rpc('record_push_results', { p_results: results });
  }
}

/** Works through everything that is due, until the queue is empty or the time is up. */
export async function runPushQueue(rpc: Rpc, post: ExpoPost, budgetMs = 20_000): Promise<Summary> {
  const summary: Summary = { sent: 0, accepted: 0, retry: 0, unregistered: 0, failed: 0 };
  const deadline = Date.now() + budgetMs;

  while (Date.now() < deadline) {
    const deliveries = (await rpc('claim_pushes', { p_limit: 100 })) as Delivery[];
    if (!deliveries.length) break;
    await record(rpc, await sendPushes(post, deliveries), summary);
  }
  while (Date.now() < deadline) {
    const receipts = (await rpc('claim_push_receipts', { p_limit: 1000 })) as Receipt[];
    if (!receipts.length) break;
    await record(rpc, await readReceipts(post, receipts), summary);
  }
  return summary;
}
