import { StyleSheet, Switch, Text, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles, space, touch, type, useColors } from '@/theme';
import { Pressable } from '@/components/ui/press';

const WEB_THUMB = { activeThumbColor: '#FFFFFF' } as object;

/**
 * A label (and an optional line under it) with the platform's own switch. The whole row is the target, so it is at
 * least 48 pt high; the switch only draws.
 */
export function SwitchRow({ label, hint, value, onChange, disabled }: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const c = useColors();
  const st = useStyles();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tick();
        onChange(!value);
      }}
      style={({ pressed }) => [st.row, pressed && { opacity: 0.75 }, disabled && { opacity: 0.5 }]}>
      <View style={st.text}>
        <Text style={st.label} maxFontSizeMultiplier={1.4}>{label}</Text>
        {hint ? <Text style={st.hint} maxFontSizeMultiplier={1.4}>{hint}</Text> : null}
      </View>
      <View pointerEvents="none" aria-hidden>
        <Switch value={value} disabled={disabled} thumbColor="#FFFFFF" {...WEB_THUMB}
          trackColor={{ true: c.green, false: c.line }} ios_backgroundColor={c.line} />
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  row: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: space[12] },
  text: { flex: 1, flexShrink: 1, gap: 2 },
  label: { ...type.body, color: c.ink, fontWeight: '600' },
  hint: { ...type.meta, color: c.muted },
}));
