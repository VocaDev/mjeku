import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/Field';
import { showToast } from '@/components/Toast';
import { Body, Button, ButtonPair, Notice } from '@/components/ui';
import { cancelAppointmentByDoctor, type Appointment } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useMutation } from '@/lib/useApi';
import { space } from '@/theme';

/** The doctor cancels an upcoming visit: a button that folds out the reason and the confirmation. */
export function CancelVisit({ appointment, onCancelled }: { appointment: Appointment; onCancelled: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const cancel = useMutation(cancelAppointmentByDoctor);

  if (!open) {
    return <Button label="Anulo terminin" variant="destructive" style={styles.open} onPress={() => { haptic.warning(); setOpen(true); }} />;
  }

  async function send() {
    if (cancel.pending) return;
    if (!reason.trim()) return setMissing(true);
    setError('');
    const result = await cancel.run(appointment.id, reason.trim());
    if (result.ok) {
      haptic.success();
      showToast({ message: `Termini u anulua. ${appointment.bookedBy ?? appointment.patientName} u njoftua.` });
      return onCancelled();
    }
    haptic.error();
    setError(result.code === 'not-allowed' ? 'Termini ka ndryshuar ose ka nisur, prandaj nuk u anulua.' : result.message);
  }

  return (
    <View style={styles.form}>
      <Body>Ora lirohet dhe pacienti e merr arsyen si njoftim.</Body>
      <Field label="Arsyeja për pacientin" placeholder="P.sh. mungoj për urgjencë" value={reason} maxLength={120} autoFocus
        editable={!cancel.pending} error={missing ? 'Shkruaj një arsye të shkurtër.' : undefined}
        onChangeText={(text) => { setReason(text); setMissing(false); }} />
      {error ? <Notice tone="error" text={error} /> : null}
      <ButtonPair>
        <Button label="Anulo terminin" variant="destructive" busy={cancel.pending} onPress={() => void send()} />
        <Button label="Mos e anulo" variant="tonal" disabled={cancel.pending} onPress={() => { setOpen(false); setError(''); setMissing(false); }} />
      </ButtonPair>
    </View>
  );
}

const styles = StyleSheet.create({
  open: { alignSelf: 'center', marginTop: space[24] },
  form: { gap: space[16], marginTop: space[24] },
});
