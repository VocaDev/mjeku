import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { AccountScreen, EMAIL_ERROR, Field } from '@/components/Field';
import { Button, Muted, Notice, Title } from '@/components/ui';
import { looksLikeEmail, requestPasswordReset } from '@/data/api';
import { haptic } from '@/lib/haptics';

function backToLogin() {
  if (router.canGoBack()) router.back();
  else router.replace('/login');
}

export default function Forgot() {
  const submitting = useRef(false);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (submitting.current) return;
    setError(undefined);
    if (!looksLikeEmail(email)) {
      setEmailError(EMAIL_ERROR);
      haptic.error();
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      const res = await requestPasswordReset(email);
      if (!res.ok) {
        haptic.error();
        setEmailError(EMAIL_ERROR);
        return;
      }
      Keyboard.dismiss();
      haptic.success();
      setSent(true);
    } catch {
      haptic.error();
      setError('Kërkesa dështoi. Provo të dërgosh lidhjen përsëri.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <AccountScreen back={backToLogin}>
      {sent ? (
        <>
          <Title>Kërkesa u pranua</Title>
          <Notice tone="info" text="Kjo është një provë. Nuk dërgohet email." />
          <Button label="Kthehu te hyrja" variant="green" onPress={backToLogin} />
        </>
      ) : (
        <>
          <Title>Kam harruar fjalëkalimin</Title>
          <Muted>Shkruaj email-in e llogarisë për të kërkuar një lidhje për fjalëkalim të ri.</Muted>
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
            returnKeyType="send"
            onSubmitEditing={() => void submit()}
          />
          {error ? <Notice tone="error" text={error} /> : null}
          <Button label={busy ? 'Duke dërguar…' : 'Dërgo lidhjen'} variant="green" disabled={busy} onPress={() => void submit()} />
        </>
      )}
    </AccountScreen>
  );
}
