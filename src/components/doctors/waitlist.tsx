import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin } from '@/auth/gate';
import { Button, Meta, Notice, NowBlock, Section } from '@/components/ui';
import { isOnWaitlist, joinWaitlist, leaveWaitlist } from '@/data/api';
import { attempt } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { space } from '@/theme';

/**
 * Waiting for a slot. A doctor with none free (`full`) gets the block of the screen: "Më njofto", or the phone. Once on the
 * list there is nothing to do, so it is a quiet section, also when a slot is free again.
 */
export function Waitlist({ doctorId, full, onCall }: { doctorId: string; full: boolean; onCall: () => void }) {
  const patientId = usePatient()?.id;
  const { data: joined, refresh } = useQuery(
    () => patientId ? isOnWaitlist(doctorId, patientId) : Promise.resolve(false), [doctorId, patientId],
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();

  if (joined === undefined || (!joined && !full)) return null;

  async function change(write: typeof joinWaitlist) {
    if (!patientId) return openLogin('waitlist');
    if (busy) return;
    setBusy(true);
    setFailed(undefined);
    const result = await attempt(() => write(doctorId, patientId));
    if (result.ok) {
      await refresh();
      haptic.success();
    } else {
      haptic.error();
      setFailed(result.message);
    }
    setBusy(false);
  }

  const problem = failed ? <Notice tone="error" text={failed} /> : null;
  if (!joined) {
    return (
      <NowBlock tone="blue" title="Këtë javë s'ka orë të lirë" lines={['Të njoftojmë sapo të lirohet një.']}
        action={{ label: 'Më njofto', busy, onPress: () => void change(joinWaitlist) }}
        secondary={{ label: 'Telefono', icon: { ios: 'phone', md: 'call' }, onPress: onCall }}>
        {problem}
      </NowBlock>
    );
  }
  return (
    <Section title="Je në listën e pritjes">
      <Meta>Të njoftojmë kur lirohet një orë. E merr ai që e cakton i pari. Vlen 30 ditë.</Meta>
      {problem}
      <View style={styles.actions}>
        {full ? <Button label="Telefono" variant="soft" tone="blue" size="small" icon={{ ios: 'phone', md: 'call' }} onPress={onCall} /> : null}
        <Button label="Hiqmë nga lista" variant="text" tone="neutral" size="small" busy={busy} onPress={() => void change(leaveWaitlist)} />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[16], marginTop: space[8] },
});
