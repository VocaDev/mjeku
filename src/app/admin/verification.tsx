// Admin: check one registration's licence side by side with the data, then approve or refuse (MVP 14).
// The check against the official register is done by hand; the two ticks record that it was done.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/Field';
import { Button, Card, Chip, Eyebrow, Icon, Muted, Pill, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { approveVerification, getVerification, rejectVerification, type VerificationKind } from '@/data/api';
import { dayLabel, hhmm, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { f, makeStyles, useColors } from '@/theme';

const REASONS = ['Licenca nuk lexohet', 'Nuk përputhet me regjistrin zyrtar', 'Licencë e skaduar', 'Dokument i gabuar'];

const isKind = (k: unknown): k is VerificationKind => k === 'pharmacy' || k === 'doctor';

export default function VerifyLicense() {
  const c = useColors();
  const st = useStyles();
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const kind = isKind(params.kind) ? params.kind : 'pharmacy';
  const id = params.id ?? '';
  const { data: item } = useQuery(() => getVerification(kind, id), [kind, id]);

  const [registry, setRegistry] = useState(false);
  const [address, setAddress] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');

  if (!item) {
    return (
      <Screen>
        <Skeleton lines={4} />
      </Screen>
    );
  }

  const isPharmacy = item.kind === 'pharmacy';
  const registryLabel = isPharmacy ? 'Përputhet me regjistrin e AKPPM-së' : 'Përputhet me regjistrin e Odës së Mjekëve';
  const pending = item.status === 'pending';

  const approve = async () => {
    const res = await approveVerification(item.kind, item.id, { registry, address });
    if (res === 'ok') {
      haptic.success();
      router.back();
    } else {
      haptic.error();
    }
  };

  const reject = async () => {
    const res = await rejectVerification(item.kind, item.id, reason);
    if (res === 'ok') {
      haptic.warning();
      router.back();
    } else {
      haptic.error();
    }
  };

  const check = (label: string, on: boolean, set: (v: boolean) => void) => (
    <Pressable
      onPress={() => {
        haptic.tick();
        set(!on);
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={st.check}>
      <Icon ios={on ? 'checkmark.square.fill' : 'square'} md={on ? 'check_box' : 'check_box_outline_blank'} size={26} color={on ? c.green : c.grey} />
      <Text style={st.checkText}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <Eyebrow color={isPharmacy ? c.green : c.blue}>{isPharmacy ? 'Barnatore' : 'Mjek'}</Eyebrow>
      <Text style={st.name} maxFontSizeMultiplier={1.3}>
        {item.name}
      </Text>
      <Muted>{item.subtitle}</Muted>
      <Muted>
        Dorëzuar {timeAgo(item.submittedAt)} · {dayLabel(item.submittedAt)}, {hhmm(item.submittedAt)}
      </Muted>

      <Card style={{ gap: 10 }}>
        <Eyebrow>{isPharmacy ? 'Licencë për barnatore' : 'Licenca e Odës së Mjekëve'}</Eyebrow>
        <View style={st.line}>
          <Muted>Nr. i licencës</Muted>
          <Text style={st.value}>{item.licenseNumber}</Text>
        </View>
        <View style={st.line}>
          <Muted>{isPharmacy ? 'Farmacisti përgjegjës' : 'Mjeku'}</Muted>
          <Text style={st.value}>{item.responsible}</Text>
        </View>
        <View style={st.file}>
          <Icon ios="doc.fill" md="description" size={22} color={c.ink} />
          <Text style={[st.value, { flex: 1 }]} numberOfLines={1}>
            {item.licenseFile}
          </Text>
          <Pill label="U NGARKUA" color={c.green} bg={c.greenSoft} />
        </View>
        <Muted style={{ fontSize: 13 }}>Kontrolli te regjistri zyrtar bëhet me dorë dhe shënohet më poshtë.</Muted>
      </Card>

      {pending ? (
        <>
          <SectionTitle>Kontrolli</SectionTitle>
          {check(registryLabel, registry, setRegistry)}
          {check('Adresa u kontrollua në hartë', address, setAddress)}

          {rejecting ? (
            <Card style={{ gap: 12 }}>
              <Eyebrow color={c.red}>Pse e refuzon?</Eyebrow>
              <Muted>Arsyen e sheh personi te profili i vet.</Muted>
              <View style={st.chips}>
                {REASONS.map((r) => (
                  <Chip key={r} label={r} active={reason === r} color={c.red} onPress={() => setReason(r)} />
                ))}
              </View>
              <Field label="Ose shkruaje vetë" value={reason} onChangeText={setReason} placeholder="Arsyeja" returnKeyType="done" />
              <Button label="Konfirmo refuzimin" variant="danger" disabled={!reason.trim()} onPress={() => void reject()} />
              <Button label="Ndrysho mendje" variant="ghost" small onPress={() => setRejecting(false)} />
            </Card>
          ) : (
            <>
              <Button label="Mirato" variant="green" disabled={!registry || !address} onPress={() => void approve()} />
              <Button label="Refuzo" variant="danger" onPress={() => setRejecting(true)} />
              {!registry || !address ? <Muted style={{ textAlign: 'center' }}>Shëno të dy kontrollet para se ta miratosh.</Muted> : null}
            </>
          )}
        </>
      ) : (
        <Card style={{ gap: 6 }}>
          <Pill
            label={item.status === 'verified' ? 'MIRATUAR' : 'REFUZUAR'}
            color={item.status === 'verified' ? c.green : c.red}
            bg={item.status === 'verified' ? c.greenSoft : c.redSoft}
          />
          {item.decidedAt ? (
            <Muted>
              {dayLabel(item.decidedAt)}, {hhmm(item.decidedAt)}
            </Muted>
          ) : null}
          {item.note ? <Text style={st.value}>Arsyeja: {item.note}</Text> : null}
        </Card>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    name: { fontFamily: f.display, fontSize: 32, lineHeight: 36, color: c.ink, textTransform: 'uppercase' },
    line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' },
    value: { fontFamily: f.bodyBold, fontSize: 16, color: c.ink, flexShrink: 1, textAlign: 'right' },
    file: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: c.paper,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.line,
      padding: 12,
    },
    check: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 52,
      backgroundColor: c.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.line,
      paddingHorizontal: 14,
    },
    checkText: { fontFamily: f.bodyBold, fontSize: 16, color: c.ink, flex: 1 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  }),
);
