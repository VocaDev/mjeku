import { SegmentedControl as NativeSegmented } from '@expo/ui/community/segmented-control';
import { Image } from 'expo-image';
import { SymbolView, type AndroidSymbol, type SFSymbol, type SymbolViewProps } from 'expo-symbols';
import medium from 'expo-symbols/androidWeights/medium';
import type { ReactNode } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ColorValue,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { cardShadow, fixed, makeStyles, palettes, radius, space, sys, touch, type, type Palette, useColors, useIsDark } from '@/theme';

// ---------- icon ----------

const iconWeight = { ios: 'medium', android: medium } satisfies SymbolViewProps['weight'];

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/images/logo-mark.svg')}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityLabel=""
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    />
  );
}

/** SF Symbol on iOS, Material Symbol on Android and web. */
export function Icon({
  ios,
  md,
  size = 22,
  color,
  weight = iconWeight,
}: {
  ios: SFSymbol;
  md: AndroidSymbol;
  size?: number;
  color?: ColorValue;
  weight?: SymbolViewProps['weight'];
}) {
  const c = useColors();
  return <SymbolView name={{ ios, android: md, web: md }} size={size} tintColor={color ?? c.ink} weight={weight} aria-hidden />;
}

// ---------- layout ----------

/**
 * Screen body.
 * - `header` (default): the screen has a native header (large title on iOS). The ScrollView is the root view,
 *   so the large title collapses on scroll and the content sits under the glass tab bar.
 * - `header={false}`: no native header (role chooser), so we pad for the status bar ourselves.
 */
export function Screen({
  children,
  header = true,
  large,
  refreshing,
  onRefresh,
  avoidKeyboard,
}: {
  children: ReactNode;
  header?: boolean;
  /** A top-level screen with a large title (see `TopTitle` in nav.tsx): the native header on iOS, the page itself elsewhere. */
  large?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** iOS: keeps a text field on this screen above the keyboard. Android resizes the window itself. */
  avoidKeyboard?: boolean;
}) {
  const c = useColors();
  const st = useStyles();
  if (large) header = Platform.OS === 'ios';
  const scroll = (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.paper }}
      contentContainerStyle={st.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets={avoidKeyboard}
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.muted} colors={[c.green]} />
        ) : undefined
      }>
      {children}
    </ScrollView>
  );
  if (header) return scroll;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.paper }} edges={['top']}>
      {scroll}
    </SafeAreaView>
  );
}

/** Body of a form sheet (sized to its content, see useSheetOptions). */
export function SheetBody({ children }: { children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.card, padding: 22, paddingTop: 28, paddingBottom: insets.bottom + 16, gap: 14 }}>
      {children}
    </View>
  );
}

// ---------- text ----------

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return (
    <Text style={[st.title, style]} maxFontSizeMultiplier={1.3} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: ColorValue }) {
  const c = useColors();
  const st = useStyles();
  return <Text style={[st.eyebrow, { color: color ?? c.muted }]}>{children}</Text>;
}

export function Body({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return <Text style={[st.body, style]}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return <Text style={[st.muted, style]}>{children}</Text>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const st = useStyles();
  return (
    <View style={st.sectionRow}>
      <Text style={st.section} maxFontSizeMultiplier={1.4} accessibilityRole="header">
        {children}
      </Text>
      {right}
    </View>
  );
}

// ---------- surfaces ----------

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function usePressScale() {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const setPressed = (pressed: boolean) => {
    if (!reduced) scale.set(withTiming(pressed ? 0.97 : 1, { duration: 120, easing: Easing.out(Easing.quad) }));
  };
  return {
    pressStyle: reduced ? undefined : animatedStyle,
    onPressIn: () => setPressed(true),
    onPressOut: () => setPressed(false),
  };
}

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
      android_ripple={{ color: c.line, foreground: true }}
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

export type ButtonVariant = 'ink' | 'green' | 'blue' | 'amber' | 'ghost' | 'danger' | 'link';

const btnColors = (c: Palette): Record<ButtonVariant, { bg: string; fg: string; border?: string }> => ({
  ink: { bg: c.ink, fg: c.paper },
  green: { bg: c.green, fg: c.onGreen },
  blue: { bg: c.blue, fg: c.onBlue },
  amber: { bg: c.amber, fg: c.onAmber },
  ghost: { bg: 'transparent', fg: c.ink, border: c.field },
  danger: { bg: 'transparent', fg: c.red, border: c.red },
  link: { bg: 'transparent', fg: c.greenText },
});

export function Button({
  label,
  onPress,
  variant = 'ink',
  small,
  disabled,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  small?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const st = useStyles();
  const solid = variant === 'ink' || variant === 'green' || variant === 'blue' || variant === 'amber';
  const v = disabled
    ? solid
      ? { bg: c.disabled, fg: c.onDisabled, border: c.field }
      : { bg: 'transparent', fg: c.onDisabled, border: variant === 'link' ? 'transparent' : c.field }
    : btnColors(c)[variant];
  const { pressStyle, ...pressEvents } = usePressScale();
  return (
    <AnimatedPressable
      {...pressEvents}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      android_ripple={{ color: 'rgba(127,127,127,0.25)', foreground: true }}
      style={[
        st.btn,
        st.clip,
        small && st.btnSmall,
        { backgroundColor: v.bg, borderColor: v.border ?? v.bg },
        variant === 'link' && st.btnLink,
        style,
        pressStyle,
      ]}>
      {icon}
      <Text style={[st.btnText, small && st.btnTextSmall, { color: v.fg }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

export function Pill({
  label,
  color,
  bg,
  icon,
}: {
  label: string;
  color: string;
  bg: string;
  icon?: { ios: SFSymbol; md: AndroidSymbol };
}) {
  const st = useStyles();
  return (
    <View style={[st.pill, { backgroundColor: bg }]}>
      {icon ? <Icon {...icon} color={color} size={16} /> : null}
      <Text style={[st.pillText, { color }]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </View>
  );
}

export const LOW_STOCK_MAX = 3;

export function stockLabel(qty: number) {
  if (qty <= 0) return "S'ka";
  return qty <= LOW_STOCK_MAX ? 'Pak të mbetura' : 'Ka në stok';
}

export function StockPill({ qty }: { qty: number }) {
  const c = useColors();
  const label = stockLabel(qty);
  if (label === "S'ka") return <Pill label={label} color={c.red} bg={c.redSoft} />;
  if (label === 'Pak të mbetura') return <Pill label={label} color={c.amberText} bg={c.amberSoft} />;
  return <Pill label={label} color={c.greenText} bg={c.greenSoft} icon={{ ios: 'checkmark.circle.fill', md: 'check_circle' }} />;
}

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
  const solid = Object.values(btnColors(c)).find((variant) => variant.bg === tint);
  const foreground = solid?.fg ?? (tint === c.red ? c.onRed : fixed.white);
  const { pressStyle, ...pressEvents } = usePressScale();
  return (
    <AnimatedPressable
      {...pressEvents}
      onPress={() => {
        haptic.tick();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[st.chip, active && { backgroundColor: tint, borderColor: tint }, pressStyle]}>
      <Text style={[st.chipText, active && { color: foreground }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/**
 * On a phone: the platform's own segmented control (UISegmentedControl on iOS, Material segmented buttons on Android).
 * On the web: a built-in one with 48 px segments that can wrap at larger text sizes.
 */
export function Segmented({
  values,
  index,
  onChange,
  forceDark,
}: {
  values: string[];
  index: number;
  onChange: (i: number) => void;
  /** For use on dark surfaces (news feed) regardless of the system theme. */
  forceDark?: boolean;
}) {
  const st = useStyles();
  const theme = useColors();
  const c = forceDark ? palettes.dark : theme;
  const dark = useIsDark() || !!forceDark;
  if (Platform.OS !== 'web') {
    return (
      <NativeSegmented
        values={values}
        selectedIndex={index}
        appearance={dark ? 'dark' : 'light'}
        onChange={(e) => {
          haptic.tick();
          onChange(e.nativeEvent.selectedSegmentIndex);
        }}
        style={{ height: 36 }}
      />
    );
  }
  return (
    <View style={[st.segmented, { backgroundColor: c.card2, borderColor: c.line }]}>
      {values.map((label, i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          accessibilityState={{ selected: i === index }}
          onPress={() => {
            if (i === index) return;
            haptic.tick();
            onChange(i);
          }}
          style={({ pressed }) => [
            st.segment,
            i === index && { backgroundColor: c.card },
            pressed && { backgroundColor: c.line },
          ]}>
          <Text style={[st.segmentText, { color: i === index ? c.ink : c.muted }]} maxFontSizeMultiplier={1.4}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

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

export function Empty({
  title,
  text,
  icon,
  actionLabel,
  onAction,
  actionVariant = 'green',
}: {
  title: string;
  text?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  /** The accent of the screen's role: green by default, blue for doctors, amber for "Po kërkoj". */
  actionVariant?: ButtonVariant;
}) {
  const st = useStyles();
  return (
    <View style={st.empty}>
      {icon}
      <Text style={st.emptyTitle} accessibilityRole="header" maxFontSizeMultiplier={1.4}>{title}</Text>
      {text ? <Muted style={{ textAlign: 'center' }}>{text}</Muted> : null}
      {actionLabel && onAction ? <Button label={actionLabel} variant={actionVariant} onPress={onAction} style={st.emptyAction} /> : null}
    </View>
  );
}

export function ErrorState({
  onRetry,
  title = "S'u ngarkua",
  text = 'Kontrollo internetin dhe provo përsëri.',
  actionVariant,
}: {
  onRetry: () => void;
  title?: string;
  text?: string;
  actionVariant?: ButtonVariant;
}) {
  return <Empty title={title} text={text} actionLabel="Provo përsëri" onAction={onRetry} actionVariant={actionVariant} />;
}

export function Notice({
  tone,
  text,
  actionLabel,
  onAction,
  onClose,
}: {
  tone: 'info' | 'warn' | 'error';
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  onClose?: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const colors = {
    info: { backgroundColor: c.blueSoft, color: c.blueText },
    warn: { backgroundColor: c.amberSoft, color: c.amberText },
    error: { backgroundColor: c.redSoft, color: c.red },
  }[tone];
  return (
    <View style={[st.notice, { backgroundColor: colors.backgroundColor }]}>
      <Text
        style={[st.body, { color: colors.color }]}
        accessibilityRole={tone === 'error' ? 'alert' : undefined}
        accessibilityLiveRegion="polite">
        {text}
      </Text>
      {(actionLabel && onAction) || onClose ? (
        <View style={st.noticeActions}>
          {actionLabel && onAction ? <LinkText label={actionLabel} onPress={onAction} /> : null}
          {onClose ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Mbyll" onPress={onClose} style={st.link}>
              <Text style={[st.linkText, { color: colors.color }]} maxFontSizeMultiplier={1.4}>Mbyll</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function ListRow({ children, right, style }: { children: ReactNode; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const st = useStyles();
  return (
    <View style={[st.listRow, style]}>
      <View style={st.rowContent}>{children}</View>
      {right}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const st = useStyles();
  return <View style={[st.divider, style]} aria-hidden />;
}

export function LinkText({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const st = useStyles();
  return <Button label={label} onPress={onPress} variant="link" small style={[st.link, style]} />;
}

export function BigNumber({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const st = useStyles();
  return <Text style={[st.bigNumber, style]}>{children}</Text>;
}

export function ProgressBar({ value, color, accessibilityLabel = 'Përparimi' }: {
  value: number;
  color?: string;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const st = useStyles();
  const progress = Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      style={st.progress}>
      <View style={[st.progressFill, { width: `${progress * 100}%`, backgroundColor: color ?? c.green }]} />
    </View>
  );
}

/** Placeholder block while content loads. */
export function Skeleton({ lines = 3 }: { lines?: number }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={[st.card, { gap: 10 }]} accessibilityLabel="Duke u ngarkuar">
      <View style={{ height: 22, width: '55%', borderRadius: 6, borderCurve: 'continuous', backgroundColor: c.skeleton }} />
      {Array.from({ length: lines - 1 }, (_, i) => (
        <View key={i} style={{ height: 14, width: i % 2 ? '70%' : '90%', borderRadius: 6, borderCurve: 'continuous', backgroundColor: c.skeleton }} />
      ))}
    </View>
  );
}

// ---------- signature: the medicine "box label" ----------

export function MedLabel({
  name,
  strength,
  form,
  rx,
  otc,
  note,
  large,
  stripe,
  right,
  action,
  onPress,
}: {
  name: string;
  strength: string;
  form: string;
  rx?: boolean;
  /** Say "Pa recetë" under the name when the medicine is sold without one. It sits with the details, so it never squeezes the name. */
  otc?: boolean;
  /** One line of status under the details, for text that would squeeze the name if it sat beside it. */
  note?: string;
  large?: boolean;
  stripe?: string;
  right?: ReactNode;
  /** Buttons at the right of a pressable label: like `right`, but outside the pressable (see Card's `footer`). */
  action?: ReactNode;
  onPress?: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const { pressStyle, ...pressEvents } = usePressScale();
  const inner = (
    <>
      <View style={[st.stripe, { backgroundColor: stripe ?? c.grey }]} />
      <View style={st.medContent}>
        <Text style={[st.medName, large && type.medNameLarge]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {name}
        </Text>
        <View style={st.medDetails}>
          <Text style={st.medMeta}>
            {strength} · {form}
          </Text>
          {rx ? <Pill label="Me recetë" color={c.amberText} bg={c.amberSoft} /> : null}
          {!rx && otc ? <Pill label="Pa recetë" color={c.muted} bg={c.card2} /> : null}
        </View>
        {note ? <Text style={st.medNote} maxFontSizeMultiplier={1.4}>{note}</Text> : null}
      </View>
      {right ? <View style={st.medAside}>{right}</View> : null}
    </>
  );
  const controls = action ? <View style={st.medAside}>{action}</View> : null;
  if (!onPress)
    return (
      <View style={st.medLabel}>
        {inner}
        {controls}
      </View>
    );
  if (action)
    return (
      <Animated.View style={[st.medLabel, pressStyle]}>
        <Pressable
          {...pressEvents}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${name} ${strength}`}
          android_ripple={{ color: c.line, foreground: true }}
          style={[st.medMain, st.target]}>
          {inner}
        </Pressable>
        {controls}
      </Animated.View>
    );
  return (
    <AnimatedPressable
      {...pressEvents}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name} ${strength}`}
      android_ripple={{ color: c.line, foreground: true }}
      style={[st.medLabel, st.target, pressStyle]}>
      {inner}
    </AnimatedPressable>
  );
}

export function Stamp({ label, color }: { label: string; color?: string }) {
  const c = useColors();
  const st = useStyles();
  const tint = color ?? c.green;
  return (
    <View style={[st.stamp, { borderColor: tint }]}>
      <Text style={[st.stampText, { color: tint }]}>
        {label}
      </Text>
    </View>
  );
}

// ---------- styles ----------

const screenGap = 10;

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    content: { padding: space[20], paddingBottom: 40, gap: screenGap },
    title: { ...type.title, color: c.ink, flexShrink: 1 },
    eyebrow: { ...type.meta, flexShrink: 1 },
    body: { ...type.body, color: c.ink, flexShrink: 1 },
    muted: { ...type.meta, color: c.muted, flexShrink: 1 },
    sectionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 22 - screenGap,
      columnGap: space[8],
    },
    section: { ...type.section, color: c.ink, flexShrink: 1 },
    card: {
      ...cardShadow(c),
      backgroundColor: c.card,
      borderRadius: radius.card, borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: c.line,
      padding: space[16],
      gap: space[8],
    },
    target: { minWidth: touch.min, minHeight: touch.min },
    clip: { overflow: 'hidden' },
    btn: {
      minHeight: touch.primary,
      minWidth: touch.min,
      borderRadius: radius.capsule, borderCurve: 'continuous',
      paddingHorizontal: 18,
      paddingVertical: space[8],
      borderWidth: 1.5,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space[8],
    },
    btnSmall: { minHeight: touch.min, paddingHorizontal: 14 },
    btnLink: { borderWidth: 0 },
    btnText: { ...type.body, ...sys.bold, textAlign: 'center', flexShrink: 1 },
    btnTextSmall: { fontSize: type.meta.fontSize, lineHeight: type.meta.lineHeight },
    pill: {
      borderRadius: radius.pill, borderCurve: 'continuous',
      paddingHorizontal: 10,
      paddingVertical: 3,
      alignSelf: 'flex-start',
      alignItems: 'center',
      flexDirection: 'row',
      gap: space[4],
      flexShrink: 1,
      maxWidth: '100%',
    },
    pillText: { ...type.pill, flexShrink: 1 },
    chip: {
      borderRadius: radius.pill, borderCurve: 'continuous',
      borderWidth: 1.5,
      borderColor: c.line,
      backgroundColor: c.card,
      paddingHorizontal: 14,
      paddingVertical: space[4],
      minHeight: touch.min,
      minWidth: touch.min,
      justifyContent: 'center',
    },
    chipText: { ...type.meta, ...sys.bold, color: c.ink, flexShrink: 1, textAlign: 'center' },
    segmented: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      borderWidth: 1,
      borderRadius: radius.button, borderCurve: 'continuous',
      padding: space[4],
      gap: space[4],
    },
    segment: {
      flexGrow: 1,
      flexBasis: touch.min,
      minWidth: touch.min,
      minHeight: touch.min,
      padding: space[4],
      justifyContent: 'center',
      borderRadius: 10, borderCurve: 'continuous',
    },
    segmentText: { ...type.meta, ...sys.bold, flexShrink: 1, textAlign: 'center' },
    stat: {
      flex: 1,
      backgroundColor: c.card,
      borderRadius: radius.card, borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: c.line,
      padding: space[12],
    },
    statValue: { fontSize: 30 },
    empty: { alignItems: 'center', paddingVertical: space[24], paddingHorizontal: space[12], gap: space[8] },
    emptyTitle: { ...type.section, color: c.ink, textAlign: 'center' },
    emptyAction: { alignSelf: 'stretch', marginTop: space[4] },
    notice: { borderRadius: radius.card, borderCurve: 'continuous', padding: space[16], gap: space[4] },
    noticeActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space[12] },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[12] },
    rowContent: { flex: 1 },
    divider: { height: 1, backgroundColor: c.line },
    link: {
      minHeight: touch.min,
      minWidth: touch.min,
      paddingHorizontal: space[4],
      justifyContent: 'center',
      alignItems: 'center',
      flexShrink: 1,
    },
    linkText: { ...type.meta, ...sys.bold, textAlign: 'center' },
    bigNumber: { ...type.bigNumber, color: c.ink },
    progress: { height: 10, borderRadius: 5, borderCurve: 'continuous', backgroundColor: c.card2, borderWidth: 1, borderColor: c.line, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 5, borderCurve: 'continuous' },
    medLabel: {
      ...cardShadow(c),
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.card,
      borderRadius: radius.label, borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: c.line,
      overflow: 'hidden',
    },
    medMain: { flex: 1, flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
    stripe: { width: space[8], alignSelf: 'stretch' },
    medContent: { flex: 1, paddingVertical: space[12], paddingStart: 14, paddingEnd: space[4] },
    medDetails: { flexDirection: 'row', alignItems: 'center', gap: space[8], marginTop: 2, flexWrap: 'wrap' },
    medAside: { paddingEnd: 14, flexShrink: 1 },
    medNote: { ...type.meta, ...sys.bold, color: c.ink, marginTop: 2 },
    medName: { ...type.medName, color: c.ink },
    medMeta: { ...type.meta, color: c.muted, flexShrink: 1 },
    stamp: {
      alignSelf: 'flex-start',
      borderWidth: 3,
      borderRadius: 8, borderCurve: 'continuous',
      paddingHorizontal: 10,
      paddingVertical: space[4],
      transform: [{ rotate: '-8deg' }],
    },
    stampText: { ...type.medName, fontSize: 20, letterSpacing: 1 },
  }),
);
