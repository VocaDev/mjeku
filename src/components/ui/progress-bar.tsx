import { StyleSheet, View } from 'react-native';

import { useColors } from '@/theme';

/** How much is left or done, 0 to 1. On a ground it takes that ground's colours. */
export function ProgressBar({ value, color, accessibilityLabel = 'Përparimi' }: {
  value: number;
  color?: string;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const progress = Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)} style={[styles.track, { backgroundColor: c.raised }]}>
      <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: color ?? c.green }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
