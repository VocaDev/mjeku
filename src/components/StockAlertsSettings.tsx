// The Profile setting "Njoftimet për barnat e ruajtura". OFF until the patient turns it on; turning it on also asks the
// phone for permission (once). The per-medicine switches on the medicine pages only count while this one is on.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';

import { Footnote, Meta, Notice, Segmented, SwitchRow } from '@/components/ui';
import { ALERT_RADIUS_OPTIONS, setMedicineAlerts } from '@/data/api';
import { alertPermission, openAlertSettings, type AlertPermissionState } from '@/lib/alertPush';
import {
  alertPoint, allowPhoneAlerts, canAskForAlerts, turnOnMedicineAlerts, useMedicineAlerts,
} from '@/lib/medicineAlerts';
import { useLocation } from '@/lib/useLocation';
import { space } from '@/theme';

export function StockAlertsSettings() {
  const { settings, loaded } = useMedicineAlerts();
  const place = useLocation();
  const [permission, setPermission] = useState<AlertPermissionState>({ status: 'undetermined', canAskAgain: true });
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const readPermission = useCallback(() => void alertPermission().then(setPermission), []);
  useEffect(() => {
    readPermission();
    // Back from the phone's Settings: read the permission again.
    const subscription = AppState.addEventListener('change', (next) => next === 'active' && readPermission());
    return () => subscription.remove();
  }, [readPermission]);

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
    const result = await turnOnMedicineAlerts(settings.radiusKm, place, permission);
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

  // The phone's prompt can still be shown (Android after one "Don't allow"): ask again from here.
  const allowNow = () => run(async () => {
    setPermission(await allowPhoneAlerts(permission));
    return true;
  });

  const web = Platform.OS === 'web';
  return (
    <View style={styles.all}>
      <SwitchRow
        title="Njoftimet për barnat e mia"
        meta="Kur një bar që e ke ruajtur vjen në një barnatore afër teje"
        value={settings.enabled}
        disabled={!loaded}
        onChange={(next) => void toggle(next)} />
      {settings.enabled ? (
        <>
          <View style={styles.radius}>
            <Meta>Sa larg?</Meta>
            <Segmented accessibilityLabel="Sa larg?" values={ALERT_RADIUS_OPTIONS.map((km) => `${km} km`)}
              index={ALERT_RADIUS_OPTIONS.indexOf(settings.radiusKm)} onChange={(index) => void setRadius(ALERT_RADIUS_OPTIONS[index])} />
          </View>
          <Footnote>
            {`Vetëm për barnat ku e ke ndezur “Më njofto kur ka në stok”, më së shumti një herë në ditë për barnatore.${
              place.source === 'fallback' ? ' Largësia matet nga qendra e Mitrovicës.' : ''}`}
          </Footnote>
          {permission.status === 'denied' && canAskForAlerts(permission) ? (
            <Notice tone="warn"
              text="Telefoni s’i ka lejuar ende njoftimet për Mjekun. Njoftimet shfaqen vetëm te Njoftimet në aplikacion."
              actionLabel="Lejo njoftimet"
              onAction={() => void allowNow()} />
          ) : null}
          {permission.status === 'denied' && !canAskForAlerts(permission) ? (
            <Notice tone="warn"
              text={web
                ? 'Shfletuesi i ka bllokuar njoftimet. Njoftimet shfaqen vetëm te Njoftimet në aplikacion. Për t’i marrë edhe jashtë tij, lejoji te cilësimet e faqes (ikona pranë adresës).'
                : 'Telefoni i ka bllokuar njoftimet për Mjekun. Njoftimet shfaqen vetëm te Njoftimet në aplikacion. Për t’i marrë edhe jashtë tij, lejoji te Cilësimet.'}
              actionLabel={web ? undefined : 'Hap Cilësimet'}
              onAction={web ? undefined : openAlertSettings} />
          ) : null}
          {permission.status === 'unsupported' ? (
            <Notice tone="info" text="Kjo pajisje nuk i shfaq njoftimet jashtë aplikacionit. I sheh te Njoftimet." />
          ) : null}
        </>
      ) : null}
      {failed ? <Notice tone="error" text="Nuk u ruajt. Provo përsëri." /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space[12] },
  radius: { gap: space[8] },
});
