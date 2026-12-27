import { StyleSheet, Text, View } from 'react-native';

import { makeStyles, space, type, useColors } from '@/theme';

/** How much is left or done, 0 to 1. */
export function ProgressBar({ value, color, accessibilityLabel = 'Përparimi' }: {
  value: number;
  color?: string;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const st = useStyles();
  const progress = Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
  const now = Math.round(progress * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={now}
      style={st.progress}>
      <View style={[st.fill, { width: `${progress * 100}%`, backgroundColor: color ?? c.green }]} />
    </View>
  );
}

/** The rubber stamp on a confirmed ticket. Wrap it in `StampIn` (motion.tsx). */
export function Stamp({ label, color }: { label: string; color?: string }) {
  const c = useColors();
  const st = useStyles();
  const tint = color ?? c.greenText;
  return (
    <View style={[st.stamp, { borderColor: tint }]}>
      <Text style={[st.stampText, { color: tint }]} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    progress: { height: 6, borderRadius: 3, backgroundColor: c.raised, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: 3 },
    stamp: {
      alignSelf: 'flex-start',
      borderWidth: 2,
      borderRadius: 6, borderCurve: 'continuous',
      paddingHorizontal: space[8],
      paddingVertical: 2,
      transform: [{ rotate: '-8deg' }],
    },
    stampText: { ...type.packName, fontSize: 16, letterSpacing: 0.6 },
  }),
);
