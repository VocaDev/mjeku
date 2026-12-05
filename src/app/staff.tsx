// The role picker with the test accounts: the way in for pharmacy, doctor and admin accounts. Guests reach it from
// their profile tab ("Barnatore, mjek apo admin? Hyr këtu").
import { router } from 'expo-router';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useFinishSignIn } from '@/auth/gate';
import { Body, Button, Card, Icon, Muted, Screen } from '@/components/ui';
import { getDemoAccount, type Role } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { f, makeStyles, roleColor, useColors } from '@/theme';

const ROLES: { role: Role; title: string; text: string; ios: SFSymbol; md: AndroidSymbol }[] = [
  {
    role: 'patient',
    title: 'Jam pacient',
    text: 'Gjej barin në barnatoret afër, rezervoje dhe cakto termin te mjeku.',
    ios: 'person.fill',
    md: 'person',
  },
  {
    role: 'pharmacy',
    title: 'Jam barnatore',
    text: 'Përgjigju kërkesave për barna, menaxho rezervimet dhe stokun.',
    ios: 'cross.case.fill',
    md: 'local_pharmacy',
  },
  {
    role: 'doctor',
    title: 'Jam mjek',
    text: 'Shih terminet e ditës dhe menaxho pacientët që vijnë.',
    ios: 'stethoscope',
    md: 'stethoscope',
  },
  {
    role: 'admin',
    title: 'Jam admin',
    text: 'Verifiko licencat e barnatoreve dhe të mjekëve dhe mbaj katalogun e barnave.',
    ios: 'checkmark.shield.fill',
    md: 'admin_panel_settings',
  },
];

// While we develop, tapping a role signs in straight away as its test account.
// Set EXPO_PUBLIC_QUICK_LOGIN=false in .env.local to use the email + password screen instead.
const QUICK_LOGIN = process.env.EXPO_PUBLIC_QUICK_LOGIN !== 'false';

export default function RoleChooser() {
  const c = useColors();
  const st = useStyles();
  const { signIn } = useAuth();
  const finishSignIn = useFinishSignIn();

  const open = async (role: Role) => {
    if (QUICK_LOGIN) {
      const account = await getDemoAccount(role);
      const res = await signIn({ email: account.email, password: account.password, role });
      if (res.ok) {
        haptic.success();
        finishSignIn(res.user);
      }
      return;
    }
    router.push({ pathname: '/login', params: { role } });
  };

  return (
    <Screen>
      <View style={st.brand}>
        <Text style={st.word} maxFontSizeMultiplier={1.2}>
          Mjeku
        </Text>
        <View style={st.dot} />
      </View>
      <Body style={{ fontSize: 20, lineHeight: 27 }}>Gjej barin, barnatoren dhe mjekun afër teje.</Body>

      <Text style={st.ask}>Si do të hysh?</Text>

      {ROLES.map((r) => (
        <Card
          key={r.role}
          onPress={() => void open(r.role)}
          accessibilityLabel={r.title}
          style={st.roleCard}>
          <View style={[st.roleIcon, { backgroundColor: roleColor(c, r.role) }]}>
            <Icon ios={r.ios} md={r.md} color={c.paper} size={24} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={st.roleTitle}>{r.title}</Text>
            <Muted>{r.text}</Muted>
          </View>
          <Icon ios="chevron.right" md="chevron_right" color={c.grey} size={20} />
        </Card>
      ))}

      <View style={st.links}>
        <Button label="Hyr me email" variant="ghost" small style={{ flex: 1 }} onPress={() => router.push('/login')} />
        <Button label="Regjistrohu" variant="ghost" small style={{ flex: 1 }} onPress={() => router.push('/register')} />
      </View>

      <Muted style={{ textAlign: 'center', marginTop: 12, fontSize: 13 }}>
        {QUICK_LOGIN
          ? 'Zhvillim: prek një rol dhe hyn direkt si llogari test · të dhënat janë demo'
          : 'Prototip · të gjitha të dhënat janë demo'}
      </Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    brand: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: 24 },
    word: { fontFamily: f.display, fontSize: 56, lineHeight: 58, color: c.ink, textTransform: 'uppercase' },
    dot: { width: 12, height: 12, borderRadius: 3, backgroundColor: c.green, marginBottom: 12 },
    ask: { fontFamily: f.bodyBold, fontSize: 15, color: c.muted, marginTop: 18 },
    roleCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    roleIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    links: { flexDirection: 'row', gap: 10, marginTop: 6 },
    roleTitle: { fontFamily: f.bodyBold, fontSize: 19, color: c.ink },
  }),
);
