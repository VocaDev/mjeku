import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { rememberEmail, rememberedEmail } from '@/auth/drafts';
import { AccountScreen, EMAIL_ERROR, Field } from '@/components/Field';
import { Body, Button, Footnote, Notice, Title } from '@/components/ui';
import { DATA_SOURCE, looksLikeEmail, requestPasswordReset } from '@/data/api';
import { toFailure } from '@/lib/errors';
import { haptic } from '@/lib/haptics';

function backToLogin() {
  if (router.canGoBack()) router.back();
  else router.replace('/login');
}

export default function Forgot() {
  const submitting = useRef(false);
  const [email, setEmail] = useState(() => rememberedEmail());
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
      // The link in the email opens the new-password screen of this build (docs/BACKEND.md).
      const res = await requestPasswordReset(email, Linking.createURL('/reset-password'));
      if (!res.ok) {
        haptic.error();
        setEmailError(EMAIL_ERROR);
        return;
      }
      Keyboard.dismiss();
      haptic.success();
      setSent(true);
    } catch (failure) {
      haptic.error();
      setError(toFailure(failure).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AccountScreen back={backToLogin}>
        <Title>Kontrollo emailin</Title>
        <Body>
          Nëse ka llogari me {email.trim()}, dërguam një lidhje për fjalëkalim të ri. Hape në këtë telefon.
        </Body>
        <Footnote>Nuk e sheh mesazhin? Kontrollo edhe dosjen Spam.</Footnote>
        <Button label="Kthehu te hyrja" variant="green" onPress={backToLogin} />
        {DATA_SOURCE === 'demo' ? (
          <>
            <Footnote>Provë: nuk dërgohet email. Butoni më poshtë e hap lidhjen.</Footnote>
            <Button label="Hap lidhjen e provës" variant="tonal"
              onPress={() => router.push({ pathname: '/reset-password', params: { demo: '1' } })} />
          </>
        ) : null}
      </AccountScreen>
    );
  }

  return (
    <AccountScreen back={backToLogin}>
      <Title>Fjalëkalim i ri</Title>
      <Body>Shkruaj email-in e llogarisë. Të dërgojmë një lidhje për fjalëkalim të ri.</Body>
      <Field
        label="Email"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          rememberEmail(text);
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
      <Button label={busy ? 'Duke dërguar…' : 'Dërgo lidhjen'} variant="green" disabled={busy}
        onPress={() => void submit()} />
    </AccountScreen>
  );
}
