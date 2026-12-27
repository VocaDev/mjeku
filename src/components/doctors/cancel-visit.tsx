import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/Field';
import { showToast } from '@/components/Toast';
import { Body, Button, Notice } from '@/components/ui';
import { cancelAppointmentByDoctor, type Appointment } from '@/data/api';
import { haptic } from '@/lib/haptics';

/** The doctor cancels an upcoming appointment: a button that opens the reason and the confirmation. */
export function CancelVisit({ appointment, onChanged }: { appointment: Appointment; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sending = useRef(false);

  if (!open) {
    return <Button label="Anulo terminin" variant="danger" small onPress={() => { haptic.warning(); setOpen(true); }} />;
  }

  async function send() {
    if (sending.current) return;
    if (!reason.trim()) {
      setMissing(true);
      return;
    }
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      if (await cancelAppointmentByDoctor(appointment.id, reason.trim()) === 'ok') {
        haptic.success();
        showToast({ message: appointment.patientName + ' · Termini u anulua' });
      } else {
        haptic.error();
        setError('Termini ka ndryshuar ose ka nisur, prandaj nuk u anulua.');
      }
      await onChanged();
    } catch {
      haptic.error();
      setError('Termini nuk u anulua. Kontrollo lidhjen dhe provo përsëri.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Body>Ta anulosh terminin? Ora lirohet dhe pacienti e merr arsyen si njoftim.</Body>
      <Field label="Arsyeja për pacientin" placeholder="P.sh. mungoj për urgjencë" value={reason} maxLength={120}
        editable={!busy} error={missing ? 'Shkruaj një arsye të shkurtër.' : undefined}
        onChangeText={(text) => { setReason(text); setMissing(false); }} />
      {error ? <Notice tone="error" text={error} /> : null}
      <View style={styles.actions}>
        <Button label="Po, anuloje" variant="danger" small style={styles.action} disabled={busy} onPress={() => void send()} />
        <Button label="Jo" variant="ghost" small style={styles.action} disabled={busy} onPress={() => { setOpen(false); setError(''); setMissing(false); }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: { flexBasis: 104, flexGrow: 1 },
});
