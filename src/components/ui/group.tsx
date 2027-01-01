// The list: the default way to show anything in Mjeku. `Section` > `Group` > `Row` / `CountRow` / `ValueRow` / `SwitchRow`.
// Rows go from one text margin to the other, straight on the page, with a hairline under each. There is no box.
import { Children, createContext, use, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
  type AccessibilityRole,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { haptic } from '@/lib/haptics';
import { makeStyles, space, sys, type, useColors } from '@/theme';
import { Icon } from './icon';
import { Pressable, RowHighlight, useRowHighlight } from './press';
import { Footnote, SCREEN_GAP, SectionHeading } from './text';

// ---------- containers ----------

/** What the rows lie on: the page, or a sheet, which is a little lighter in the dark. A row that slides away needs it. */
export const SurfaceContext = createContext<'page' | 'surface'>('page');

/** One block of a screen: optional title, its rows (or any content), optional footnote. 32 above it, 4 under the title. */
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

/** The rows of one list. It only holds them together: each row draws its own line, so a row may be conditional. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  if (!Children.toArray(children).length) return null;
  return <View style={style}>{children}</View>;
}

/** @deprecated Not needed any more: `renderItem` of a FlatList returns the `Row` itself. */
export function GroupCell({ children, style }: { first?: boolean; last?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={style}>{children}</View>;
}

// ---------- rows ----------

export type RowProps = {
  title: ReactNode;
  /** Under the title, in `secondary`. An array gives one line per item. Two facts on a line are joined by a comma. */
  meta?: ReactNode | ReactNode[];
  /** Under the meta: a `StatusText`, or any other short line. */
  status?: ReactNode;
  /** Before the text: `FormIcon`, `Avatar`, a time (`RowTime`) or an `Icon`. */
  leading?: ReactNode;
  /** At the right, not pressable: a value, a time, a pickup code. Text is styled for you. */
  trailing?: ReactNode;
  /** At the right, pressable on its own: a small `Button`, a `Stepper`. It stays outside the row's own press area. */
  action?: ReactNode;
  /** Full width under the row: a `ButtonPair`, a `SlotRow`. Also outside the press area. */
  footer?: ReactNode;
  /** The row opens another screen. */
  chevron?: boolean;
  /** The row folds something out right under it: whether that is open now. Draws an arrow down or up. */
  expanded?: boolean;
  /** Red title: sign out, cancel, delete. */
  destructive?: boolean;
  disabled?: boolean;
  /** A spinner at the right; the row can't be pressed meanwhile. */
  busy?: boolean;
  /** Done or past: the title steps back to `secondary`. */
  quiet?: boolean;
  /** Tighter padding for the long lists of staff: 60 high with a drawing and a stepper. */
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
  title, meta, status, leading, trailing, action, footer, chevron, expanded, destructive, disabled, busy, quiet, dense,
  align = 'center', onPress, onLongPress, accessibilityRole = 'button', accessibilityLabel, accessibilityHint,
}: RowProps) {
  const c = useColors();
  const st = useStyles();
  const lines = (Array.isArray(meta) ? meta : [meta]).filter((line) => line !== undefined && line !== null && line !== false && line !== '');
  const color = disabled ? c.muted : destructive ? c.red : quiet ? c.secondary : c.ink;
  // Beside an action the arrow stands after the first small line, so that the title keeps the whole width.
  const inner = !!action && expanded !== undefined && !busy && isText(lines[0]);
  const content = (
    <>
      {leading}
      <View style={[st.text, align === 'top' && st.top]}>
        {isText(title) ? <Text style={[destructive ? st.plainTitle : st.title, { color }]}>{title}</Text> : title}
        {lines.map((line, i) => !isText(line) ? <View key={i}>{line}</View> : inner && i === 0 ? (
          <View key={i} style={st.metaArrow}>
            <Text style={[st.meta, st.shrink]}>{line}</Text>
            <RowArrow expanded={expanded} />
          </View>
        ) : <Text key={i} style={st.meta}>{line}</Text>)}
        {status ? <View style={st.status}>{status}</View> : null}
      </View>
      <RowEnd trailing={trailing} chevron={chevron} expanded={inner ? undefined : expanded} busy={busy} />
    </>
  );
  const { fontScale } = useWindowDimensions();
  const shape = [
    st.main, dense && st.dense, lines.length || status ? st.twoLines : null, align === 'top' && st.alignTop,
    // Beside the action only while a word like "Paracetamol" still fits on one line. Otherwise the action goes under it.
    action ? { flexBasis: (leading ? 168 : 116) * Math.max(1, fontScale) } : null,
  ];
  const main = onPress || onLongPress ? (
    <RowPressable style={shape} disabled={disabled || busy} busy={busy} expanded={expanded} onPress={onPress} onLongPress={onLongPress}
      accessibilityRole={accessibilityRole} accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}>
      {content}
    </RowPressable>
  ) : (
    <View style={shape} accessible={READ_AS_ONE} accessibilityLabel={accessibilityLabel}>{content}</View>
  );
  return (
    <RowFrame>
      <View style={st.withAction}>
        {main}
        {action ? <View style={st.action}>{action}</View> : null}
      </View>
      {footer ? <View style={st.footer}>{footer}</View> : null}
    </RowFrame>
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
      <RowFrame>
        <RowPressable style={st.main} disabled={disabled || busy} busy={busy} onPress={onPress} accessibilityRole="button"
          accessibilityLabel={spoken} accessibilityHint={accessibilityHint}>
          {content}
        </RowPressable>
      </RowFrame>
    );
  return (
    <RowFrame>
      <View style={st.main} accessible={READ_AS_ONE} accessibilityLabel={spoken}>{content}</View>
    </RowFrame>
  );
}

/**
 * A number that opens its list: "Gati për marrje 4". The quick numbers of a home screen are these, one under the other,
 * never boxes side by side.
 */
export function CountRow({ label, count, onPress, tone = 'neutral', expanded, accessibilityHint }: {
  /** What is counted: "Gati për marrje", "Pa stok". */
  label: string;
  count: number;
  /** Opens the list, already filtered. */
  onPress?: () => void;
  /** `low`: the number asks for something, e.g. medicines without stock. */
  tone?: 'neutral' | 'low';
  /** The list folds out right under the row instead of opening a screen: whether it is open now. */
  expanded?: boolean;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const st = useStyles();
  const content = (
    <>
      <Text style={[st.countLabel, !count && { color: c.secondary }]}>{label}</Text>
      <Text style={[type.number, { color: !count ? c.secondary : tone === 'low' ? c.amberText : c.ink }]}>{count}</Text>
      {onPress ? <RowArrow expanded={expanded} /> : null}
    </>
  );
  return (
    <RowFrame>
      {onPress ? (
        <RowPressable style={st.count} expanded={expanded} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${count}`}
          accessibilityHint={accessibilityHint}>
          {content}
        </RowPressable>
      ) : <View style={st.count} accessible={READ_AS_ONE} accessibilityLabel={`${label}: ${count}`}>{content}</View>}
    </RowFrame>
  );
}

/** The hour at the start of a row in the doctor's day, as `leading`, with `align="top"`: "10:30  Ardit M." */
export function RowTime({ children, quiet }: { children: string; quiet?: boolean }) {
  const c = useColors();
  return <Text style={[type.time, styles.time, { color: quiet ? c.secondary : c.ink }]} maxFontSizeMultiplier={1.4}>{children}</Text>;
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
    <RowFrame>
    <RowPressable style={[st.main, meta ? st.twoLines : null]} disabled={disabled} accessibilityRole="switch" checked={value}
      accessibilityLabel={title} accessibilityHint={meta}
      onPress={() => {
        haptic.tick();
        onChange(!value);
      }}>
      <View style={st.text}>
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
    </RowFrame>
  );
}

// ---------- parts ----------

// On a phone a row that can't be pressed is read as one sentence. On the web `accessible` would put it in the tab order.
const READ_AS_ONE = Platform.OS !== 'web';

const isText = (node: ReactNode): node is string | number => typeof node === 'string' || typeof node === 'number';

/** The line under a row, and an opaque ground for when it slides away. */
function RowFrame({ children }: { children: ReactNode }) {
  const c = useColors();
  const ground = use(SurfaceContext) === 'surface' ? c.surface : c.page;
  return <View style={[styles.frame, { borderColor: c.hairline, backgroundColor: ground }]}>{children}</View>;
}

function RowArrow({ expanded }: { expanded?: boolean }) {
  const c = useColors();
  if (expanded === undefined) return <Icon ios="chevron.right" md="chevron_right" size={20} color={c.muted} />;
  return <Icon ios={expanded ? 'chevron.up' : 'chevron.down'} md={expanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} size={20} color={c.muted} />;
}

function RowEnd({ trailing, chevron, expanded, busy }: { trailing?: ReactNode; chevron?: boolean; expanded?: boolean; busy?: boolean }) {
  const c = useColors();
  const st = useStyles();
  return (
    <>
      {isText(trailing) ? <Text style={st.trailing}>{trailing}</Text> : trailing ? <View style={st.trailingBox}>{trailing}</View> : null}
      {busy ? <ActivityIndicator size="small" color={c.secondary} /> : null}
      {(chevron || expanded !== undefined) && !busy ? <RowArrow expanded={expanded} /> : null}
    </>
  );
}

function RowPressable({ children, style, disabled, busy, checked, expanded, onPress, onLongPress, ...a11y }: {
  children: ReactNode;
  style: StyleProp<ViewStyle>;
  disabled?: boolean;
  busy?: boolean;
  checked?: boolean;
  expanded?: boolean;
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
      disabled={disabled} aria-disabled={!!disabled} aria-busy={busy} aria-checked={checked} aria-expanded={expanded}
      android_ripple={{ color: c.hairline, foreground: true }} style={style}>
      <RowHighlight opacity={opacity} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionBlock: { marginTop: space[32] - SCREEN_GAP, gap: space[4] },
  footnote: { marginTop: space[8] },
  frame: { borderBottomWidth: 1 },
  time: { minWidth: 52 },
});

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    main: {
      flexGrow: 1,
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      minHeight: 56,
      paddingVertical: space[12],
    },
    twoLines: { minHeight: 68 },
    dense: { minHeight: 60, paddingVertical: 6 },
    alignTop: { alignItems: 'flex-start' },
    text: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', gap: 1 },
    top: { justifyContent: 'flex-start' },
    title: { ...type.rowTitle, color: c.ink },
    plainTitle: { ...type.body, ...sys.medium, color: c.ink },
    meta: { ...type.meta, color: c.secondary },
    metaArrow: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
    shrink: { flexShrink: 1 },
    status: { marginTop: 1, alignItems: 'flex-start' },
    trailing: { ...type.meta, color: c.secondary, textAlign: 'right', flexShrink: 1, maxWidth: '45%' },
    trailingBox: { flexShrink: 1, maxWidth: '50%', alignItems: 'flex-end' },
    withAction: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
    // At the right on its own line too, so that the actions of a list stay under each other.
    action: { flexShrink: 0, maxWidth: '100%', marginStart: 'auto', paddingStart: space[12], paddingVertical: 6 },
    footer: { paddingBottom: space[16] },
    count: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: 52, paddingVertical: 10 },
    countLabel: { ...type.body, ...sys.medium, color: c.ink, flex: 1 },
    pair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space[16], rowGap: 1 },
    label: { ...type.body, color: c.ink, flexShrink: 1 },
    value: { ...type.body, color: c.secondary, flexShrink: 1 },
    valueStrong: { ...sys.bold, color: c.ink },
    track: { width: 50, height: 30, borderRadius: 15, padding: 2 },
    off: { opacity: 0.5 },
    thumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.onBlue },
    thumbOn: { marginLeft: 20 },
  }),
);
