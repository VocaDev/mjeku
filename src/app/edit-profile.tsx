// The person's own name and phone. A doctor's name is public and verified, so only the phone changes; a pharmacy edits
// its contact on its own profile. Outside the role guards: it works for every role that reaches it.
import { Redirect, router, Stack } from 'expo-router';
import { useState } from 'react';
import { Keyboard } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Field } from '@/components/Field';
import { Body, Button, Footnote, Meta, Notice, Screen, Title } from '@/components/ui';
import { ADMIN_EMAIL } from '@/config/contact';
import { validPhone, type User } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useMutation } from '@/lib/useApi';

export default function EditProfile() {
  const { user } = useAuth();
  if (!user || user.role === 'pharmacy') return <Redirect href="/" />;
  return <Form user={user} />;
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function Form({ user }: { user: User }) {
  const { updateProfile } = useAuth();
  const save = useMutation(updateProfile);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [nameError, setNameError] = useState<string>();
  const [phoneError, setPhoneError] = useState<string>();
  const doctor = user.role === 'doctor';

  const PROBLEMS = { name: 'Shkruaj emrin dhe mbiemrin.', phone: 'Shkruaj një numër si 044 000 000, ose lëre bosh.' };

  const submit = async () => {
    if (save.pending) return;
    const noName = name.trim() ? undefined : PROBLEMS.name;
    const badPhone = validPhone(phone) ? undefined : PROBLEMS.phone;
    setNameError(noName);
    setPhoneError(badPhone);
    if (noName || badPhone) {
      haptic.error();
      return;
    }
    const result = await save.run({ name: name.trim(), phone: phone.trim() });
    if (!result.ok) {
      haptic.error();
      return;
    }
    if (result.value.ok) {
      Keyboard.dismiss();
      haptic.success();
      close();
      return;
    }
    haptic.error();
    if (result.value.reason === 'missing-name') setNameError(PROBLEMS.name);
    else setPhoneError(PROBLEMS.phone);
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: '' }} />
      <Screen avoidKeyboard>
        <Title>Emri dhe telefoni</Title>
        {doctor ? (
          <>
            <Body>{user.name}</Body>
            <Meta>{`Emri publik ndryshon vetëm me verifikim të ri, nga administratori${ADMIN_EMAIL ? `: ${ADMIN_EMAIL}` : ''}.`}</Meta>
          </>
        ) : (
          <Field
            label="Emri dhe mbiemri"
            value={name}
            onChangeText={(text) => {
              setName(text);
              setNameError(undefined);
              save.reset();
            }}
            error={nameError}
            textContentType="name"
            autoComplete="name"
          />
        )}
        <Field
          label="Telefoni (opsional)"
          value={phone}
          onChangeText={(text) => {
            setPhone(text);
            setPhoneError(undefined);
            save.reset();
          }}
          error={phoneError}
          placeholder="044 000 000"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
        />
        {doctor ? <Footnote>Pacientët e shohin këtë numër.</Footnote> : null}
        {save.failure ? <Notice tone="error" text={save.failure.message} /> : null}
        <Button label={save.pending ? 'Duke ruajtur…' : 'Ruaj'} variant={doctor ? 'blue' : 'green'} busy={save.pending}
          onPress={() => void submit()} />
      </Screen>
    </>
  );
}
