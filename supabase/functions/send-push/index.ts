// Edge Function `send-push`: cron wakes it (app_private.dispatch_push) when a push or a receipt is due.
// Setup, secrets and deployment: docs/BACKEND.md, "Push në telefon".
import { runPushQueue, type ExpoPost, type Rpc } from './push.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const PUSH_SECRET = Deno.env.get('PUSH_SECRET') ?? '';
// Only needed when "Enhanced Security for Push Notifications" is on in the Expo dashboard.
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN') ?? '';
// Tests point this at a fake Expo.
const EXPO_PUSH_URL = Deno.env.get('EXPO_PUSH_URL') || 'https://exp.host/--/api/v2/push';

/** The project's secret key, or the legacy service_role key on projects that still have only that one. */
function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const key: unknown = JSON.parse(keys).default;
      if (typeof key === 'string' && key) return key;
    } catch {
      // Fall through to the legacy key.
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}
const SECRET_KEY = secretKey();

const rpc: Rpc = async (name, args) => {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SECRET_KEY, Authorization: `Bearer ${SECRET_KEY}` },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
  return response.json();
};

const post: ExpoPost = async (path, body) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${EXPO_ACCESS_TOKEN}`;
  const response = await fetch(`${EXPO_PUSH_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  // An error page from a proxy is not JSON; the status is enough then.
  return { status: response.status, body: await response.json().catch(() => null) };
};

/** Compares digests, so the time it takes says nothing about the secret. */
async function sameSecret(given: string): Promise<boolean> {
  if (!PUSH_SECRET) return false;
  const digest = async (value: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([digest(given), digest(PUSH_SECRET)]);
  return a.reduce((difference, byte, i) => difference | (byte ^ b[i]), 0) === 0;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!(await sameSecret(request.headers.get('x-push-secret') ?? ''))) return new Response(null, { status: 401 });
  try {
    const summary = await runPushQueue(rpc, post);
    // Counts only: no token, name or medicine reaches the logs.
    console.log(JSON.stringify(summary));
    return Response.json(summary);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'send-push failed');
    return Response.json({ error: 'send-push failed' }, { status: 500 });
  }
});
