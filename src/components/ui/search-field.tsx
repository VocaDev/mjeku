import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { makeStyles, radius, space, touch, type, useColors } from '@/theme';
import { Icon } from './icon';

/** The search field: grey fill, no border, a clear button once there is text. Forms use `Field` (Field.tsx). */
export function SearchField({ value, onChangeText, label, trailing, ref, ...props }: Omit<TextInputProps, 'style'> & {
  value: string;
  onChangeText: (text: string) => void;
  /** Placeholder and spoken name: "Emri i barit". */
  label: string;
  /** Shown while the field is empty, e.g. a scan button. */
  trailing?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const c = useColors();
  const st = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[st.frame, focused && st.focused]}>
      <Icon ios="magnifyingglass" md="search" size={20} color={c.secondary} />
      <TextInput
        returnKeyType="search"
        autoCorrect={false}
        {...props}
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={c.secondary}
        accessibilityLabel={label}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        style={st.input}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Pastro kërkimin" onPress={() => onChangeText('')} style={st.clear}>
          <Icon ios="xmark.circle.fill" md="cancel" size={20} color={c.secondary} />
        </Pressable>
      ) : trailing}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    frame: {
      flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: touch.button, paddingStart: 14,
      backgroundColor: c.raised, borderRadius: radius.control, borderCurve: 'continuous',
    },
    focused: Platform.OS === 'web' ? { boxShadow: `inset 0 0 0 2px ${c.greenText}` } : {},
    input: {
      ...type.body, lineHeight: undefined, flex: 1, minWidth: 0, minHeight: touch.button, paddingVertical: space[8], paddingEnd: 14, color: c.ink,
      ...(Platform.OS === 'web' ? { outlineWidth: 0 } : {}),
    },
    clear: { minWidth: touch.hit, minHeight: touch.hit, alignItems: 'center', justifyContent: 'center' },
  }),
);
