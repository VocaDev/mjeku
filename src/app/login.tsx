import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { GATE_REASONS, useFinishSignIn, type GateReason } from '@/auth/gate';
import { Button, Card, Eyebrow, Muted, Screen, Title } from '@/components/ui';
import { ROLE_LABEL, getDemoAccount, looksLikeEmail, type Role } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { f, makeStyles, roleColor, useColors } from '@/theme';

const isRole = (r: unknown): r is Role => r === 'patient' || r === 'pharmacy' || r === 'doctor' || r === 'admin';

// Every role signs in with email + password (docs/PROPOZIMI-001.md, section 2).
export default function Login() {
  const c = useColors();
  const st = useStyles();
  const { signIn } = useAuth();
  const finishSignIn = useFinishSignIn();
  const params = useLocalSearchParams<{ role?: string; reason?: string }>();
  // Without a role ("Hyr" on the guest profile, or after a gated action) any account can sign in.
  const role: Role | undefined = isRole(params.role) ? params.role : undefined;
  // Set when a guest tried something that needs an account (see gate.ts). Those are patient actions.
  const reason =
    params.reason && Object.prototype.hasOwnProperty.call(GATE_REASONS, params.reason)
      ? GATE_REASONS[params.reason as GateReason]
      : null;
  const testRole = role ?? (reason ? 'patient' : undefined);
  const { data: test } = useQuery(async () => (testRole ? getDemoAccount(testRole) : null), [testRole]);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const res = await signIn({ email, password, role });
    if (!res.ok) {
      haptic.error();
      setError('Email-i ose fjalëkalimi nuk është i saktë.');
      return;
    }
    setError(null);
    haptic.success();
    finishSignIn(res.user);
  };

  const ready = looksLikeEmail(email) && password.length > 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Eyebrow color={roleColor(c, role ?? 'patient')}>{role ? ROLE_LABEL[role] : 'Llogaria'}</Eyebrow>
        <Title>{reason ?? 'Hyr me email'}</Title>
        <Muted>Hyr me email-in dhe fjalëkalimin e llogarisë sate.</Muted>

        <TextInput
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            setError(null);
          }}
          placeholder="emri@shembull.com"
          placeholderTextColor={c.grey}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          autoFocus
          style={[st.input, error && { borderColor: c.red }]}
          accessibilityLabel="Email-i"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />

        <TextInput
          ref={passwordRef}
          value={password}
          onChangeText={(t) => {
            setPassword(t);
            setError(null);
          }}
          placeholder="Fjalëkalimi"
          placeholderTextColor={c.grey}
          secureTextEntry
          textContentType="password"
          autoComplete="password"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          style={[st.input, error && { borderColor: c.red }]}
          accessibilityLabel="Fjalëkalimi"
          onSubmitEditing={() => void submit()}
        />

        {error ? <Text style={st.error}>{error}</Text> : null}

        <Button label="Hyr" onPress={() => void submit()} disabled={!ready} />

        <Button label="Kam harruar fjalëkalimin" variant="ghost" small onPress={() => router.push('/forgot')} />
        {role !== 'admin' ? (
          <Button
            label="Nuk ke llogari? Regjistrohu"
            variant="ghost"
            small
            onPress={() => router.push({ pathname: '/register', params: role ? { role } : {} })}
          />
        ) : null}

        {test ? (
          <Card style={st.testCard}>
            <Eyebrow>Llogari test</Eyebrow>
            <Text style={st.testLine}>
              {test.name} · {test.email} · fjalëkalimi {test.password}
            </Text>
            <Button
              label="Plotëso llogarinë test"
              variant="ghost"
              small
              onPress={() => {
                setEmail(test.email);
                setPassword(test.password);
                setError(null);
              }}
            />
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    input: {
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderColor: c.line,
      borderRadius: 14,
      paddingHorizontal: 16,
      minHeight: 60,
      fontFamily: f.bodyBold,
      fontSize: 19,
      color: c.ink,
    },
    error: { fontFamily: f.body, fontSize: 15, color: c.red },
    testCard: { backgroundColor: c.amberSoft, borderColor: c.amberSoft, marginTop: 18 },
    testLine: { fontFamily: f.body, fontSize: 16, color: c.ink },
  }),
);
