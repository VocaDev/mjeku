// "Njoftimet për barnat e ruajtura" for the screens: the account setting, and what happens when it is switched.
import { usePatient } from '@/auth/AuthContext';
import {
  DEFAULT_MEDICINE_ALERTS, getMedicineAlerts, registerPushToken, roundCoordinate, setMedicineAlerts,
  type MedicineAlertSettings,
} from '@/data/api';
import { askAlertPermission, remotePushToken, type AlertPermissionState } from '@/lib/alertPush';
import type { LocationState } from '@/lib/useLocation';
import { useQuery } from '@/lib/useApi';

/** The signed-in patient's setting (off for a guest). Refreshes whenever the data changes. */
export function useMedicineAlerts() {
  const patientId = usePatient()?.id;
  const query = useQuery(async () => ({
    patientId,
    settings: patientId ? await getMedicineAlerts() : { ...DEFAULT_MEDICINE_ALERTS },
  }), [patientId]);
  // Never show the previous account's setting for a moment after the account changes.
  const current = query.data?.patientId === patientId ? query.data : undefined;
  return { settings: current?.settings ?? DEFAULT_MEDICINE_ALERTS, loaded: !!current };
}

/** Where the patient is, rounded to about 100 m. Nothing when the phone has no real position (the backend then uses the city centre). */
export function alertPoint(place: Pick<LocationState, 'coords' | 'source'>): Pick<MedicineAlertSettings, 'latitude' | 'longitude'> {
  return place.source === 'device'
    ? { latitude: roundCoordinate(place.coords.latitude), longitude: roundCoordinate(place.coords.longitude) }
    : {};
}

/**
 * Whether the phone's prompt can still be shown. Android 13 and later report a fresh install as `denied` with
 * `canAskAgain: true` (there is no "undetermined" there), so the status alone says nothing: only `canAskAgain` does.
 */
export const canAskForAlerts = (permission: AlertPermissionState) =>
  permission.status !== 'granted' && permission.status !== 'unsupported' && permission.canAskAgain;

/**
 * Asks the phone for permission when it still can, and registers this phone's push token when the permission is given.
 * A token that can't be registered never undoes the setting: the in-app notification works without it.
 */
export async function allowPhoneAlerts(current: AlertPermissionState): Promise<AlertPermissionState> {
  const permission = canAskForAlerts(current) ? await askAlertPermission() : current;
  if (permission.status === 'granted') {
    try {
      const device = await remotePushToken();
      if (device) await registerPushToken(device.token, device.platform);
    } catch {
      // Remote push is not built yet (docs/BACKEND.md); the token is registered again the next time the setting is turned on.
    }
  }
  return permission;
}

export type TurnOnResult = { saved: boolean; permission: AlertPermissionState };

/**
 * Turns the account setting on. The setting is saved first (the in-app notification works without the phone's
 * permission); then the phone is asked, once, and a push token is registered when the permission is given.
 */
export async function turnOnMedicineAlerts(
  radiusKm: number,
  place: Pick<LocationState, 'coords' | 'source'>,
  current: AlertPermissionState,
): Promise<TurnOnResult> {
  const saved = (await setMedicineAlerts({ enabled: true, radiusKm, ...alertPoint(place) })) === 'ok';
  if (!saved) return { saved, permission: current };
  return { saved, permission: await allowPhoneAlerts(current) };
}
