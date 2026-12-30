// Whether the server can be reached, without a network package: every request reports it (`trackedFetch`), the browser
// adds its own online/offline events, and while offline a small probe asks again until the server answers.
// No React and no React Native here, so plain node can load it.

type Listener = () => void;

/** How long to wait before the first probe, and the longest wait between two. */
const FIRST_WAIT_MS = 3000;
const LONGEST_WAIT_MS = 30_000;

let online = true;
let probe: (() => Promise<unknown>) | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const changeListeners = new Set<Listener>();
const reconnectListeners = new Set<Listener>();
const resumeListeners = new Set<Listener>();

export const isOnline = () => online;

function listen(listeners: Set<Listener>, listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Calls `listener` whenever the connection goes or comes back. */
export const onOnlineChange = (listener: Listener) => listen(changeListeners, listener);

/** Calls `listener` when the connection comes back. */
export const onReconnect = (listener: Listener) => listen(reconnectListeners, listener);

/** Calls `listener` when the app comes back to the front with a connection. Without one, `onReconnect` follows. */
export const onResume = (listener: Listener) => listen(resumeListeners, listener);

function schedule(wait: number) {
  clearTimeout(timer);
  if (probe) timer = setTimeout(() => void checkConnection(wait), wait);
}

export function setOnline(next: boolean) {
  if (next === online) return;
  online = next;
  clearTimeout(timer);
  for (const listener of [...changeListeners]) listener();
  if (next) for (const listener of [...reconnectListeners]) listener();
  else schedule(FIRST_WAIT_MS);
}

/** `ask` resolves when the server answers and rejects when it can't be reached. */
export function setProbe(ask: () => Promise<unknown>) {
  probe = ask;
  if (!online) schedule(FIRST_WAIT_MS);
}

/** Asks now instead of waiting for the next probe, for example when the app comes to the front. */
export async function checkConnection(wait = FIRST_WAIT_MS) {
  if (online || !probe) return;
  clearTimeout(timer);
  try {
    await probe();
    setOnline(true);
  } catch {
    if (!online) schedule(Math.min(wait * 2, LONGEST_WAIT_MS));
  }
}

/** The app is in front again after a while in the background, where nothing reached it. */
export function resumed() {
  if (online) for (const listener of [...resumeListeners]) listener();
  else void checkConnection();
}

/** `fetch` that also records whether the server answered. A cancelled request says nothing about the network. */
export const trackedFetch: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, init);
    setOnline(true);
    return response;
  } catch (error) {
    if ((error as { name?: string } | null)?.name !== 'AbortError') setOnline(false);
    throw error;
  }
};

// The browser also says when the computer loses or regains its network.
if (typeof document !== 'undefined' && typeof window.addEventListener === 'function') {
  if (navigator.onLine === false) online = false;
  window.addEventListener('offline', () => setOnline(false));
  window.addEventListener('online', () => {
    if (probe) void checkConnection();
    else setOnline(true);
  });
}
