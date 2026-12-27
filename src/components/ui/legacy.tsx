// The v2 components under their old names, so screens that were not rebuilt yet keep working. They already follow the v3
// rules where they can (no shadow, no stripe, no pill, no outline). Don't use them in new code, and delete each one with
// its last use. The replacements are in docs/KOMPONENTET.md.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ColorValue, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { fixed, makeStyles, palettes, radius, space, sys, touch, type, useColors } from '@/theme';
import { Button, type ButtonVariant } from './button';
import { Group, Row } from './group';
import { Icon, type IconName } from './icon';
import { PackThumb } from './picture';
import { AnimatedPressable, usePressScale } from './press';
import { EmptyState } from './states';
import { StatusText } from './status-text';

/** @deprecated Use `Footnote` or `Meta`. */
export function Eyebrow({ children, color }: { children: ReactNode; color?: ColorValue }) {
  const st = useStyles();
  return <Text style={[st.muted, color ? { color } : null]}>{children}</Text>;
}

/** @deprecated Use `Meta` for facts, `Footnote` for a note under a group. */
export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return <Text style={[st.muted, style]}>{children}</Text>;
}

/** @deprecated Use `Group` with `Row`s; `HeroCard` for the one hero object of a screen. */
export function Card({
  children,
  footer,
  style,
  onPress,
  onLongPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  /** Buttons of a pressable card go here: they stay outside the pressable (on web a button can't hold a button). */
  footer?: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
}) {
  const st = useStyles();
  if (!onPress && !onLongPress)
    return (
      <View style={[st.card, style]}>
        {children}
        {footer}
      </View>
    );
  return (
    <PressableCard
      footer={footer}
      style={style}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={accessibilityLabel}>
      {children}
    </PressableCard>
  );
}

function PressableCard({
  children,
  footer,
  style,
  onPress,
  onLongPress,
  accessibilityLabel,
}: Parameters<typeof Card>[0]) {
  const st = useStyles();
  const c = useColors();
  const { pressStyle, ...pressEvents } = usePressScale();
  const pressable = (
    <AnimatedPressable
      {...pressEvents}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={onLongPress ? 'Mbaje shtypur për më shumë veprime' : undefined}
      android_ripple={{ color: c.hairline, foreground: true }}
      style={footer
        ? [st.target, { gap: StyleSheet.flatten([st.card, style])?.gap }]
        : [st.card, st.target, st.clip, style, pressStyle]}>
      {children}
    </AnimatedPressable>
  );
  if (footer)
    return (
      <Animated.View style={[st.card, st.clip, style, pressStyle]}>
        {pressable}
        {footer}
      </Animated.View>
    );
  return pressable;
}

/** @deprecated Use `StatusText`. The tint (`bg`) is ignored: a status has no shape. */
export function Pill({ label, color, icon }: { label: string; color: string; bg: string; icon?: IconName }) {
  const st = useStyles();
  return (
    <View style={st.pill}>
      {icon ? <Icon {...icon} color={color} size={16} /> : null}
      <Text style={[st.pillText, { color }]}>{label}</Text>
    </View>
  );
}

export const LOW_STOCK_MAX = 3;

export function stockLabel(qty: number) {
  if (qty <= 0) return "S'ka";
  return qty <= LOW_STOCK_MAX ? 'Pak të mbetura' : 'Ka në stok';
}

/** @deprecated Use `StockStatus` (status.tsx). */
export function StockPill({ qty }: { qty: number }) {
  return <StatusText tone={qty <= 0 ? 'out' : qty <= LOW_STOCK_MAX ? 'low' : 'ok'} label={stockLabel(qty)} />;
}

/** @deprecated Use `Segmented` for up to 4 options, `FilterBar` with `FilterButton`s for more. */
export function Chip({
  label,
  active,
  onPress,
  color,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  color?: string;
}) {
  const c = useColors();
  const st = useStyles();
  const tint = color ?? c.ink;
  const foreground = { [c.ink]: c.page, [c.green]: c.onGreen, [c.blue]: c.onBlue, [c.amber]: c.onAmber, [c.red]: c.onRed }[tint] ?? fixed.white;
  const { pressStyle, ...pressEvents } = usePressScale();
  return (
    <AnimatedPressable
      {...pressEvents}
      onPress={() => {
        haptic.tick();
        onPress();
      }}
      accessibilityRole="radio"
      aria-checked={!!active}
      style={[st.chip, active && { backgroundColor: tint }, pressStyle]}>
      <Text style={[st.chipText, active && { color: foreground }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/** @deprecated Use a `Group` of `ValueRow`s with `strong`. */
export function Stat({ value, label, color }: { value: number | string; label: string; color?: string }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={st.stat}>
      <BigNumber style={[st.statValue, { color: color ?? c.ink }]}>{value}</BigNumber>
      <Muted>{label}</Muted>
    </View>
  );
}

/** @deprecated Use `EmptyState`. The `icon` is ignored: an empty state is text. */
export function Empty({ title, text, actionLabel, onAction, actionVariant = 'green' }: {
  title: string;
  text?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: ButtonVariant;
}) {
  return <EmptyState title={title} text={text} actionLabel={actionLabel} onAction={onAction} tone={actionVariant === 'blue' ? 'blue' : 'green'} />;
}

/** @deprecated Use `Row` in a `Group`. */
export function ListRow({ children, right, style }: { children: ReactNode; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const st = useStyles();
  return (
    <View style={[st.listRow, style]}>
      <View style={st.rowContent}>{children}</View>
      {right}
    </View>
  );
}

/** @deprecated The rows of a `Group` draw their own lines. */
export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const st = useStyles();
  return <View style={[st.divider, style]} aria-hidden />;
}

/** @deprecated Use `<Button variant="text" size="small" />`. */
export function LinkText({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return <Button label={label} onPress={onPress} variant="text" size="small" style={style} />;
}

/** @deprecated Use a `Text` with `type.number`, or `TickNumber` (motion.tsx) when it changes. */
export function BigNumber({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return <Text style={[st.bigNumber, style]}>{children}</Text>;
}

/** @deprecated Use `LoadingRows`. */
export function Skeleton({ lines = 3 }: { lines?: number }) {
  const st = useStyles();
  return (
    <View style={[st.card, { gap: 10 }]} role="status" accessible accessibilityLabel="Po ngarkohet" aria-busy>
      <View style={[st.bone, { height: 18, width: '55%' }]} />
      {Array.from({ length: lines - 1 }, (_, i) => (
        <View key={i} style={[st.bone, { height: 14, width: i % 2 ? '70%' : '90%' }]} />
      ))}
    </View>
  );
}

/** @deprecated Use a `Row` with a `PackThumb` in lists, `MedicinePack` at the top of a page. `stripe` and `large` are ignored. */
export function MedLabel({
  name,
  strength,
  form,
  rx,
  otc,
  note,
  right,
  action,
  onPress,
}: {
  name: string;
  strength: string;
  form: string;
  rx?: boolean;
  /** Say "Pa recetë" under the name when the medicine is sold without one. */
  otc?: boolean;
  /** One line of status under the details. */
  note?: string;
  large?: boolean;
  stripe?: string;
  right?: ReactNode;
  /** Buttons at the right of a pressable label: like `right`, but outside the pressable. */
  action?: ReactNode;
  onPress?: () => void;
}) {
  const st = useStyles();
  return (
    <Group>
      <Row
        leading={<PackThumb name={name} form={form} />}
        title={`${name} ${strength}`}
        meta={[rx ? `${form} · Me recetë` : otc ? `${form} · Pa recetë` : form]}
        status={note ? <Text style={st.muted}>{note}</Text> : undefined}
        trailing={right}
        action={action}
        onPress={onPress}
        accessibilityLabel={onPress ? `${name} ${strength}` : undefined}
      />
    </Group>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    muted: { ...type.meta, color: c.secondary, flexShrink: 1 },
    card: {
      backgroundColor: c.surface,
      borderRadius: radius.group, borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: c.page === palettes.light.page ? c.surface : c.hairline,
      padding: space[16],
      gap: space[8],
    },
    target: { minWidth: touch.hit, minHeight: touch.hit },
    clip: { overflow: 'hidden' },
    pill: { alignSelf: 'flex-start', alignItems: 'center', flexDirection: 'row', gap: space[4], flexShrink: 1, maxWidth: '100%' },
    pillText: { ...type.meta, ...sys.bold, flexShrink: 1 },
    chip: {
      borderRadius: radius.control, borderCurve: 'continuous',
      backgroundColor: c.raised,
      paddingHorizontal: 14,
      paddingVertical: space[4],
      minHeight: touch.hit,
      minWidth: touch.hit,
      justifyContent: 'center',
    },
    chipText: { ...type.meta, ...sys.bold, color: c.ink, flexShrink: 1, textAlign: 'center' },
    stat: { flex: 1, backgroundColor: c.surface, borderRadius: radius.group, borderCurve: 'continuous', padding: space[12] },
    statValue: { fontSize: 30 },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[12] },
    rowContent: { flex: 1 },
    divider: { height: 1, backgroundColor: c.hairline },
    bigNumber: { ...type.bigNumber, color: c.ink },
    bone: { borderRadius: 4, backgroundColor: c.raised },
  }),
);
