// The phone's position and the location permission, shared by every screen (one small store, no provider).
//
// The permission is NOT asked on app start. A screen that shows distances shows <LocationNote /> first,
// which explains in Albanian why the app wants the position, and only the button there calls `requestLocation`.
// If the person says no (or the phone has no fix), `coords` is the centre of Mitrovica and `source` is 'fallback',
// so lists still sort and the note says so.
import * as Location from 'expo-location';
import { useEffect, useSyncExternalStore } from 'react';
import { Linking } from 'react-native';

import { setDataLocation } from '@/data/api';

import { CITY_CENTER, type Coords } from './location';

export type LocationStatus =
  /** Still reading the permission state. */
  | 'checking'
  /** Never asked. */
  | 'undetermined'
  | 'granted'
  | 'denied'
  /** Allowed, but the phone gave no position (location services off, no signal). */
  | 'unavailable';

export type LocationState = {
  coords: Coords;
  /** 'device' = the phone's real position, 'fallback' = the centre of Mitrovica. */
  source: 'device' | 'fallback';
  status: LocationStatus;
  /** False when the system will not show the prompt again: the person has to use Settings. */
  canAskAgain: boolean;
  /** When the last real position arrived (ms), or 0. */
  fixedAt: number;
};

const STALE_MS = 5 * 60_000;

let state: LocationState = {
  coords: CITY_CENTER,
  source: 'fallback',
  status: 'checking',
  canAskAgain: true,
  fixedAt: 0,
};
const listeners = new Set<() => void>();

function set(patch: Partial<LocationState>) {
  state = { ...state, ...patch };
  // The server measures distances and sends "Po kërkoj këtë bar" to the pharmacies near this point. Without a real
  // position it gets null, and uses the same city centre as `coords`.
  setDataLocation(state.source === 'device' ? state.coords : null);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Reads the position. A recent cached one first (instant), then a fresh one. */
async function locate() {
  try {
    const last = await Location.getLastKnownPositionAsync();
    if (last && state.source === 'fallback') {
      set({ coords: last.coords, source: 'device', status: 'granted', fixedAt: last.timestamp });
    }
    const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    set({ coords: now.coords, source: 'device', status: 'granted', fixedAt: Date.now() });
  } catch {
    // Keep a position we already have; only say "unavailable" when we have none.
    if (state.source === 'fallback') set({ status: 'unavailable' });
  }
}

function applyPermission(p: Location.LocationPermissionResponse) {
  if (p.granted) {
    set({ status: 'granted', canAskAgain: p.canAskAgain });
    void locate();
  } else {
    set({
      status: p.status === Location.PermissionStatus.UNDETERMINED ? 'undetermined' : 'denied',
      canAskAgain: p.canAskAgain,
      coords: CITY_CENTER,
      source: 'fallback',
    });
  }
}

let started = false;

/** Reads the permission once (without prompting); if it is already granted, gets the position. Refreshes an old fix. */
async function start() {
  if (!started) {
    started = true;
    try {
      applyPermission(await Location.getForegroundPermissionsAsync());
    } catch {
      set({ status: 'unavailable' });
    }
  } else if (state.status === 'granted' && Date.now() - state.fixedAt > STALE_MS) {
    void locate();
  }
}

/** Shows the system prompt. Call it only from a button that explained why (see LocationNote). */
export async function requestLocation() {
  try {
    applyPermission(await Location.requestForegroundPermissionsAsync());
  } catch {
    set({ status: 'unavailable' });
  }
}

/** For a denied permission that can't be asked again: the app's page in the phone's Settings. */
export function openLocationSettings() {
  void Linking.openSettings();
}

/** The position to measure distances from, plus the permission state. Re-renders when either changes. */
export function useLocation(): LocationState {
  useEffect(() => {
    void start();
  }, []);
  return useSyncExternalStore(subscribe, () => state, () => state);
}
