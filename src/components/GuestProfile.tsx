// The profile tab of a guest: sign in, register, or the entry for pharmacy, doctor and admin accounts.
import { StyleSheet, Text } from 'react-native';

import { TopTitle } from '@/components/nav';
import { openLogin, openRegister, openStaffEntry } from '@/auth/gate';
import { Body, Button, Card, Icon, Muted, Screen, SectionTitle } from '@/components/ui';
import { makeStyles, space, sys, type, useColors } from '@/theme';

export function GuestProfile() {
  const c = useColors();
  const st = useStyles();

  return (
    <Screen large>
      <TopTitle title="Profili" />
      <Card style={st.account}>
        <SectionTitle>Po shfleton si mysafir</SectionTitle>
        <Body>Hyr ose krijo llogari për të rezervuar barna, për të caktuar termine dhe për të marrë njoftime.</Body>
        <Button label="Hyr me email" variant="green" onPress={() => openLogin()} />
        <Button label="Krijo llogari" variant="ghost" onPress={openRegister} />
      </Card>

      <Card onPress={openStaffEntry} accessibilityLabel="Barnatore, mjek apo admin? Hyr këtu" style={st.staff}>
        <Icon ios="briefcase.fill" md="work" size={24} color={c.ink} />
        <Text style={st.staffText} maxFontSizeMultiplier={1.4}>Barnatore, mjek apo admin? Hyr këtu</Text>
        <Icon ios="chevron.right" md="chevron_right" color={c.muted} size={20} />
      </Card>

      <Muted style={st.note}>Të dhënat janë demo dhe rikthehen kur rihapet aplikacioni.</Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    account: { gap: space[12] },
    staff: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
    staffText: { ...type.body, flex: 1, flexShrink: 1, ...sys.bold, color: c.ink },
    note: { textAlign: 'center' },
  }),
);
