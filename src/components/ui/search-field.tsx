import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { makeStyles, radius, space, touch, type, useColors } from '@/theme';
import { Icon } from './icon';

/** The search field: an ink outline, a clear button once there is text. Forms use `Field` (Field.tsx). */
export function SearchField({ value, onChangeText, label, onScan, trailing, ref, ...props }: Omit<TextInputProps, 'style'> & {
  value: string;
  onChangeText: (text: string) => void;
  /** Placeholder and spoken name: "Cilin bar po kërkon?". */
  label: string;
  /** Opens the barcode scanner. Without it there is no barcode sign: never show one that does nothing. */
  onScan?: () => void;
  /** Something else at the right while the field is empty. */
  trailing?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const c = useColors();
  const st = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[st.frame, focused && st.focused]}>
      <Icon ios="magnifyingglass" md="search" size={24} color={c.secondary} />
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
        <Pressable accessibilityRole="button" accessibilityLabel="Pastro kërkimin" onPress={() => onChangeText('')} style={st.end}>
          <Icon ios="xmark.circle.fill" md="cancel" size={22} color={c.secondary} />
        </Pressable>
      ) : onScan ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Skano barkodin" onPress={onScan} style={st.end}>
          <Icon ios="barcode" md="barcode" size={26} />
        </Pressable>
      ) : trailing}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    frame: {
      flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: 60, paddingStart: space[16],
      backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.ink, borderRadius: radius.control, borderCurve: 'continuous',
    },
    focused: { borderColor: c.greenText, ...(Platform.OS === 'web' ? { boxShadow: `0 0 0 1px ${c.greenText}` } : {}) },
    input: {
      ...type.body, fontSize: 18, lineHeight: undefined, flex: 1, minWidth: 0, minHeight: touch.button, paddingVertical: space[8],
      paddingEnd: space[12], color: c.ink,
      // The frame shows the focus. `outlineWidth: 0` is not enough: browsers draw their own `auto` ring at any width.
      ...(Platform.OS === 'web' ? { outlineStyle: 'none' as 'solid' } : {}),
    },
    end: { minWidth: 56, minHeight: touch.row, alignItems: 'center', justifyContent: 'center' },
  }),
);
