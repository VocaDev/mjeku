// The grouped list: the default way to show anything in Mjeku. `Section` > `Group` > `Row` / `ValueRow` / `SwitchRow`.
import { Children, createContext, useContext, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  type AccessibilityRole,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { haptic } from '@/lib/haptics';
import { heroShadow, makeStyles, radius, space, sys, touch, type, useColors, useIsDark } from '@/theme';
import { Icon } from './icon';
import { RowHighlight, useRowHighlight } from './press';
import { Footnote, SCREEN_GAP, SectionHeading } from './text';

// ---------- containers ----------

/** What a group sits on. On a white sheet or hero card the group takes the page colour, so it still shows. */
export const SurfaceContext = createContext<'page' | 'surface'>('page');

/** One block of a screen: optional title, its group (or any content), optional footnote. 32 above it, 8 inside. */
export function Section({ title, count, right, footnote, children, style }: {
  title?: string;
  /** A quiet number after the title. */
  count?: number | string;
  /** A small action on the title's line, e.g. `<Button variant="text" size="small" … />`. */
  right?: ReactNode;
  footnote?: ReactNode;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionBlock, style]}>
      {title ? <SectionHeading count={count} right={right}>{title}</SectionHeading> : null}
      {children}
      {typeof footnote === 'string' ? <Footnote style={styles.footnote}>{footnote}</Footnote> : footnote}
    </View>
  );
}

/**
 * An inset grouped container. Its rows draw the hairlines themselves, so a row may be conditional, or sit inside a
 * `Collapse`, a `SwipeRow` or a fragment, and the lines still come out right.
 */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  if (!Children.toArray(children).length) return null;
  return <GroupCell first last style={style}>{children}</GroupCell>;
}

/** One cell of a group whose rows are virtualized: `renderItem` of a FlatList returns a `GroupCell` with a `Row` in it. */
export function GroupCell({ first, last, children, style }: {
  first?: boolean;
  last?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const dark = useIsDark();
  const onSurface = useContext(SurfaceContext) === 'surface';
  const line = dark ? 1 : 0;
  return (
    <View
      style={[
        styles.group,
        { backgroundColor: onSurface ? c.page : c.surface, borderColor: c.hairline, borderLeftWidth: line, borderRightWidth: line },
        first && { borderTopLeftRadius: radius.group, borderTopRightRadius: radius.group, borderTopWidth: line },
        last && { borderBottomLeftRadius: radius.group, borderBottomRightRadius: radius.group, borderBottomWidth: line },
        style,
      ]}>
      {/* Every row draws a line on its top edge; the first one is pushed out of sight here. */}
      <View style={first && styles.hideFirstLine}>{children}</View>
    </View>
  );
}

/**
 * The one card of a screen: the ticket, the current visit, the admin queue. At most one per screen; everything else is a
 * `Group`. `flush` drops the padding, for content that goes to the edge.
 */
export function HeroCard({ children, flush, style }: { children: ReactNode; flush?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <SurfaceContext value="surface">
      <View style={[styles.hero, heroShadow(c), { backgroundColor: c.surface }, flush && styles.flush, style]}>{children}</View>
    </SurfaceContext>
  );
}

// ---------- rows ----------

export type RowProps = {
  title: ReactNode;
  /** Under the title, in `secondary`. An array gives one line per item. At most two facts per line. */
  meta?: ReactNode | ReactNode[];
  /** Under the meta: a `StatusText`, or any other short line. */
  status?: ReactNode;
  /** Before the text: `PackThumb`, `Avatar` or an `Icon`. */
  leading?: ReactNode;
  /** At the right, not pressable: a value, a time, a pickup code. Text is styled for you. */
  trailing?: ReactNode;
  /** At the right, pressable on its own: a small `Button`, a `Stepper`. It stays outside the row's own press area. */
  action?: ReactNode;
  /** Full width under the row: a `ButtonPair`, a `SlotRow`. Also outside the press area. */
  footer?: ReactNode;
  /** The row opens another screen. */
  chevron?: boolean;
  /** Red title: sign out, cancel, delete. */
  destructive?: boolean;
  disabled?: boolean;
  /** A spinner at the right; the row can't be pressed meanwhile. */
  busy?: boolean;
  /** Done or past: the title steps back to `secondary`. */
  quiet?: boolean;
  /** Tighter padding for the long lists of staff: 56 high with a thumbnail and a stepper. */
  dense?: boolean;
  /** `top` when the text is much taller than the picture beside it. */
  align?: 'center' | 'top';
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

export function Row({
  title, meta, status, leading, trailing, action, footer, chevron, destructive, disabled, busy, quiet, dense,
  align = 'center', onPress, onLongPress, accessibilityRole = 'button', accessibilityLabel, accessibilityHint,
}: RowProps) {
  const c = useColors();
  const st = useStyles();
  const lines = (Array.isArray(meta) ? meta : [meta]).filter((line) => line !== undefined && line !== null && line !== false && line !== '');
  const color = disabled ? c.muted : destructive ? c.red : quiet ? c.secondary : c.ink;
  const content = (
    <>
      {leading}
      <View style={[st.text, align === 'top' && st.top]}>
        <View style={[st.line, dense && st.lineDense]} aria-hidden />
        {isText(title) ? <Text style={[destructive ? st.plainTitle : st.title, { color }]}>{title}</Text> : title}
        {lines.map((line, i) => isText(line) ? <Text key={i} style={st.meta}>{line}</Text> : <View key={i}>{line}</View>)}
        {status ? <View style={st.status}>{status}</View> : null}
      </View>
      <RowEnd trailing={trailing} chevron={chevron} busy={busy} />
    </>
  );
  const shape = [st.main, dense && st.dense, lines.length || status ? st.twoLines : null, align === 'top' && st.alignTop];
  const main = onPress || onLongPress ? (
    <RowPressable style={shape} disabled={disabled || busy} busy={busy} onPress={onPress} onLongPress={onLongPress}
      accessibilityRole={accessibilityRole} accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}>
      {content}
    </RowPressable>
  ) : (
    <View style={shape} accessible={READ_AS_ONE} accessibilityLabel={accessibilityLabel}>{content}</View>
  );
  if (!action && !footer) return main;
  return (
    <View>
      <View style={st.withAction}>
        {main}
        {action ? <View style={st.action}>{action}</View> : null}
      </View>
      {footer ? <View style={st.footer}>{footer}</View> : null}
    </View>
  );
}

/** A label at the left and its value at the right: details, summaries, counts. A long value drops under its label. */
export function ValueRow({ label, value, strong, chevron, busy, disabled, onPress, accessibilityHint }: {
  label: string;
  value: ReactNode;
  /** The value is the point of the row (a count): ink and semibold. */
  strong?: boolean;
  chevron?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  accessibilityHint?: string;
}) {
  const st = useStyles();
  const spoken = isText(value) ? `${label}: ${value}` : undefined;
  const content = (
    <>
      <View style={st.text}>
        <View style={st.line} aria-hidden />
        <View style={st.pair}>
          <Text style={st.label}>{label}</Text>
          {isText(value) ? <Text style={[st.value, strong && st.valueStrong]}>{value}</Text> : value}
        </View>
      </View>
      <RowEnd chevron={chevron} busy={busy} />
    </>
  );
  if (onPress)
    return (
      <RowPressable style={st.main} disabled={disabled || busy} busy={busy} onPress={onPress} accessibilityRole="button"
        accessibilityLabel={spoken} accessibilityHint={accessibilityHint}>
        {content}
      </RowPressable>
    );
  return <View style={st.main} accessible={READ_AS_ONE} accessibilityLabel={spoken}>{content}</View>;
}

/** A setting that is on or off, with the platform's own switch. The whole row is the target. */
export function SwitchRow({ title, meta, value, onChange, disabled, tone = 'green' }: {
  title: string;
  meta?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  tone?: 'green' | 'blue';
}) {
  const c = useColors();
  const st = useStyles();
  const track = tone === 'blue' ? c.blue : c.green;
  return (
    <RowPressable style={[st.main, meta ? st.twoLines : null]} disabled={disabled} accessibilityRole="switch" checked={value}
      accessibilityLabel={title} accessibilityHint={meta}
      onPress={() => {
        haptic.tick();
        onChange(!value);
      }}>
      <View style={st.text}>
        <View style={st.line} aria-hidden />
        <Text style={[st.plainTitle, { color: disabled ? c.muted : c.ink }]}>{title}</Text>
        {meta ? <Text style={st.meta}>{meta}</Text> : null}
      </View>
      {Platform.OS === 'web' ? (
        // The web Switch is a real checkbox: it would take the focus a second time inside this row.
        <View aria-hidden style={[st.track, { backgroundColor: value ? track : c.field }, disabled && st.off]}>
          <View style={[st.thumb, value && st.thumbOn]} />
        </View>
      ) : (
        <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
          <Switch value={value} disabled={disabled} thumbColor={Platform.OS === 'android' ? c.onBlue : undefined}
            trackColor={{ true: track, false: Platform.OS === 'android' ? c.field : undefined }} />
        </View>
      )}
    </RowPressable>
  );
}

/**
 * "Në fokus": one line at the top of a home screen that says what to do next, with the verb at the right. Show it only
 * when there is something to do. One per screen.
 */
export function FocusRow({ text, detail, actionLabel, onPress, tone = 'green' }: {
  /** What waits: "3 kërkesa presin përgjigje". */
  text: string;
  /** One more fact, e.g. "Më e vjetra para 35 min". */
  detail?: string;
  /** The verb: "Përgjigju", "Konfirmo", "Hap". */
  actionLabel: string;
  onPress: () => void;
  tone?: 'green' | 'blue';
}) {
  const c = useColors();
  const st = useStyles();
  const color = tone === 'blue' ? c.blueText : c.greenText;
  return (
    <Group>
      <Row
        title={text}
        meta={detail}
        onPress={onPress}
        accessibilityLabel={`Në fokus: ${text}${detail ? `, ${detail}` : ''}. ${actionLabel}`}
        trailing={
          <View style={st.focusAction}>
            <Text style={[st.focusLabel, { color }]} maxFontSizeMultiplier={1.4}>{actionLabel}</Text>
            <Icon ios="chevron.right" md="chevron_right" size={18} color={color} />
          </View>
        }
      />
    </Group>
  );
}

// ---------- parts ----------

// On a phone a row that can't be pressed is read as one sentence. On the web `accessible` would put it in the tab order.
const READ_AS_ONE = Platform.OS !== 'web';

const isText = (node: ReactNode): node is string | number => typeof node === 'string' || typeof node === 'number';

function RowEnd({ trailing, chevron, busy }: { trailing?: ReactNode; chevron?: boolean; busy?: boolean }) {
  const c = useColors();
  const st = useStyles();
  return (
    <>
      {isText(trailing) ? <Text style={st.trailing}>{trailing}</Text> : trailing ? <View style={st.trailingBox}>{trailing}</View> : null}
      {busy ? <ActivityIndicator size="small" color={c.secondary} /> : null}
      {chevron && !busy ? <Icon ios="chevron.right" md="chevron_right" size={18} color={c.muted} /> : null}
    </>
  );
}

function RowPressable({ children, style, disabled, busy, checked, onPress, onLongPress, ...a11y }: {
  children: ReactNode;
  style: StyleProp<ViewStyle>;
  disabled?: boolean;
  busy?: boolean;
  checked?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityRole: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const { opacity, ...pressEvents } = useRowHighlight();
  return (
    <Pressable {...a11y} {...pressEvents} onPress={onPress} onLongPress={onLongPress} delayLongPress={350}
      disabled={disabled} aria-disabled={!!disabled} aria-busy={busy} aria-checked={checked}
      android_ripple={{ color: c.hairline, foreground: true }} style={style}>
      <RowHighlight opacity={opacity} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionBlock: { marginTop: space[32] - SCREEN_GAP, gap: space[8] },
  footnote: { marginHorizontal: space[4] },
  group: { overflow: 'hidden', borderCurve: 'continuous' },
  hideFirstLine: { marginTop: -1 },
  hero: { borderRadius: radius.group, borderCurve: 'continuous', padding: space[16], gap: space[12] },
  flush: { padding: 0, gap: 0 },
});

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    main: {
      flexGrow: 1,
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[12],
      minHeight: 56,
      paddingHorizontal: space[16],
      paddingVertical: space[12],
    },
    twoLines: { minHeight: 64 },
    dense: { minHeight: 56, paddingVertical: space[4] },
    alignTop: { alignItems: 'flex-start' },
    text: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', gap: 2 },
    top: { justifyContent: 'flex-start' },
    // Starts at the text, like iOS, and runs to the group's edge, which clips it.
    line: { position: 'absolute', top: -space[12], left: 0, width: 2000, height: 1, backgroundColor: c.hairline },
    lineDense: { top: -space[4] },
    title: { ...type.rowTitle, color: c.ink },
    plainTitle: { ...type.body, lineHeight: type.rowTitle.lineHeight, color: c.ink },
    meta: { ...type.meta, color: c.secondary },
    status: { marginTop: 2, alignItems: 'flex-start' },
    trailing: { ...type.meta, color: c.secondary, textAlign: 'right', flexShrink: 1, maxWidth: '45%' },
    trailingBox: { flexShrink: 1, maxWidth: '50%', alignItems: 'flex-end' },
    withAction: { flexDirection: 'row', alignItems: 'center' },
    action: { flexShrink: 0, maxWidth: '55%', paddingEnd: space[16] },
    footer: { paddingHorizontal: space[16], paddingBottom: space[16] },
    pair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space[16], rowGap: 2 },
    label: { ...type.body, color: c.ink, flexShrink: 1 },
    value: { ...type.body, color: c.secondary, flexShrink: 1, fontVariant: ['tabular-nums'] },
    valueStrong: { ...sys.bold, color: c.ink },
    track: { width: 50, height: 30, borderRadius: 15, padding: 2 },
    off: { opacity: 0.5 },
    thumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.onBlue },
    thumbOn: { marginLeft: 20 },
    focusAction: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: touch.hit - space[24] },
    focusLabel: { ...type.meta, ...sys.bold },
  }),
);
