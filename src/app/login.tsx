import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { GATE_REASONS, useFinishSignIn, type GateReason } from '@/auth/gate';
import { AccountScreen, EMAIL_ERROR, Field, backToPatient } from '@/components/Field';
import { GateCard, GateScreen } from '@/components/LoginRequired';
import { Button, Card, ErrorState, Muted, Notice, Skeleton, Title } from '@/components/ui';
import { getDemoAccount, looksLikeEmail, type Role } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { space } from '@/theme';

const isRole = (role: unknown): role is Role =>
  role === 'patient' || role === 'pharmacy' || role === 'doctor' || role === 'admin';

export default function Login() {
  const { signIn } = useAuth();
  const finishSignIn = useFinishSignIn();
  const params = useLocalSearchParams<{ role?: string; reason?: string }>();
  const role = isRole(params.role) ? params.role : undefined;
  const gate =
    params.reason && Object.prototype.hasOwnProperty.call(GATE_REASONS, params.reason)
      ? (params.reason as GateReason)
      : null;
  const reason = gate ? GATE_REASONS[gate] : null;
  const testRole = role ?? (reason ? 'patient' : undefined);
  const { data: test, error: testError, loading, refresh } = useQuery(
    async () => (testRole ? getDemoAccount(testRole) : null),
    [testRole],
  );
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const submitting = useRef(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // A guest who tapped something that needs an account sees why first; "Hyr me email" opens the form here.
  const [formOpen, setFormOpen] = useState(!gate);

  const submit = async () => {
    if (submitting.current) return;
    const invalidEmail = looksLikeEmail(email) ? undefined : EMAIL_ERROR;
    const missingPassword = password ? undefined : 'Shkruaj fjalëkalimin.';
    setEmailError(invalidEmail);
    setPasswordError(missingPassword);
    setError(undefined);
    if (invalidEmail || missingPassword) {
      haptic.error();
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      const res = await signIn({ email, password, role });
      if (!res.ok) {
        haptic.error();
        setError("Email-i ose fjalëkalimi s'është i saktë. Kontrolloji dhe provo përsëri.");
        return;
      }
      Keyboard.dismiss();
      haptic.success();
      finishSignIn(res.user);
    } catch {
      haptic.error();
      setError('Hyrja dështoi. Provo përsëri.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (gate && !formOpen) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <GateScreen>
          <GateCard
            reason={gate}
            onEmail={() => setFormOpen(true)}
            // Straight to the form, not through `openRegister`, which would forget what the guest was doing.
            onRegister={() => router.push({ pathname: '/register', params: role ? { role } : {} })}
            onDismiss={backToPatient}
          />
        </GateScreen>
      </>
    );
  }

  return (
    <AccountScreen back={backToPatient} brand>
      <Title>{reason ?? 'Hyr me email'}</Title>
      <Field
        label="Email"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setEmailError(undefined);
          setError(undefined);
        }}
        error={emailError}
        placeholder="emri@shembull.com"
        keyboardType="email-address"
        textContentType="username"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Field
        label="Fjalëkalimi"
        ref={passwordRef}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setPasswordError(undefined);
          setError(undefined);
        }}
        error={passwordError}
        secureTextEntry
        textContentType="password"
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />

      {error ? <Notice tone="error" text={error} /> : null}
      <Button label={busy ? 'Duke hyrë…' : 'Hyr'} variant="green" onPress={() => void submit()} disabled={busy} />

      <View style={{ gap: space[12] }}>
        <Button label="Kam harruar fjalëkalimin" variant="link" small onPress={() => router.push('/forgot')} />
        {role !== 'admin' ? (
          <Button
            label="Krijo llogari"
            variant="link"
            small
            onPress={() => router.push({ pathname: '/register', params: role ? { role } : {} })}
          />
        ) : null}
        {reason ? <Button label="Jo tani" variant="link" small onPress={backToPatient} /> : null}
      </View>

      {testRole && !test && testError ? (
        <ErrorState title="Llogaria test nuk u ngarkua" onRetry={() => void refresh()} />
      ) : null}
      {testRole && loading && !testError ? <Skeleton lines={2} /> : null}
      {test ? (
        <Card>
          <Muted>Llogari test</Muted>
          <Muted>{test.name}</Muted>
          <Muted>{test.email} · Fjalëkalimi {test.password}</Muted>
          <Button
            label="Plotëso llogarinë test"
            variant="link"
            small
            disabled={busy}
            onPress={() => {
              setEmail(test.email);
              setPassword(test.password);
              setEmailError(undefined);
              setPasswordError(undefined);
              setError(undefined);
            }}
          />
        </Card>
      ) : null}
    </AccountScreen>
  );
}
