import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/Field';
import { closePharmacyScreen, usePharmacyWork } from '@/components/PharmacyActions';
import { hoursText, parseHours, shiftTime, type OpeningHours } from '@/components/pharmacy/logic';
import { showToast } from '@/components/Toast';
import { Button, ErrorState, Group, Icon, LoadingRows, Meta, Notice, Row, Screen, Section, SwitchRow } from '@/components/ui';
import { Pressable } from '@/components/ui/press';
import { getPharmacy, updatePharmacyContact, validPhone, type Pharmacy } from '@/data/api';
import { minutesLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useMutation, useQuery } from '@/lib/useApi';
import { radius, touch, type, useColors } from '@/theme';

export default function PharmacyContact() {
  const { phId } = usePharmacyWork();
  const { data, error, retry } = useQuery(() => getPharmacy(phId), [phId]);
  return (
    <Screen avoidKeyboard>
      {data ? <ContactForm pharmacy={data} /> : error || data === null ? <ErrorState onRetry={() => void retry()} /> : <LoadingRows count={3} />}
    </Screen>
  );
}

/** The hours are picked, never typed: the app and the database read them only as "08:00–22:00" or "24 orë". */
function ContactForm({ pharmacy }: { pharmacy: Pharmacy }) {
  const known = parseHours(pharmacy.hours);
  const [phone, setPhone] = useState(pharmacy.phone);
  const [hours, setHours] = useState<OpeningHours>(known ?? { allDay: false, from: 8 * 60, to: 20 * 60 });
  const [checked, setChecked] = useState(false);
  const saving = useMutation(updatePharmacyContact);
  const text = hoursText(hours);
  const badPhone = !phone.trim() || !validPhone(phone);
  const sameTime = !hours.allDay && hours.from === hours.to;

  const save = async () => {
    setChecked(true);
    if (badPhone || sameTime || saving.pending) return;
    const result = await saving.run(pharmacy.id, { phone: phone.trim(), hours: text });
    if (!result.ok) {
      haptic.error();
      return;
    }
    haptic.success();
    closePharmacyScreen('/pharmacy');
    showToast({ message: 'Telefoni dhe orari u ruajtën' });
  };

  return (
    <>
      <Field label="Telefoni" value={phone} onChangeText={setPhone} keyboardType="phone-pad" inputMode="tel" autoComplete="tel" maxLength={40}
        error={checked && badPhone ? 'Shkruaj një numër telefoni, p.sh. 028 000 101.' : undefined} />
      <Section title="Orari" right={<Meta>{text}</Meta>}>
        <Group>
          <SwitchRow title="Hapur 24 orë" value={hours.allDay} onChange={(allDay) => setHours((was) => ({ ...was, allDay }))} />
          {hours.allDay ? null : (
            <>
              <TimeRow label="Hapet" value={hours.from} onChange={(from) => setHours((was) => ({ ...was, from }))} />
              <TimeRow label="Mbyllet" value={hours.to} note={hours.to < hours.from ? 'ditën tjetër' : undefined}
                onChange={(to) => setHours((was) => ({ ...was, to }))} />
            </>
          )}
        </Group>
        {!known && pharmacy.hours ? <Notice tone="info" text={`Deri tani ishte shkruar: ${pharmacy.hours}`} /> : null}
        {sameTime ? <Notice tone="warn" text="Hapet dhe mbyllet në të njëjtën orë. Ndryshoje njërën, ose zgjidh 24 orë." /> : null}
      </Section>
      {saving.failure ? <Notice tone="error" text={`Nuk u ruajt. ${saving.failure.message}`} /> : null}
      <View style={styles.save}>
        <Button label="Ruaj telefonin dhe orarin" variant="green" busy={saving.pending} disabled={sameTime} onPress={() => void save()} />
      </View>
    </>
  );
}

/** − 08:00 +, half an hour at a time. */
function TimeRow({ label, value, note, onChange }: { label: string; value: number; note?: string; onChange: (next: number) => void }) {
  const c = useColors();
  const step = (direction: 1 | -1) => () => {
    haptic.tick();
    onChange(shiftTime(value, direction));
  };
  const button = (direction: 1 | -1) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${direction > 0 ? 'më vonë' : 'më herët'}`} onPress={step(direction)}
      style={({ pressed }) => [styles.step, pressed && { opacity: 0.6 }]}>
      <Icon ios={direction > 0 ? 'plus' : 'minus'} md={direction > 0 ? 'add' : 'remove'} size={20} />
    </Pressable>
  );
  return (
    <Row title={label} meta={note} action={(
      <View style={[styles.stepper, { backgroundColor: c.raised }]}>
        {button(-1)}
        <Text maxFontSizeMultiplier={1.4} accessibilityLiveRegion="polite" style={[type.number, styles.time, { color: c.ink }]}>{minutesLabel(value)}</Text>
        {button(1)}
      </View>
    )} />
  );
}

const styles = StyleSheet.create({
  save: { marginTop: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
  step: { minWidth: touch.row, minHeight: touch.row, alignItems: 'center', justifyContent: 'center' },
  time: { minWidth: 62, textAlign: 'center' },
});
