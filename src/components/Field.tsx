import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { f, makeStyles, useColors } from '@/theme';

/** A labelled text field in the look of the login screen. */
export function Field({ label, invalid, ...props }: TextInputProps & { label: string; invalid?: boolean }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.label} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={c.grey}
        accessibilityLabel={label}
        {...props}
        style={[st.input, invalid && { borderColor: c.red }, props.style]}
      />
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    label: { fontFamily: f.bodyBold, fontSize: 14, color: c.muted },
    input: {
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderColor: c.line,
      borderRadius: 14,
      paddingHorizontal: 16,
      minHeight: 54,
      fontFamily: f.body,
      fontSize: 18,
      color: c.ink,
    },
  }),
);
