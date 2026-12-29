// The patient's "Njoftimet" on Profile: the phone's permission, and the alerts for saved medicines. The alerts are OFF
// until the patient turns them on; turning them on also asks the phone for permission (once). The per-medicine switches
// in "Barnat e mia" only count while this one is on.
import { useRef, useState } from 'react';

import { PhoneNotificationsRow, useAlertPermission } from '@/components/NotificationSettings';
import { Footnote, Group, Meta, Notice, Section, Segmented, SwitchRow } from '@/components/ui';
import { ALERT_RADIUS_OPTIONS, setMedicineAlerts } from '@/data/api';
import { alertPoint, turnOnMedicineAlerts, useMedicineAlerts } from '@/lib/medicineAlerts';
import { useLocation } from '@/lib/useLocation';

export function StockAlertsSettings() {
  const { settings, loaded } = useMedicineAlerts();
  const place = useLocation();
  const { permission, setPermission } = useAlertPermission();
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const run = async (work: () => Promise<boolean>) => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      if (!await work()) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  };

  const toggle = (on: boolean) => run(async () => {
    if (!on) return (await setMedicineAlerts({ ...settings, enabled: false })) === 'ok';
    const result = await turnOnMedicineAlerts(settings.radiusKm, place, permission ?? { status: 'undetermined', canAskAgain: true });
    setPermission(result.permission);
    return result.saved;
  });

  // The new radius goes last: spreading the old settings after it would put the old radius back.
  const setRadius = (radiusKm: number) => run(async () => {
    const here = alertPoint(place);
    const kept = settings.latitude !== undefined && settings.longitude !== undefined
      ? { latitude: settings.latitude, longitude: settings.longitude }
      : {};
    return (await setMedicineAlerts({ enabled: true, radiusKm, ...(here.latitude !== undefined ? here : kept) })) === 'ok';
  });

  return (
    <Section title="Njoftimet">
      <Group>
        <PhoneNotificationsRow permission={permission} what="Rezervimet, terminet dhe barnat e mia" onChange={setPermission} />
        <SwitchRow
          title="Barnat e mia"
          meta="Kur një bar që e ke ruajtur vjen në një barnatore afër teje"
          value={settings.enabled}
          disabled={!loaded}
          onChange={(next) => void toggle(next)}
        />
      </Group>
      {settings.enabled ? (
        <>
          <Meta>Barnatoret brenda:</Meta>
          <Segmented
            accessibilityLabel="Largësia e barnatoreve"
            values={ALERT_RADIUS_OPTIONS.map((km) => `${km} km`)}
            index={ALERT_RADIUS_OPTIONS.indexOf(settings.radiusKm as (typeof ALERT_RADIUS_OPTIONS)[number])}
            onChange={(index) => void setRadius(ALERT_RADIUS_OPTIONS[index])}
          />
          <Footnote>
            {`Vetëm për barnat ku e ke ndezur “Më njofto kur ka në stok”, më së shumti një herë në ditë për barnatore.${
              place.source === 'fallback' ? ' Largësia matet nga qendra e Mitrovicës.' : ''}`}
          </Footnote>
        </>
      ) : null}
      {failed ? <Notice tone="error" text="Nuk u ruajt. Provo përsëri." /> : null}
    </Section>
  );
}
