// The profile tab of a guest: sign in, register, or the entry for pharmacy, doctor and admin accounts.
import { StyleSheet, Text } from 'react-native';

import { openLogin, openRegister, openStaffEntry } from '@/auth/gate';
import { Button, Card, Icon, Muted, Screen } from '@/components/ui';
import { f, makeStyles, useColors } from '@/theme';

export function GuestProfile() {
  const c = useColors();
  const st = useStyles();

  return (
    <Screen>
      <Card style={{ gap: 12 }}>
        <Text style={st.title}>Po shfleton si mysafir</Text>
        <Muted>Hyr ose krijo llogari për të rezervuar barna, për të caktuar termine dhe për të marrë njoftime.</Muted>
        <Button label="Hyr" onPress={() => openLogin()} />
        <Button label="Regjistrohu" variant="ghost" onPress={openRegister} />
      </Card>

      <Card onPress={openStaffEntry} accessibilityLabel="Barnatore, mjek apo admin? Hyr këtu" style={st.staff}>
        <Icon ios="briefcase.fill" md="work" size={24} color={c.ink} />
        <Text style={st.staffText}>Barnatore, mjek apo admin? Hyr këtu</Text>
        <Icon ios="chevron.right" md="chevron_right" color={c.grey} size={20} />
      </Card>

      <Muted style={{ textAlign: 'center', fontSize: 13 }}>Të dhënat janë demo dhe rikthehen kur rihapet aplikacioni</Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    title: { fontFamily: f.bodyBold, fontSize: 19, color: c.ink },
    staff: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    staffText: { flex: 1, fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
  }),
);
