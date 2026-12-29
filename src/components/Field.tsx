import { Stack, router } from 'expo-router';
import { useEffect, useId, useImperativeHandle, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { BrandMark, Button, Screen } from '@/components/ui';
import { makeStyles, radius, space, sys, touch, type, useColors } from '@/theme';

export const EMAIL_ERROR = 'Email-i duhet të ketë @ dhe domenin, p.sh. emri@shembull.com.';

export function AccountScreen({
  children,
  back,
  brand,
}: {
  children: ReactNode;
  back: () => void;
  brand?: boolean;
}) {
  const st = useStyles();
  const reducedMotion = useReducedMotion();

  return (
    <KeyboardAvoidingView style={st.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false, animation: reducedMotion ? 'none' : 'default' }} />
      <Screen header={false}>
        <Button
          label="Kthehu"
          variant="text"
          size="small"
          style={st.back}
          icon={{ ios: 'chevron.left', md: 'arrow_back' }}
          onPress={back}
        />
        {brand ? (
          <View style={st.brand}>
            <BrandMark />
            <Text style={st.wordmark} maxFontSizeMultiplier={1.4}>Mjeku</Text>
          </View>
        ) : null}
        {children}
      </Screen>
    </KeyboardAvoidingView>
  );
}

export function backToPatient() {
  if (router.canGoBack()) router.back();
  else router.replace('/patient');
}

type FieldProps = TextInputProps & {
  label: string;
  invalid?: boolean;
  error?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
  /** The field takes the focus each time this changes to a number: a form points at its first problem. */
  focusRequest?: number;
};

export function Field({
  label,
  invalid,
  error,
  secureTextEntry,
  onFocus,
  onBlur,
  style,
  ref,
  focusRequest,
  ...props
}: FieldProps) {
  const c = useColors();
  const st = useStyles();
  const errorId = useId();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useImperativeHandle(ref, () => input.current as ComponentRef<typeof TextInput>, []);
  useEffect(() => {
    if (focusRequest !== undefined) input.current?.focus();
  }, [focusRequest]);
  const borderColor = invalid || error ? c.red : focused ? c.greenText : c.field;

  return (
    <View style={st.field}>
      <Text style={st.label}>{label}</Text>
      <View style={[st.frame, { borderColor }, focused && { boxShadow: '0 0 0 1px ' + borderColor }]}>
        <TextInput
          ref={input}
          placeholderTextColor={c.muted}
          accessibilityLabel={label}
          accessibilityHint={error}
          {...props}
          {...(Platform.OS === 'web' && error ? { 'aria-describedby': errorId, 'aria-invalid': true } : {})}
          secureTextEntry={secureTextEntry && !visible}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[st.input, style]}
        />
        {secureTextEntry ? (
          <Button
            label={visible ? 'Fshih' : 'Shfaq'}
            variant="text"
            size="small"
            style={st.reveal}
            onPress={() => setVisible((previous) => !previous)}
          />
        ) : null}
      </View>
      {error ? (
        <Text nativeID={errorId} style={st.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    screen: { flex: 1 },
    back: { alignSelf: 'flex-start' },
    brand: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
    wordmark: { ...type.section, color: c.ink, flexShrink: 1 },
    field: { gap: space[4] },
    label: { ...type.meta, ...sys.bold, color: c.ink },
    frame: {
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderRadius: radius.input, borderCurve: 'continuous',
      minHeight: touch.primary,
      flexDirection: 'row',
      alignItems: 'center',
    },
    input: {
      ...type.body,
      flex: 1,
      minWidth: 0,
      minHeight: touch.primary - 3,
      paddingHorizontal: space[16],
      paddingVertical: space[12],
      color: c.ink,
      ...(Platform.OS === 'web' ? { outlineStyle: 'none' as 'solid' } : {}),
    },
    error: { ...type.meta, color: c.red },
    reveal: { marginEnd: space[12] },
  }),
);
