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
  const permission = current.status === 'undetermined' ? await askAlertPermission() : current;
  if (permission.status === 'granted') {
    const device = await remotePushToken();
    if (device) await registerPushToken(device.token, device.platform);
  }
  return { saved, permission };
}
