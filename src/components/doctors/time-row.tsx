import { Platform, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/press';
import { minutesLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { makeStyles, radius, space, touch, type, useColors } from '@/theme';

/** A time of day in steps: "Nga   − 09:00 +". Minutes after midnight. */
export function TimeRow({ label, value, onChange, min, max, step = 30, of }: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Whose time, for screen readers: "E hënë". */
  of?: string;
}) {
  const c = useColors();
  const st = useStyles();
  const button = (delta: number, name: string, icon: { ios: 'minus' | 'plus'; md: 'remove' | 'add' }) => {
    const off = value + delta < min || value + delta > max;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={[of, label, name].filter(Boolean).join(', ')} aria-disabled={off} disabled={off}
        onPress={() => { haptic.tick(); onChange(value + delta); }} style={({ pressed }) => [st.step, pressed && st.pressed]}>
        <Icon {...icon} size={20} color={off ? c.onDisabled : c.ink} />
      </Pressable>
    );
  };
  return (
    <View style={st.row}>
      <Text style={st.label}>{label}</Text>
      <View style={st.control}>
        {button(-step, 'më herët', { ios: 'minus', md: 'remove' })}
        <Text style={st.time} maxFontSizeMultiplier={1.4} accessibilityLiveRegion="polite"
          accessibilityLabel={Platform.OS === 'web' ? undefined : `${label} ${minutesLabel(value)}`}>
          {minutesLabel(value)}
        </Text>
        {button(step, 'më vonë', { ios: 'plus', md: 'add' })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12], minHeight: touch.button },
  label: { ...type.body, color: c.ink, flexShrink: 1 },
  control: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.raised, borderRadius: radius.control, borderCurve: 'continuous' },
  step: { width: touch.row, minHeight: touch.row, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  time: { ...type.number, color: c.ink, minWidth: 64, textAlign: 'center' },
}));
