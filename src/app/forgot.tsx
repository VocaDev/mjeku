// "Kam harruar fjalëkalimin": asks for a link to set a new password. Demo only: nothing is sent.
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/Field';
import { Button, Eyebrow, Icon, Muted, Screen, Title } from '@/components/ui';
import { looksLikeEmail, requestPasswordReset } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { f, makeStyles, useColors } from '@/theme';

export default function Forgot() {
  const c = useColors();
  const st = useStyles();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const res = await requestPasswordReset(email);
    if (!res.ok) {
      haptic.error();
      setError('Email-i nuk duket i saktë.');
      return;
    }
    haptic.success();
    setSent(true);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Eyebrow>Fjalëkalimi</Eyebrow>
        <Title>Kam harruar fjalëkalimin</Title>

        {sent ? (
          <>
            <View style={st.sent}>
              <Icon ios="envelope.badge.fill" md="mark_email_read" size={26} color={c.green} />
              <Text style={st.sentText}>
                Nëse ekziston një llogari me këtë email, do të marrë një lidhje për të vendosur fjalëkalim të ri.
              </Text>
            </View>
            <Muted>Demo: asnjë email nuk dërgohet. Me backend-in lidhja vjen në email.</Muted>
            <Button label="Kthehu te hyrja" variant="ink" onPress={() => router.back()} />
          </>
        ) : (
          <>
            <Muted>Shkruaj email-in e llogarisë dhe të dërgojmë një lidhje për fjalëkalim të ri.</Muted>
            <Field
              label="Email"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError(null);
              }}
              placeholder="emri@shembull.com"
              keyboardType="email-address"
              textContentType="username"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              returnKeyType="send"
              invalid={!!error}
              onSubmitEditing={() => void submit()}
            />
            {error ? <Text style={st.error}>{error}</Text> : null}
            <Button label="Dërgo lidhjen" variant="ink" disabled={!looksLikeEmail(email)} onPress={() => void submit()} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    sent: { flexDirection: 'row', gap: 12, backgroundColor: c.greenSoft, borderRadius: 14, padding: 14, alignItems: 'flex-start' },
    sentText: { flex: 1, fontFamily: f.bodyBold, fontSize: 16, lineHeight: 22, color: c.ink },
    error: { fontFamily: f.body, fontSize: 15, color: c.red },
  }),
);
