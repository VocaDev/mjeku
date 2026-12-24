import { router } from 'expo-router';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useFinishSignIn } from '@/auth/gate';
import { AccountScreen, backToPatient } from '@/components/Field';
import { Button, Card, Icon, Muted, Notice, Title } from '@/components/ui';
import { getDemoAccount, type Role } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { makeStyles, radius, space, touch, type, useColors } from '@/theme';

const ROLES: { role: Role; title: string; label: string; text: string; ios: SFSymbol; md: AndroidSymbol }[] = [
  {
    role: 'pharmacy',
    title: 'Barnatore',
    label: 'Jam barnatore',
    text: 'Përgjigju kërkesave për barna, menaxho rezervimet dhe stokun.',
    ios: 'storefront',
    md: 'storefront',
  },
  {
    role: 'doctor',
    title: 'Mjek',
    label: 'Jam mjek',
    text: 'Shih terminet e ditës dhe menaxho pacientët që vijnë.',
    ios: 'stethoscope',
    md: 'stethoscope',
  },
  {
    role: 'admin',
    title: 'Admin',
    label: 'Jam admin',
    text: 'Verifiko licencat dhe përditëso katalogun e barnave.',
    ios: 'checkmark.shield.fill',
    md: 'admin_panel_settings',
  },
  {
    role: 'patient',
    title: 'Pacient (llogari test)',
    label: 'Jam pacient',
    text: 'Provo kërkimin e barnave, rezervimet dhe terminet.',
    ios: 'person.fill',
    md: 'person',
  },
];

const QUICK_LOGIN = process.env.EXPO_PUBLIC_QUICK_LOGIN !== 'false';

export default function Staff() {
  const c = useColors();
  const st = useStyles();
  const { signIn } = useAuth();
  const finishSignIn = useFinishSignIn();
  const opening = useRef(false);
  const [failedRole, setFailedRole] = useState<Role>();

  const open = async (role: Role) => {
    if (!QUICK_LOGIN) {
      router.push({ pathname: '/login', params: { role } });
      return;
    }
    if (opening.current) return;
    opening.current = true;
    setFailedRole(undefined);
    try {
      const account = await getDemoAccount(role);
      const res = await signIn({ email: account.email, password: account.password, role });
      if (!res.ok) {
        haptic.error();
        setFailedRole(role);
        return;
      }
      haptic.success();
      finishSignIn(res.user);
    } catch {
      haptic.error();
      setFailedRole(role);
    } finally {
      opening.current = false;
    }
  };

  const badges = {
    pharmacy: { background: c.greenSoft, foreground: c.greenText },
    doctor: { background: c.blueSoft, foreground: c.blueText },
    admin: { background: c.amberSoft, foreground: c.amberText },
    patient: { background: c.card2, foreground: c.ink },
  };

  return (
    <AccountScreen back={backToPatient} brand>
      <Title>Hyrja për stafin</Title>
      {failedRole ? (
        <Notice
          tone="error"
          text="Hyrja me llogarinë test dështoi. Provo përsëri."
          actionLabel="Provo përsëri"
          onAction={() => void open(failedRole)}
        />
      ) : null}

      {ROLES.map((role) => (
        <Card key={role.role} onPress={() => void open(role.role)} accessibilityLabel={role.label} style={st.roleCard}>
          <View style={[st.roleIcon, { backgroundColor: badges[role.role].background }]}>
            <Icon ios={role.ios} md={role.md} color={badges[role.role].foreground} size={24} />
          </View>
          <View style={st.roleCopy}>
            <Text style={st.roleTitle}>{role.title}</Text>
            <Muted>{role.text}</Muted>
          </View>
          <Icon ios="chevron.right" md="chevron_right" color={c.muted} size={20} />
        </Card>
      ))}

      <View style={st.links}>
        <Button label="Hyr me email" variant="ghost" small onPress={() => router.push('/login')} />
        <Button
          label="Krijo llogari për stafin"
          variant="link"
          small
          onPress={() => router.push({ pathname: '/register', params: { role: 'pharmacy' } })}
        />
      </View>

      <Muted>
        {QUICK_LOGIN
          ? 'Zhvillim: prek një rol për të hyrë me llogarinë test. Të dhënat janë demo.'
          : 'Prototip. Të dhënat janë demo.'}
      </Muted>
    </AccountScreen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    roleCard: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
    roleIcon: {
      width: touch.min,
      height: touch.min,
      borderRadius: radius.button, borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
    },
    roleCopy: { flex: 1, gap: space[4] },
    roleTitle: { ...type.section, color: c.ink },
    links: { gap: space[12] },
  }),
);
