import { StyleSheet, Text, View } from 'react-native';

import { PharmacyKeypad } from '@/components/PharmacyActions';
import { Button } from '@/components/ui';
import { space, type, useColors } from '@/theme';

const MAX_DIGITS = 4;
const QUICK = [5, 10, 20, 50];

/**
 * A number of boxes on the keypad. `typed` is what was entered so far, `undefined` before the first key: then the first
 * digit replaces `start`, as on a till. `quick` adds the usual sizes of a delivery.
 */
export function QuantityPad({ typed, start = 0, onChange, quick, disabled }: {
  typed: number | undefined; start?: number; onChange: (next: number | undefined) => void; quick?: boolean; disabled?: boolean;
}) {
  const c = useColors();
  const value = typed ?? start;
  return (
    <>
      <Text maxFontSizeMultiplier={1.2} accessibilityLiveRegion="polite" accessibilityLabel={`${value} kuti`}
        style={[styles.value, { color: typed === undefined ? c.secondary : c.ink }]}>{value}</Text>
      {quick ? (
        <View style={styles.quick}>
          {QUICK.map((n) => (
            <Button key={n} label={`+${n}`} accessibilityLabel={`Rrite numrin me ${n}`} variant="soft" size="small" disabled={disabled} style={styles.quickButton}
              onPress={() => { if (value + n < 10 ** MAX_DIGITS) onChange(value + n); }} />
          ))}
        </View>
      ) : null}
      <PharmacyKeypad disabled={disabled}
        onDigit={(digit) => {
          const next = `${typed || ''}${digit}`;
          if (next.length <= MAX_DIGITS) onChange(Number(next));
        }}
        onDelete={() => {
          const rest = String(value).slice(0, -1);
          onChange(rest ? Number(rest) : 0);
        }} />
    </>
  );
}

const styles = StyleSheet.create({
  value: { ...type.number, fontSize: 56, lineHeight: 64, textAlign: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  quickButton: { flexGrow: 1, flexBasis: 70, paddingHorizontal: space[4] },
});
