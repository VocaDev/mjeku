// Mounted once in the patient area. While the app is open, for "Njoftimet për barnat e ruajtura", a new unread `stock`
// notification is also shown as a phone notification (when the setting is on and the phone allows it), but only on a
// device the server sends none to: a browser, the demo, or a phone without a push token. Tapping it is handled for every
// role in `lib/pushDevice.ts`.
// It keeps the patient's position (rounded) up to date for the "within my radius" rule, and draws nothing.
import { useEffect, useRef } from 'react';

import { usePatient } from '@/auth/AuthContext';
import { listNotifications, recipientOf, setMedicineAlerts } from '@/data/api';
import { alertPermission, showLocalAlert } from '@/lib/alertPush';
import { alertPoint, useMedicineAlerts } from '@/lib/medicineAlerts';
import { haversineKm } from '@/lib/location';
import { isPushDevice } from '@/lib/pushDevice';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';

/** Only notifications that arrive during this run are shown as phone notifications: older ones were pushed already. */
const startedAt = Date.now();
const presented = new Set<string>();
/** The patient moved this far (km) before the saved position is updated. */
const MOVED_KM = 0.5;

export function StockAlertBridge() {
  const patient = usePatient();
  const who = patient ? recipientOf(patient) : null;
  const { settings, loaded } = useMedicineAlerts();
  const place = useLocation();
  const { data } = useQuery(async () => ({ who, list: who ? await listNotifications(who) : [] }), [who]);

  useEffect(() => {
    if (!who || !settings.enabled || data?.who !== who) return;
    const fresh = data.list.filter((n) => n.kind === 'stock' && !n.read && n.at >= startedAt && !presented.has(n.id));
    if (!fresh.length) return;
    fresh.forEach((n) => presented.add(n.id));
    void alertPermission().then(async (permission) => {
      if (permission.status !== 'granted' || await isPushDevice()) return;
      for (const n of fresh) await showLocalAlert({ id: n.id, title: n.title, body: n.body, route: n.route });
    });
  }, [data, settings.enabled, who]);

  // Tell the backend where the patient is now, when it is not where it was last told.
  const sent = useRef<string>('');
  useEffect(() => {
    if (!who || !loaded || !settings.enabled || place.source !== 'device') return;
    const point = alertPoint(place);
    const known = settings.latitude !== undefined && settings.longitude !== undefined;
    const moved = !known || haversineKm(
      { latitude: settings.latitude!, longitude: settings.longitude! }, place.coords) > MOVED_KM;
    // Per account: after a switch, the next person's position is sent even when the phone hasn't moved.
    const key = `${who} ${point.latitude},${point.longitude}`;
    if (!moved || sent.current === key) return;
    sent.current = key;
    void setMedicineAlerts({ enabled: true, radiusKm: settings.radiusKm, ...point });
  }, [who, loaded, settings, place]);

  return null;
}
