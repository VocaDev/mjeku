import { SegmentedControl as NativeSegmented } from '@expo/ui/community/segmented-control';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { f, fixed, makeStyles, useColors, useIsDark, type Palette } from '@/theme';

// ---------- icon ----------

/** SF Symbol on iOS, Material Symbol on Android and web. */
export function Icon({
  ios,
  md,
  size = 22,
  color,
}: {
  ios: SFSymbol;
  md: AndroidSymbol;
  size?: number;
  color?: ColorValue;
}) {
  const c = useColors();
  return <SymbolView name={{ ios, android: md, web: md }} size={size} tintColor={color ?? c.ink} />;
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
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  header?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const scroll = (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.paper }}
      contentContainerStyle={st.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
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

/** Pressed state: slight scale (iOS feel) + ripple on Android. */
const pressed = (p: boolean): ViewStyle | false => p && Platform.OS === 'ios' && { transform: [{ scale: 0.97 }], opacity: 0.92 };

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
  const c = useColors();
  const st = useStyles();
  const [held, setHeld] = useState(false);
  if (!onPress && !onLongPress)
    return (
      <View style={[st.card, style]}>
        {children}
        {footer}
      </View>
    );
  if (footer)
    return (
      <View style={[st.card, { overflow: 'hidden' }, style, pressed(held)]}>
        <Pressable
          onPress={onPress}
          onLongPress={onLongPress}
          onPressIn={() => setHeld(true)}
          onPressOut={() => setHeld(false)}
          delayLongPress={350}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={onLongPress ? 'Mbaje shtypur për më shumë veprime' : undefined}
          android_ripple={{ color: c.line, foreground: true }}
          style={{ gap: StyleSheet.flatten([st.card, style])?.gap }}>
          {children}
        </Pressable>
        {footer}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={onLongPress ? 'Mbaje shtypur për më shumë veprime' : undefined}
      android_ripple={{ color: c.line, foreground: true }}
      style={({ pressed: p }) => [st.card, { overflow: 'hidden' }, style, pressed(p)]}>
      {children}
    </Pressable>
  );
}

type ButtonVariant = 'ink' | 'green' | 'blue' | 'amber' | 'ghost' | 'danger';

const btnColors = (c: Palette): Record<ButtonVariant, { bg: string; fg: string; border?: string }> => ({
  ink: { bg: c.ink, fg: c.paper },
  green: { bg: c.green, fg: fixed.white },
  blue: { bg: c.blue, fg: fixed.white },
  amber: { bg: c.amber, fg: fixed.onAmber },
  ghost: { bg: 'transparent', fg: c.ink, border: c.line },
  danger: { bg: 'transparent', fg: c.red, border: c.redSoft },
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
  const v = btnColors(c)[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      android_ripple={{ color: 'rgba(127,127,127,0.25)', foreground: true }}
      style={({ pressed: p }) => [
        st.btn,
        small && st.btnSmall,
        { backgroundColor: v.bg, borderColor: v.border ?? v.bg, overflow: 'hidden' },
        disabled && { opacity: 0.4 },
        pressed(p),
        style,
      ]}>
      {icon}
      <Text style={[st.btnText, small && st.btnTextSmall, { color: v.fg }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Pill({ label, color, bg }: { label: string; color: string; bg: string }) {
  const st = useStyles();
  return (
    <View style={[st.pill, { backgroundColor: bg }]}>
      <Text style={[st.pillText, { color }]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </View>
  );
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
  return (
    <Pressable
      onPress={() => {
        haptic.tick();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed: p }) => [st.chip, active && { backgroundColor: tint, borderColor: tint }, pressed(p)]}>
      <Text style={[st.chipText, active && { color: tint === c.ink ? c.paper : fixed.white }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Native segmented control (UISegmentedControl on iOS, Material segmented buttons on Android). */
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
  const dark = useIsDark() || forceDark;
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

export function Stat({ value, label, color }: { value: number | string; label: string; color?: string }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={st.stat}>
      <Text style={[st.statValue, { color: color ?? c.ink }]} maxFontSizeMultiplier={1.3}>
        {value}
      </Text>
      <Text style={st.statLabel} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  const st = useStyles();
  return (
    <View style={st.empty}>
      <Text style={st.emptyTitle}>{title}</Text>
      {text ? <Muted style={{ textAlign: 'center' }}>{text}</Muted> : null}
    </View>
  );
}

/** Placeholder block while content loads. */
export function Skeleton({ lines = 3 }: { lines?: number }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={[st.card, { gap: 10 }]} accessibilityLabel="Duke u ngarkuar">
      <View style={{ height: 22, width: '55%', borderRadius: 6, backgroundColor: c.skeleton }} />
      {Array.from({ length: lines - 1 }, (_, i) => (
        <View key={i} style={{ height: 14, width: i % 2 ? '70%' : '90%', borderRadius: 6, backgroundColor: c.skeleton }} />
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
  stripe,
  right,
  action,
  onPress,
}: {
  name: string;
  strength: string;
  form: string;
  rx?: boolean;
  stripe?: string;
  right?: ReactNode;
  /** Buttons at the right of a pressable label: like `right`, but outside the pressable (see Card's `footer`). */
  action?: ReactNode;
  onPress?: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const inner = (
    <>
      <View style={[st.stripe, { backgroundColor: stripe ?? c.grey }]} />
      <View style={{ flex: 1, paddingVertical: 12, paddingLeft: 14 }}>
        <Text style={st.medName} numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
          <Text style={st.medMeta}>
            {strength} · {form}
          </Text>
          {rx ? <Pill label="RECETË" color={c.ink} bg={c.amberSoft} /> : null}
        </View>
      </View>
      {right ? <View style={{ paddingRight: 14 }}>{right}</View> : null}
    </>
  );
  const controls = action ? <View style={{ paddingRight: 14 }}>{action}</View> : null;
  if (!onPress)
    return (
      <View style={st.medLabel}>
        {inner}
        {controls}
      </View>
    );
  if (action)
    return (
      <View style={st.medLabel}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${name} ${strength}`}
          android_ripple={{ color: c.line, foreground: true }}
          style={({ pressed: p }) => [st.medMain, pressed(p)]}>
          {inner}
        </Pressable>
        {controls}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name} ${strength}`}
      android_ripple={{ color: c.line, foreground: true }}
      style={({ pressed: p }) => [st.medLabel, pressed(p)]}>
      {inner}
    </Pressable>
  );
}

export function Stamp({ label, color }: { label: string; color?: string }) {
  const c = useColors();
  const st = useStyles();
  const tint = color ?? c.green;
  return (
    <View style={[st.stamp, { borderColor: tint }]}>
      <Text style={[st.stampText, { color: tint }]} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </View>
  );
}

// ---------- styles ----------

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    content: { padding: 20, paddingBottom: 40, gap: 14 },
    title: { fontFamily: f.display, fontSize: 32, lineHeight: 36, color: c.ink, textTransform: 'uppercase' },
    eyebrow: { fontFamily: f.bodyBold, fontSize: 13, letterSpacing: 0.8, textTransform: 'uppercase' },
    body: { fontFamily: f.body, fontSize: 17, lineHeight: 24, color: c.ink },
    muted: { fontFamily: f.body, fontSize: 15, lineHeight: 21, color: c.muted },
    sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 8 },
    section: { fontFamily: f.display, fontSize: 20, color: c.ink, textTransform: 'uppercase', letterSpacing: 0.3, flexShrink: 1 },
    card: { backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.line, padding: 16, gap: 8 },
    btn: {
      minHeight: 52,
      borderRadius: 14,
      paddingHorizontal: 18,
      borderWidth: 1.5,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    btnSmall: { minHeight: 44, borderRadius: 11, paddingHorizontal: 14 },
    btnText: { fontFamily: f.bodyBold, fontSize: 17 },
    btnTextSmall: { fontSize: 15 },
    pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
    pillText: { fontFamily: f.bodyBold, fontSize: 12, letterSpacing: 0.4 },
    chip: {
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.line,
      backgroundColor: c.card,
      paddingHorizontal: 14,
      minHeight: 40,
      justifyContent: 'center',
    },
    chipText: { fontFamily: f.bodyBold, fontSize: 15, color: c.ink },
    stat: {
      flex: 1,
      backgroundColor: c.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.line,
      paddingVertical: 12,
      paddingHorizontal: 12,
    },
    statValue: { fontFamily: f.display, fontSize: 30, lineHeight: 34 },
    statLabel: { fontFamily: f.body, fontSize: 13, color: c.muted },
    empty: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 12, gap: 6 },
    emptyTitle: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink, textAlign: 'center' },
    medLabel: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.line,
      overflow: 'hidden',
    },
    medMain: { flex: 1, flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
    stripe: { width: 6, alignSelf: 'stretch' },
    medName: { fontFamily: f.display, fontSize: 22, color: c.ink, textTransform: 'uppercase', letterSpacing: 0.2 },
    medMeta: { fontFamily: f.body, fontSize: 15, color: c.muted },
    stamp: {
      borderWidth: 2,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 2,
      transform: [{ rotate: '-6deg' }],
    },
    stampText: { fontFamily: f.display, fontSize: 14, letterSpacing: 0.8, textTransform: 'uppercase' },
  }),
);
