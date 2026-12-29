// The link in the reset email opens this screen (`mjeku://reset-password?code=…` on the phone, the web address
// with the same ending in a browser). The code works only where the link was asked for. It signs in with it and asks for
// the new password. It sits outside every
// role guard: the link can be opened by a guest or by someone signed in.
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { AccountScreen, Field } from '@/components/Field';
import { Body, Button, ErrorState, LoadingRows, Notice, Title } from '@/components/ui';
import { MIN_PASSWORD_LENGTH, updatePassword, type User } from '@/data/api';
import { toFailure } from '@/lib/errors';
import { haptic } from '@/lib/haptics';

type State =
  | { step: 'opening' }
  | { step: 'invalid' }
  | { step: 'failed'; message: string }
  | { step: 'form'; user: User }
  | { step: 'done' };

const home = () => router.replace('/');

export default function ResetPassword() {
  const { openRecoveryLink, signOut } = useAuth();
  const linkingUrl = Linking.useLinkingURL();
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  const url = demo ? 'mjeku://reset-password?demo=1' : (linkingUrl ?? '');
  const [state, setState] = useState<State>({ step: 'opening' });
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const opened = useRef<string>(undefined);
  const submitting = useRef(false);

  const open = useCallback(async (link: string) => {
    setState({ step: 'opening' });
    try {
      const result = await openRecoveryLink(link);
      setState(result.ok ? { step: 'form', user: result.user } : { step: 'invalid' });
    } catch (failure) {
      setState({ step: 'failed', message: toFailure(failure).message });
    }
  }, [openRecoveryLink]);

  useEffect(() => {
    // A link is used once: opening it again would end the session it started.
    if (opened.current === url) return;
    opened.current = url;
    void open(url);
  }, [url, open]);

  const submit = async () => {
    if (submitting.current) return;
    setError(undefined);
    const tooShort = `Fjalëkalimi duhet të ketë të paktën ${MIN_PASSWORD_LENGTH} shenja.`;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(tooShort);
      haptic.error();
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const outcome = await updatePassword(password);
      if (outcome === 'ok') {
        Keyboard.dismiss();
        haptic.success();
        setState({ step: 'done' });
        return;
      }
      haptic.error();
      if (outcome === 'weak-password') setPasswordError(tooShort);
      else setError('Ky fjalëkalim nuk u pranua. Zgjidh një që nuk e ke përdorur, ose kërko një lidhje të re.');
    } catch (failure) {
      haptic.error();
      setError(toFailure(failure).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const askAgain = () => router.replace('/forgot');

  return (
    <AccountScreen back={home}>
      {state.step === 'opening' ? (
        <>
          <Title>Fjalëkalim i ri</Title>
          <LoadingRows count={2} />
        </>
      ) : null}

      {state.step === 'failed' ? <ErrorState text={state.message} onRetry={() => void open(url)} /> : null}

      {state.step === 'invalid' ? (
        <>
          <Title>Lidhja nuk vlen më</Title>
          <Body>Lidhja vlen një herë, për pak kohë, dhe vetëm në telefonin ku e kërkove. Kërko një të re këtu.</Body>
          <Button label="Kërko lidhje të re" variant="green" onPress={askAgain} />
        </>
      ) : null}

      {state.step === 'form' ? (
        <>
          <Title>Fjalëkalim i ri</Title>
          <Body>Për llogarinë {state.user.email}.</Body>
          <Field
            label={`Fjalëkalimi i ri (të paktën ${MIN_PASSWORD_LENGTH} shenja)`}
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setPasswordError(undefined);
              setError(undefined);
            }}
            error={passwordError}
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
          {error ? <Notice tone="error" text={error} /> : null}
          <Button label={busy ? 'Duke ruajtur…' : 'Ruaj fjalëkalimin'} variant="green" disabled={busy}
            onPress={() => void submit()} />
          {/* A link someone else sent would sign this phone into their account. */}
          <Button label="Nuk është llogaria ime" variant="text" tone="neutral" size="small" disabled={busy}
            onPress={() => void signOut().finally(home)} />
        </>
      ) : null}

      {state.step === 'done' ? (
        <>
          <Title>Fjalëkalimi u ndryshua</Title>
          <Body>Je brenda në llogarinë tënde.</Body>
          <Button label="Vazhdo" variant="green" onPress={home} />
        </>
      ) : null}
    </AccountScreen>
  );
}
