import { StyleSheet, Text, View } from 'react-native';

import { makeStyles, space, sys, type, useColors, type Palette } from '@/theme';
import { Icon, type IconName } from './icon';

/**
 * - `ok`: available, ready, done
 * - `low`: little left, waiting, check the stock
 * - `out`: none, refused, expired
 * - `info`: about an appointment (blue)
 * - `neutral`: over, nothing to do
 */
export type StatusTone = 'ok' | 'low' | 'out' | 'info' | 'neutral';

export const statusColor = (c: Palette, tone: StatusTone) =>
  ({ ok: c.greenText, low: c.amberText, out: c.red, info: c.blueText, neutral: c.secondary })[tone];

const glyphs: Record<StatusTone, IconName | undefined> = {
  ok: { ios: 'checkmark.circle.fill', md: 'check_circle' },
  low: { ios: 'exclamationmark.circle.fill', md: 'error' },
  out: { ios: 'xmark.circle.fill', md: 'cancel' },
  info: undefined,
  neutral: undefined,
};

/** A status as a coloured word with a small mark, so it never depends on colour alone. It has no shape around it. */
export function StatusText({ tone, label, icon = glyphs[tone] }: {
  tone: StatusTone;
  label: string;
  /** Another mark, or `null` for none (the word alone is enough: "Kujdestare sot"). */
  icon?: IconName | null;
}) {
  const st = useStyles();
  const color = statusColor(useColors(), tone);
  return (
    <View style={st.row}>
      {icon ? <Icon {...icon} color={color} size={16} /> : null}
      <Text style={[st.text, { color }]}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space[4], flexShrink: 1 },
    text: { ...type.meta, ...sys.bold, flexShrink: 1 },
  }),
);
