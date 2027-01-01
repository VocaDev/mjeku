import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, TextInput } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { rememberEmail, rememberedEmail } from '@/auth/drafts';
import { GATE_REASONS, useFinishSignIn, type GateReason } from '@/auth/gate';
import { AccountScreen, EMAIL_ERROR, Field, backToPatient } from '@/components/Field';
import { GateCard, GateScreen } from '@/components/LoginRequired';
import { Body, Button, Notice, Title } from '@/components/ui';
import { DataError, getDemoAccount, looksLikeEmail, type Role } from '@/data/api';
import { toFailure } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';

const isRole = (role: unknown): role is Role =>
  role === 'patient' || role === 'pharmacy' || role === 'doctor' || role === 'admin';

export default function Login() {
  const { signIn } = useAuth();
  const finishSignIn = useFinishSignIn();
  const params = useLocalSearchParams<{ role?: string; reason?: string; form?: string }>();
  const role = isRole(params.role) ? params.role : undefined;
  const gate =
    params.reason && Object.prototype.hasOwnProperty.call(GATE_REASONS, params.reason)
      ? (params.reason as GateReason)
      : null;
  const reason = gate ? GATE_REASONS[gate] : null;
  const testRole = role ?? 'patient';
  // Only the demo has test accounts; the server answers with an empty one.
  const { data: test } = useQuery(async () => (testRole ? getDemoAccount(testRole) : null), [testRole]);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const submitting = useRef(false);

  const [email, setEmail] = useState(() => rememberedEmail());
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // A guest who tapped something that needs an account sees why first; "Hyr me email" opens the form here.
  const [formOpen, setFormOpen] = useState(!gate || params.form === '1');

  const changeEmail = (text: string) => {
    setEmail(text);
    rememberEmail(text);
    setEmailError(undefined);
    setError(undefined);
  };

  const submit = async () => {
    if (submitting.current) return;
    const invalidEmail = looksLikeEmail(email) ? undefined : EMAIL_ERROR;
    const missingPassword = password ? undefined : 'Shkruaj fjalëkalimin.';
    setEmailError(invalidEmail);
    setPasswordError(missingPassword);
    setError(undefined);
    if (invalidEmail || missingPassword) {
      haptic.error();
      if (!invalidEmail) passwordRef.current?.focus();
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      const res = await signIn({ email, password, role });
      if (!res.ok) {
        haptic.error();
        setError('Email-i ose fjalëkalimi nuk është i saktë. Kontrolloji dhe provo përsëri.');
        return;
      }
      Keyboard.dismiss();
      haptic.success();
      finishSignIn(res.user);
    } catch (failure) {
      haptic.error();
      setError(
        failure instanceof DataError && failure.code === 'confirm-email'
          ? `Email-i ende nuk është konfirmuar. Hape lidhjen që dërguam te ${email.trim()}, pastaj hyr.`
          : toFailure(failure).message,
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const openRegister = () => router.push({ pathname: '/register', params: role ? { role } : {} });

  if (gate && !formOpen) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <GateScreen>
          <GateCard
            reason={gate}
            onEmail={() => setFormOpen(true)}
            // Straight to the form, not through `openRegister`, which would forget what the guest was doing.
            onRegister={openRegister}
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
        onChangeText={changeEmail}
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
      <Button label="Kam harruar fjalëkalimin" variant="text" size="small" style={{ alignSelf: 'flex-start' }}
        onPress={() => router.push('/forgot')} />

      {error ? <Notice tone="error" text={error} /> : null}
      <Button label={busy ? 'Duke hyrë…' : 'Hyr'} variant="green" disabled={busy} onPress={() => void submit()} />
      {role !== 'admin' ? <Button label="Krijo llogari" variant="tonal" onPress={openRegister} /> : null}
      {reason ? <Button label="Jo tani" variant="text" tone="neutral" onPress={backToPatient} /> : null}

      {test?.email ? (
        <>
          <Body>Provë: të dhënat janë demo.</Body>
          <Button
            label="Plotëso llogarinë test"
            variant="text"
            size="small"
            disabled={busy}
            style={{ alignSelf: 'flex-start' }}
            onPress={() => {
              changeEmail(test.email);
              setPassword(test.password);
              setPasswordError(undefined);
            }}
          />
        </>
      ) : null}
    </AccountScreen>
  );
}
