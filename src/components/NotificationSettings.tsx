// The phone's permission for notifications, as one quiet row. It is asked only when the row is tapped.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { Group, Row } from '@/components/ui';
import { alertPermission, askAlertPermission, openAlertSettings, type AlertPermissionState } from '@/lib/alertPush';
import { registerPushDevice } from '@/lib/pushDevice';

/** What the phone allows right now, and a way to set it from what something else already asked. */
export function useAlertPermission() {
  const [permission, setPermission] = useState<AlertPermissionState>();

  const read = useCallback(() => void alertPermission().then(setPermission), []);
  useEffect(() => {
    read();
    // Back from the phone's Settings: read the permission again.
    const subscription = AppState.addEventListener('change', (next) => next === 'active' && read());
    return () => subscription.remove();
  }, [read]);

  return { permission, setPermission };
}

const web = Platform.OS === 'web';

export function PhoneNotificationsRow({ permission, what, onChange }: {
  permission: AlertPermissionState | undefined;
  /** What arrives, e.g. "Kërkesat dhe rezervimet e reja". */
  what: string;
  onChange: (next: AlertPermissionState) => void;
}) {
  const asking = useRef(false);
  const status = permission?.status;
  const blocked = status === 'denied' && !permission?.canAskAgain;
  const canAsk = status === 'undetermined' || (status === 'denied' && !blocked);

  const state =
    status === 'granted' ? `Të lejuara. ${what}.`
    : status === 'unsupported' ? 'Kjo pajisje nuk i shfaq. I sheh te zilja në aplikacion.'
    : blocked
      ? web ? 'Të bllokuara. Lejoji te cilësimet e faqes, pranë adresës.' : 'Të bllokuara. Prek për të hapur cilësimet.'
    : `${what}. Prek për t'i lejuar.`;

  const press = async () => {
    if (blocked) return openAlertSettings();
    if (asking.current) return;
    asking.current = true;
    try {
      const next = await askAlertPermission();
      onChange(next);
      if (next.status === 'granted') await registerPushDevice();
    } finally {
      asking.current = false;
    }
  };

  return (
    <Row
      title="Njoftimet në telefon"
      meta={permission ? state : what}
      chevron={blocked && !web}
      onPress={canAsk || (blocked && !web) ? () => void press() : undefined}
    />
  );
}

/** The row with its own state, for the staff profiles. */
export function PhoneNotifications({ what }: { what: string }) {
  const { permission, setPermission } = useAlertPermission();
  return (
    <Group>
      <PhoneNotificationsRow permission={permission} what={what} onChange={setPermission} />
    </Group>
  );
}
