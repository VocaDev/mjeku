import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import type { VerificationStatus } from '@/data/api';
import { makeStyles, radius, space, sys, type, useColors } from '@/theme';

export function VerificationBanner({
  status,
  note,
  who,
  beforeRegistration,
}: {
  status: VerificationStatus | undefined;
  note?: string;
  who: 'pharmacy' | 'doctor';
  beforeRegistration?: boolean;
}) {
  const c = useColors();
  const st = useStyles();
  if (!status || status === 'verified') return null;

  const suspended = status === 'suspended';
  const rejected = status === 'rejected' || suspended;
  const color = rejected ? c.red : c.amberText;
  const profile = who === 'pharmacy' ? 'Barnatorja' : 'Profili yt';
  const next = beforeRegistration
    ? 'Pas regjistrimit, admini kontrollon licencën.'
    : 'Admini po kontrollon licencën.';

  return (
    <View style={[st.box, { backgroundColor: rejected ? c.redSoft : c.amberSoft }]} accessibilityRole="alert">
      <Icon
        ios={rejected ? 'xmark.octagon.fill' : 'hourglass'}
        md={rejected ? 'cancel' : 'hourglass_top'}
        color={color}
        size={24}
      />
      <View style={st.copy}>
        <Text style={[st.title, { color }]}>{suspended ? 'Profili u pezullua' : rejected ? 'Verifikimi u refuzua' : 'Në verifikim'}</Text>
        {rejected && note ? <Text style={st.text}>{note}</Text> : null}
        <Text style={st.text}>
          {rejected
            ? `${profile} nuk shfaqet te pacientët. Kontakto adminin për hapat e radhës.`
            : `${next} ${profile} shfaqet te pacientët sapo të miratohet licenca.`}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    box: { flexDirection: 'row', gap: space[12], borderRadius: radius.card, borderCurve: 'continuous', padding: space[16], alignItems: 'flex-start' },
    copy: { flex: 1, gap: space[4] },
    title: { ...type.meta, ...sys.bold },
    text: { ...type.meta, color: c.ink },
  }),
);
