import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Button, Card, Eyebrow, Muted, Screen, Title } from '@/components/ui';
import { ROLE_LABEL, TEST_PASSWORD, TEST_USERS, findTestUser, looksLikeEmail, type Role } from '@/config/test-users';
import { haptic } from '@/lib/haptics';
import { f, makeStyles, roleColor, useColors } from '@/theme';

const isRole = (r: unknown): r is Role => r === 'patient' || r === 'pharmacy' || r === 'doctor';

// Every role signs in with email + password (docs/PROPOZIMI-001.md, section 2).
export default function Login() {
  const c = useColors();
  const st = useStyles();
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ role?: string }>();
  const role: Role = isRole(params.role) ? params.role : 'patient';
  const test = TEST_USERS[role];
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const user = findTestUser(role, email);
    if (!user || password !== TEST_PASSWORD) {
      haptic.error();
      setError('Email-i ose fjalëkalimi nuk është i saktë.');
      return;
    }
    setError(null);
    haptic.success();
    // The route guard in _layout sends the user to their own dashboard.
    signIn(user);
  };

  const ready = looksLikeEmail(email) && password.length > 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Eyebrow color={roleColor(c, role)}>{ROLE_LABEL[role]}</Eyebrow>
        <Title>Hyr me email</Title>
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
          onSubmitEditing={submit}
        />

        {error ? <Text style={st.error}>{error}</Text> : null}

        <Button label="Hyr" onPress={submit} disabled={!ready} />

        <Card style={st.testCard}>
          <Eyebrow>Llogari test</Eyebrow>
          <Text style={st.testLine}>
            {test.name} · {test.email} · fjalëkalimi {TEST_PASSWORD}
          </Text>
          <Button
            label="Plotëso llogarinë test"
            variant="ghost"
            small
            onPress={() => {
              setEmail(test.email);
              setPassword(TEST_PASSWORD);
              setError(null);
            }}
          />
        </Card>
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
