import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TopTitle } from '@/components/nav';
import { useAuth, useUser } from '@/auth/AuthContext';
import { flushToasts } from '@/components/Toast';
import { Button, Card, Icon, Muted, Notice, Pill, Screen } from '@/components/ui';
import { ROLE_LABEL } from '@/data/api';
import { makeStyles, space, sys, type, useColors } from '@/theme';

export function ProfileScreen({ children }: { children?: ReactNode }) {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const { signOut } = useAuth();
  const signingOut = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const roleTone = {
    patient: { bg: c.greenSoft, color: c.greenText },
    pharmacy: { bg: c.greenSoft, color: c.greenText },
    doctor: { bg: c.blueSoft, color: c.blueText },
    admin: { bg: c.amberSoft, color: c.amberText },
  }[user.role];

  const leave = async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    setBusy(true);
    setFailed(false);
    try {
      // An action still waiting out its "Zhbëj" window is written now, while the person is still signed in.
      flushToasts();
      await signOut();
      if (user.role === 'patient') router.navigate('/patient');
    } catch {
      setFailed(true);
    } finally {
      signingOut.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen large>
      <TopTitle title="Profili" />
      <Card style={st.row}>
        <View aria-hidden style={[st.avatar, { backgroundColor: roleTone.bg }]}>
          <Text style={[st.initial, { color: roleTone.color }]}>{user.name.replace(/^(Dr\.|Farm\.)\s*/, '')[0]}</Text>
        </View>
        <View style={st.details}>
          <Text style={st.name} maxFontSizeMultiplier={1.4}>{user.name}</Text>
          <Muted>{user.email}</Muted>
          <Pill label={ROLE_LABEL[user.role]} {...roleTone} />
        </View>
      </Card>

      {children}

      {failed ? <Notice tone="error" text="Nuk u bë dalja nga llogaria. Provo përsëri." /> : null}
      <Button
        label="Dil nga llogaria"
        variant="danger"
        disabled={busy}
        onPress={() => void leave()}
        icon={<Icon ios="rectangle.portrait.and.arrow.right" md="logout" color={c.red} size={20} />}
      />
      {user.role !== 'admin' ? (
        <Button label="Fshije llogarinë" variant="link" small disabled={busy} style={st.remove}
          onPress={() => router.push('/delete-account')} />
      ) : null}
      <Muted style={st.note}>
        Të dhënat janë demo dhe rikthehen kur rihapet aplikacioni.
      </Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
    avatar: { minWidth: 56, minHeight: 56, padding: space[8], borderRadius: 16, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
    details: { flex: 1, flexShrink: 1, gap: space[4] },
    initial: { ...sys.heavy, fontSize: 28 },
    name: { ...type.section, color: c.ink },
    note: { textAlign: 'center' },
    remove: { alignSelf: 'center' },
  }),
);
