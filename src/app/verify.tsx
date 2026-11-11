import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { Button, Muted, Screen, Title } from '@/components/ui';
import { TEST_OTP, findTestUser, type Role } from '@/config/test-users';
import { haptic } from '@/lib/haptics';
import { f, makeStyles, useColors } from '@/theme';

// Patients only: the 6-digit code that Supabase will send by email.
export default function Verify() {
  const c = useColors();
  const st = useStyles();
  const { role, email } = useLocalSearchParams<{ role: Role; email: string }>();
  const { signIn } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (value = code) => {
    const user = role && email ? findTestUser(role, email) : null;
    if (!user) {
      haptic.error();
      setError('Diçka shkoi keq. Kthehu dhe provo përsëri.');
      return;
    }
    if (value !== TEST_OTP) {
      haptic.error();
      setError('Kodi nuk është i saktë.');
      return;
    }
    haptic.success();
    // The route guard in _layout sends the user to their own dashboard.
    signIn(user);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Title>Shkruaj kodin</Title>
        <Muted>
          E dërguam kodin me email te {email}. Në demo nuk dërgohet email: kodi është {TEST_OTP}.
        </Muted>

        <TextInput
          value={code}
          onChangeText={(t) => {
            const digits = t.replace(/\D/g, '').slice(0, 6);
            setCode(digits);
            setError(null);
            if (digits.length === 6) submit(digits);
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          placeholder="••••••"
          placeholderTextColor={c.grey}
          style={[st.code, error && { borderColor: c.red }]}
          maxFontSizeMultiplier={1.2}
          accessibilityLabel="Kodi me 6 shifra"
        />
        {error ? <Text style={st.error}>{error}</Text> : null}

        <Button label="Hyr" onPress={() => submit()} disabled={code.length !== 6} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    code: {
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderColor: c.line,
      borderRadius: 14,
      minHeight: 72,
      textAlign: 'center',
      fontFamily: f.display,
      fontSize: 38,
      letterSpacing: 14,
      color: c.ink,
      marginTop: 8,
    },
    error: { fontFamily: f.body, fontSize: 15, color: c.red },
  }),
);
