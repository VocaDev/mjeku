import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SlideIn } from '@/components/motion';
import { floatShadow, radius, space, sys, touch, type, useColors } from '@/theme';
import { Pressable } from '@/components/ui/press';

type ToastAction = () => void | string | Promise<void | string>;

type ToastOptions = {
  message: string;
  undo?: ToastAction;
  commit?: ToastAction;
  duration?: number;
  pendingKeys?: string[];
};

type Toast = ToastOptions & { id: number };
type Snapshot = { host: symbol | undefined; toast: Toast | undefined };

const empty: Snapshot = { host: undefined, toast: undefined };
const emptyPendingKeys: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const hosts: symbol[] = [];
const errors: string[] = [];
const pendingByToast = new Map<number, Set<string>>();
let snapshot = empty;
let pendingKeys = emptyPendingKeys;
let nextId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function getSnapshot() {
  return snapshot;
}

function getPendingKeys() {
  return pendingKeys;
}

function getServerPendingKeys() {
  return emptyPendingKeys;
}

/** Keys stay pending through the undo window and any in-flight write. */
export function usePendingKeys(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, getPendingKeys, getServerPendingKeys);
}

function refreshPendingKeys() {
  const next = new Set<string>();
  for (const keys of pendingByToast.values()) {
    for (const key of keys) next.add(key);
  }
  if (next.size === pendingKeys.size && [...next].every((key) => pendingKeys.has(key))) return false;
  pendingKeys = next;
  return true;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function publish(host: Snapshot['host'], toast: Snapshot['toast']) {
  snapshot = { host, toast };
  notify();
}

function replaceToast(options?: ToastOptions, undone = false) {
  const previous = snapshot.toast;
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
  const toast = options && { ...options, id: ++nextId };
  if (previous && (undone || !previous.commit)) pendingByToast.delete(previous.id);
  if (toast?.pendingKeys?.length) pendingByToast.set(toast.id, new Set(toast.pendingKeys));
  refreshPendingKeys();
  if (toast) timer = setTimeout(() => settleToast(toast), toast.duration ?? 5000);
  publish(snapshot.host, toast);
  return previous;
}

function showNextError() {
  if (!snapshot.host || snapshot.toast) return;
  const message = errors.shift();
  // Something was not saved: it stays long enough to be read by someone who is also serving a customer.
  if (message) showToast({ message, duration: 8000 });
}

async function runAction(action: ToastAction, commitId?: number) {
  try {
    const message = await action();
    if (typeof message === 'string' && message.trim()) errors.push(message);
  } catch (error) {
    const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
    errors.push(message || 'Veprimi dështoi. Provo përsëri.');
  } finally {
    if (commitId !== undefined && pendingByToast.delete(commitId) && refreshPendingKeys()) notify();
  }
  // A slow write can fail while the next action still has an undo window.
  showNextError();
}

function settleToast(toast: Toast, undone = false) {
  if (snapshot.toast !== toast) return;
  replaceToast(undefined, undone);
  const action = undone ? toast.undo : toast.commit;
  if (action) void runAction(action, undone ? undefined : toast.id);
  showNextError();
}

export function showToast(options: ToastOptions) {
  const previous = replaceToast(options);
  if (previous?.commit) void runAction(previous.commit, previous.id);
}

export function flushToasts() {
  if (snapshot.toast) settleToast(snapshot.toast);
}

/** The app is being left, and may never come back: an action still waiting out its "Zhbëj" is written now. */
function saveWaiting() {
  if (snapshot.toast?.commit) flushToasts();
}

function mountHost(host: symbol) {
  hosts.push(host);
  publish(host, snapshot.toast);
  showNextError();
  return () => {
    hosts.splice(hosts.indexOf(host), 1);
    if (snapshot.host !== host) return;
    publish(hosts.at(-1), snapshot.toast);
    flushToasts();
  };
}

/** Mount beside the screen content. Set bottomOffset to the height of any overlapping tab bar. */
export function ToastHost({ bottomOffset = Platform.OS === 'web' ? 0 : touch.button }: {
  bottomOffset?: number;
}) {
  const [host] = useState(() => Symbol('ToastHost'));
  const current = useSyncExternalStore(subscribe, getSnapshot, () => empty);
  const insets = useSafeAreaInsets();
  const c = useColors();
  useLayoutEffect(() => mountHost(host), [host]);
  useEffect(() => {
    const state = AppState.addEventListener('change', (next) => { if (next !== 'active') saveWaiting(); });
    if (Platform.OS === 'web') window.addEventListener('pagehide', saveWaiting);
    return () => {
      state.remove();
      if (Platform.OS === 'web') window.removeEventListener('pagehide', saveWaiting);
    };
  }, []);
  const toast = current.host === host ? current.toast : undefined;
  useLayoutEffect(() => {
    if (Platform.OS === 'ios' && toast) AccessibilityInfo.announceForAccessibility(toast.message);
  }, [toast]);
  if (!toast) return null;

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + bottomOffset + space[12] }]}>
      <SlideIn key={toast.id} from="bottom" duration={240}
        style={[styles.snackbar, floatShadow(c), { backgroundColor: c.ink }]}>
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          aria-live="polite"
          style={[styles.message, { color: c.page }]}>
          {toast.message}
        </Text>
        {toast.undo || toast.commit ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => settleToast(toast, true)}
            style={({ pressed }) => [styles.undo, pressed && { opacity: 0.75 }]}>
            <Text style={[styles.undoLabel, { color: c.page }]} maxFontSizeMultiplier={1.4}>Zhbëj</Text>
          </Pressable>
        ) : null}
      </SlideIn>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: space[12], right: space[12], zIndex: 10 },
  snackbar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.control, borderCurve: 'continuous',
    minHeight: touch.button,
    paddingVertical: 6,
    paddingStart: space[16],
    paddingEnd: space[8],
    gap: 10,
  },
  message: { ...type.body, flex: 1 },
  undo: {
    minWidth: touch.hit,
    minHeight: touch.hit,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space[12],
    borderRadius: radius.rowButton, borderCurve: 'continuous',
  },
  undoLabel: { ...type.body, ...sys.bold, textDecorationLine: 'underline' },
});
