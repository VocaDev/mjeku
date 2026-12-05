import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth, useUser } from '@/auth/AuthContext';
import { Button, Card, Eyebrow, Icon, Muted, Screen } from '@/components/ui';
import { ROLE_LABEL } from '@/data/api';
import { f, makeStyles, roleColor, useColors } from '@/theme';

export function ProfileScreen({ children }: { children?: ReactNode }) {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const { signOut } = useAuth();

  const leave = async () => {
    await signOut();
    // Staff are moved by the route guards. The patient area stays open to guests, so go to its home ourselves.
    if (user.role === 'patient') router.navigate('/patient');
  };

  return (
    <Screen>
      <Card style={st.row}>
        <View style={[st.avatar, { backgroundColor: roleColor(c, user.role) }]}>
          <Text style={[st.initial, { color: c.paper }]}>{user.name.replace(/^(Dr\.|Farm\.)\s*/, '')[0]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.name}>{user.name}</Text>
          <Muted>{user.email}</Muted>
          <Eyebrow color={roleColor(c, user.role)}>{ROLE_LABEL[user.role]}</Eyebrow>
        </View>
      </Card>

      {children}

      <Button
        label="Dil nga llogaria"
        variant="danger"
        onPress={() => void leave()}
        icon={<Icon ios="rectangle.portrait.and.arrow.right" md="logout" color={c.red} size={20} />}
      />
      <Muted style={{ textAlign: 'center', fontSize: 13 }}>
        Llogari test · të dhënat janë demo dhe rikthehen kur rihapet aplikacioni
      </Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatar: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    initial: { fontFamily: f.display, fontSize: 28 },
    name: { fontFamily: f.bodyBold, fontSize: 19, color: c.ink },
  }),
);
