import { Children, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { makeStyles, radius, space, sys, touch, type, useColors, type Palette } from '@/theme';
import { Icon, type IconName } from './icon';
import { AnimatedPressable, usePressScale } from './press';

/** @deprecated `ink` and `amber`: use `green`/`blue`. `ghost`: `tonal`. `danger`: `destructive`. `link`: `text`. */
type LegacyVariant = 'ink' | 'amber' | 'ghost' | 'danger' | 'link';

/**
 * - `green`, `blue`: the one filled action of a screen. Blue for doctors and appointments, green for everything else.
 * - `tonal`: the second action beside it.
 * - `soft`: a small action that repeats in every row ("Rezervo"), in the `tone`.
 * - `text`: a quiet action, in the `tone`.
 * - `destructive`: red text.
 */
export type ButtonVariant = 'green' | 'blue' | 'tonal' | 'soft' | 'text' | 'destructive' | LegacyVariant;
export type Tone = 'green' | 'blue' | 'neutral';

function colors(c: Palette, variant: ButtonVariant, tone: Tone): { bg?: string; fg: string } {
  const text = tone === 'blue' ? c.blueText : tone === 'neutral' ? c.secondary : c.greenText;
  switch (variant) {
    case 'green': return { bg: c.green, fg: c.onGreen };
    case 'blue': return { bg: c.blue, fg: c.onBlue };
    case 'ink': return { bg: c.ink, fg: c.page };
    case 'amber': return { bg: c.amber, fg: c.onAmber };
    case 'tonal':
    case 'ghost': return { bg: c.raised, fg: c.ink };
    case 'soft': return { bg: tone === 'blue' ? c.blueSoft : tone === 'neutral' ? c.raised : c.greenSoft, fg: text };
    case 'destructive':
    case 'danger': return { fg: c.red };
    case 'text':
    case 'link': return { fg: text };
  }
}

export function Button({
  label,
  onPress,
  variant = 'ink',
  tone = 'green',
  size,
  small,
  disabled,
  busy,
  icon,
  style,
  accessibilityLabel,
  accessibilityHint,
}: {
  /** A verb: "Dërgo rezervimin", "Provo përsëri". */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** The colour of `text` and `soft`. */
  tone?: Tone;
  /** `small`: 36 high, with a full-size press area (in rows). `large`: 56 high (staff answers). Default 52. */
  size?: 'small' | 'large';
  /** @deprecated Use `size="small"`. */
  small?: boolean;
  disabled?: boolean;
  /** The action is running: a spinner replaces the icon and the button can't be pressed. The label stays. */
  busy?: boolean;
  /** An icon name (coloured for you), or your own element. */
  icon?: IconName | ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Say the object when the label alone is not enough: "Rezervo te Barnatorja Qendra". */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const st = useStyles();
  const { pressStyle, ...pressEvents } = usePressScale();
  const isSmall = size ? size === 'small' : small;
  const look = colors(c, variant, tone);
  const fg = disabled ? c.onDisabled : look.fg;
  const bg = look.bg && (disabled ? c.disabled : look.bg);
  const content = (
    <>
      {busy ? <ActivityIndicator size="small" color={fg} /> : isIconName(icon) ? <Icon {...icon} size={isSmall ? 18 : 20} color={fg} /> : icon}
      <Text style={[isSmall ? st.labelSmall : st.label, { color: fg }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </>
  );
  // A small filled button looks 36 high, but the finger gets the full height around it.
  const capsule = isSmall && bg;
  return (
    <AnimatedPressable
      {...pressEvents}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      aria-disabled={!!(disabled || busy)}
      aria-busy={busy}
      android_ripple={capsule ? undefined : { color: 'rgba(127,127,127,0.25)', foreground: true }}
      style={[
        capsule ? st.hit : isSmall ? [st.base, st.small] : [st.base, st.regular, size === 'large' && st.large],
        !capsule && { backgroundColor: bg },
        style,
        pressStyle,
      ]}>
      {capsule ? <View style={[st.base, st.capsule, { backgroundColor: bg }]}>{content}</View> : content}
    </AnimatedPressable>
  );
}

const isIconName = (icon: unknown): icon is IconName => typeof icon === 'object' && icon !== null && 'ios' in icon && 'md' in icon;

/** Two answers side by side, 12 apart, the filled one first. At a large text size they go under each other. */
export function ButtonPair({ children }: { children: ReactNode }) {
  return (
    <View style={styles.pair}>
      {Children.map(children, (child) => child ? <View style={styles.half}>{child}</View> : null)}
    </View>
  );
}

/**
 * An action at the top of a screen, in `TopTitle right={…}` or a header's `headerRight`: scan, "Pranim", history. With a
 * label when the icon alone is not obvious. On iOS the system draws the glass behind it, so it has no fill there.
 */
export function HeaderAction({ icon, label, accessibilityLabel, badge, onPress }: {
  icon: IconName;
  label?: string;
  /** Required in practice when there is no `label`. */
  accessibilityLabel?: string;
  /** A red dot: something new. Say it in `accessibilityLabel` too. */
  badge?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const { pressStyle, ...pressEvents } = usePressScale();
  return (
    <Animated.View style={pressStyle}>
      <Pressable {...pressEvents} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={st.headerHit}>
        <View style={[st.header, !!label && st.headerWide, Platform.OS !== 'ios' && { backgroundColor: c.raised }]}>
          <View>
            <Icon {...icon} size={22} />
            {badge ? <View style={st.badge} /> : null}
          </View>
          {label ? <Text style={st.headerLabel} maxFontSizeMultiplier={1.3}>{label}</Text> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 130 },
});

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space[8],
      borderRadius: radius.capsule,
      borderCurve: 'continuous',
      overflow: 'hidden',
    },
    regular: { minHeight: touch.button, minWidth: touch.hit, paddingHorizontal: space[20], paddingVertical: space[8] },
    large: { minHeight: touch.primary },
    hit: { minHeight: touch.hit, minWidth: touch.hit, justifyContent: 'center' },
    small: { minHeight: touch.hit, minWidth: touch.hit, paddingHorizontal: space[4] },
    capsule: { minHeight: 36, paddingHorizontal: space[16], paddingVertical: space[4] },
    label: { ...type.body, ...sys.bold, textAlign: 'center', flexShrink: 1 },
    labelSmall: { ...type.meta, ...sys.bold, textAlign: 'center', flexShrink: 1 },
    headerHit: { minWidth: touch.hit, minHeight: touch.hit, alignItems: 'center', justifyContent: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 40, minHeight: 40, borderRadius: radius.capsule },
    headerWide: { paddingHorizontal: 14 },
    headerLabel: { ...type.rowTitle, color: c.ink },
    badge: { position: 'absolute', top: -1, right: -1, width: 10, height: 10, borderRadius: 5, backgroundColor: c.red, borderWidth: 1.5, borderColor: c.raised },
  }),
);
