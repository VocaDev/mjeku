// The four states every screen needs besides its content: loading, empty, error and offline. Text first, left-aligned.
import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { makeStyles, radius, space, sys, touch, type, useColors } from '@/theme';
import { Button, type ButtonVariant } from './button';
import { Group, Row } from './group';
import { Icon } from './icon';
import { Pressable } from './press';

/** Quiet grey rows in the shape of the list that is coming. They don't move. */
export function LoadingRows({ count = 4, leading }: {
  count?: number;
  /** The picture the real rows have. */
  leading?: 'thumb' | 'avatar';
}) {
  const st = useStyles();
  return (
    <View role="status" accessible accessibilityLabel="Po ngarkohet" aria-busy>
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <Group>
          {Array.from({ length: count }, (_, i) => (
            <Row
              key={i}
              leading={leading ? <View style={leading === 'avatar' ? st.avatar : st.thumb} /> : undefined}
              title={<View style={[st.bar, { width: i % 2 ? '46%' : '62%' }]} />}
              meta={<View style={[st.barSmall, { width: i % 2 ? '70%' : '54%' }]} />}
            />
          ))}
        </Group>
      </View>
    </View>
  );
}

/** Nothing here yet: say it, say what to do, and give the one action. */
export function EmptyState({ title, text, actionLabel, onAction, tone = 'green', secondaryLabel, onSecondary }: {
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Blue on doctor screens. */
  tone?: 'green' | 'blue';
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <StateText title={title} text={text}>
      {actionLabel && onAction ? <Button label={actionLabel} variant={tone} onPress={onAction} /> : null}
      {secondaryLabel && onSecondary ? <Button label={secondaryLabel} variant="text" tone={tone} onPress={onSecondary} /> : null}
    </StateText>
  );
}

/** It didn't load, and there is nothing older to show. With older data on screen use `OfflineNote` instead. */
export function ErrorState({
  onRetry,
  title = "S'u ngarkua",
  text = 'Kontrollo internetin dhe provo përsëri.',
  busy,
}: {
  onRetry: () => void;
  title?: string;
  text?: string;
  /** The retry is running. */
  busy?: boolean;
  /** @deprecated Ignored: "Provo përsëri" is always tonal, because the filled button belongs to the screen's own action. */
  actionVariant?: ButtonVariant;
}) {
  return (
    <StateText title={title} text={text} alert>
      <Button label="Provo përsëri" variant="tonal" busy={busy} onPress={onRetry} />
    </StateText>
  );
}

function StateText({ title, text, alert, children }: { title: string; text?: string; alert?: boolean; children: ReactNode }) {
  const st = useStyles();
  return (
    <View style={st.state} role={alert ? 'alert' : undefined} accessibilityLiveRegion={alert ? 'polite' : undefined}>
      <Text style={st.stateTitle} accessibilityRole="header" maxFontSizeMultiplier={1.4}>{title}</Text>
      {text ? <Text style={st.stateText}>{text}</Text> : null}
      <View style={st.stateActions}>{children}</View>
    </View>
  );
}

/** One line above content that may be old: the last refresh failed, but the data from before is still on screen. */
export function OfflineNote({ text = 'Pa internet. Po sheh të dhënat e fundit.', onRetry }: { text?: string; onRetry?: () => void }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={st.offline} accessibilityLiveRegion="polite">
      <Icon ios="wifi.slash" md="wifi_off" size={18} color={c.secondary} />
      <Text style={st.offlineText}>{text}</Text>
      {onRetry ? <Button label="Provo përsëri" variant="text" size="small" onPress={onRetry} /> : null}
    </View>
  );
}

/**
 * A line about something on the screen. Only an error has a box around it. `info` is plain text and `warn` is amber text:
 * put them right under what they explain.
 */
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
  const color = tone === 'error' ? c.red : tone === 'warn' ? c.amberText : c.secondary;
  return (
    <View style={tone === 'error' ? st.errorBox : st.note} role={tone === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite">
      <View style={st.noteRow}>
        {tone !== 'info' ? (
          <View style={st.noteIcon}><Icon ios="exclamationmark.circle.fill" md="error" size={18} color={color} /></View>
        ) : null}
        <Text style={[st.noteText, { color }]}>{text}</Text>
        {onClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Mbyll" onPress={onClose} style={st.noteClose}>
            <Icon ios="xmark" md="close" size={20} color={c.secondary} />
          </Pressable>
        ) : null}
      </View>
      {actionLabel && onAction ? <Button label={actionLabel} variant="text" size="small" style={st.noteAction} onPress={onAction} /> : null}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    thumb: { width: 44, height: 44, borderRadius: radius.rowButton, backgroundColor: c.raised },
    avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.raised },
    bar: { height: 14, marginVertical: 4, borderRadius: 4, backgroundColor: c.raised },
    barSmall: { height: 12, marginVertical: 4, borderRadius: 4, backgroundColor: c.raised },
    state: { alignItems: 'flex-start', gap: space[4], paddingVertical: space[16] },
    stateTitle: { ...type.section, color: c.ink },
    stateText: { ...type.body, color: c.secondary },
    stateActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8], marginTop: space[12] },
    offline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[8], minHeight: touch.hit },
    offlineText: { ...type.meta, color: c.secondary, flexShrink: 1, flexGrow: 1, flexBasis: 200 },
    note: { gap: 0 },
    errorBox: { borderWidth: 1, borderColor: c.hairline, borderRadius: radius.control, borderCurve: 'continuous', backgroundColor: c.surface, padding: space[16] },
    noteRow: { flexDirection: 'row', gap: space[8] },
    noteIcon: { paddingTop: 1 },
    noteText: { ...type.meta, ...sys.regular, flex: 1 },
    noteAction: { alignSelf: 'flex-start' },
    // Beside the first line; the sign itself ends at the right margin.
    noteClose: { width: touch.hit, height: touch.hit, alignItems: 'center', justifyContent: 'center', marginTop: -14, marginRight: -14, marginBottom: -14 },
  }),
);
