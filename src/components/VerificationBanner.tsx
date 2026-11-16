import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import type { VerificationStatus } from '@/data/api';
import { f, makeStyles, useColors } from '@/theme';

/**
 * Shown on a pharmacy's or doctor's screens until the admin has approved the licence (MVP 9).
 * Nothing for a verified profile.
 */
export function VerificationBanner({
  status,
  note,
  who,
}: {
  status: VerificationStatus | undefined;
  note?: string;
  who: 'pharmacy' | 'doctor';
}) {
  const c = useColors();
  const st = useStyles();
  if (!status || status === 'verified') return null;
  const rejected = status === 'rejected';
  return (
    <View style={[st.box, { backgroundColor: rejected ? c.redSoft : c.amberSoft }]} accessibilityRole="alert">
      <Icon
        ios={rejected ? 'xmark.octagon.fill' : 'hourglass'}
        md={rejected ? 'cancel' : 'hourglass_top'}
        color={rejected ? c.red : c.ink}
        size={24}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.title}>{rejected ? 'Verifikimi u refuzua' : 'Në verifikim'}</Text>
        <Text style={st.text}>
          {rejected
            ? `${note ? `${note}. ` : ''}Profili nuk shfaqet te pacientët.`
            : who === 'pharmacy'
              ? 'Admini po e kontrollon licencën. Barnatorja shfaqet te pacientët sapo të miratohet, zakonisht brenda një dite pune.'
              : 'Admini po e kontrollon licencën. Profili yt shfaqet te pacientët sapo të miratohet, zakonisht brenda një dite pune.'}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    box: { flexDirection: 'row', gap: 12, borderRadius: 14, padding: 14, alignItems: 'flex-start' },
    title: { fontFamily: f.bodyBold, fontSize: 16, color: c.ink },
    text: { fontFamily: f.body, fontSize: 15, lineHeight: 21, color: c.ink },
  }),
);
