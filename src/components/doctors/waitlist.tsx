import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin } from '@/auth/gate';
import { Button, Icon, Notice } from '@/components/ui';
import { isOnWaitlist, joinWaitlist, leaveWaitlist } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';

/** Lets a patient wait for a slot. Shown when the doctor has none (`full`), or while the patient is on the list. */
export function Waitlist({ doctorId, full }: { doctorId: string; full: boolean }) {
  const patient = usePatient();
  const patientId = patient?.id;
  const { data: joined, refresh } = useQuery(
    () => patientId ? isOnWaitlist(doctorId, patientId) : Promise.resolve(false), [doctorId, patientId],
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);

  if (joined === undefined || (!joined && !full)) return null;

  async function change(write: typeof joinWaitlist) {
    if (!patientId) return openLogin('waitlist');
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    try {
      if (await write(doctorId, patientId) !== 'ok') throw new Error('refused');
      await refresh();
      haptic.success();
    } catch {
      haptic.error();
      setFailed(true);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.box}>
      {joined ? (
        <>
          <Notice tone="info" text="Je në listën e pritjes. Të njoftojmë kur lirohet një orë; e merr ai që e cakton i pari. Vlen 30 ditë." />
          <Button label="Hiqmë nga lista" variant="link" small disabled={busy} onPress={() => void change(leaveWaitlist)} />
        </>
      ) : (
        <Button label="Më njofto kur lirohet një orë" variant="ghost" disabled={busy}
          icon={<Icon ios="bell" md="notifications" size={20} />} onPress={() => void change(joinWaitlist)} />
      )}
      {failed ? <Notice tone="error" text="Ndryshimi nuk u ruajt. Provo përsëri." /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: 8 } });
