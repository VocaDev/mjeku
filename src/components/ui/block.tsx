// "Tani": the one dark block of a screen, with the thing to do now, and the line at the very top of a home screen.
import { createContext, isValidElement, use, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { makeStyles, space, sys, touch, type, useColors } from '@/theme';
import { Button, ButtonPair } from './button';
import { useWordFit } from './fit';
import { FormIcon } from './form-icon';
import { Ground } from './ground';
import { Icon, type IconName } from './icon';
import { Pressable } from './press';

/** Set by `Screen` for its `block`: it lies at the top edge and carries the `bar`. */
export const BlockEdgeContext = createContext<{ tone: 'green' | 'blue'; bar?: ReactNode } | null>(null);

export type BlockAction = {
  /** A verb: "Trego kodin", "E kemi". */
  label: string;
  onPress: () => void;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  /** Say the object when the label alone is not enough: "E kemi Insulinë Lantus". */
  accessibilityLabel?: string;
};

/**
 * What to do now: a title, at most three short lines, one or two buttons. At most one per screen, and none when there is
 * nothing to do. As the `block` of a `Screen` it fills the top edge; anywhere else it is a band from side to side.
 */
export function NowBlock({ title, kicker, lines, form, picture, action, secondary, tone, children }: {
  /** "Bari yt është gati", "A e keni Insulinë Lantus?", "Teuta H." */
  title: string;
  /** One line above the title: "Tani, 10:00 deri 10:30". */
  kicker?: string;
  /** Under the title. One fact per line; a missing one is skipped. */
  lines?: (string | null | undefined | false)[];
  /** The medicine's form: its drawing stands at the right. */
  form?: string;
  /** Another picture at the right instead, e.g. an `Avatar`. */
  picture?: ReactNode;
  /** The white button. */
  action?: BlockAction;
  /** The outlined button beside it. */
  secondary?: BlockAction;
  /** `blue` for the doctor. Inside a `Screen tone="blue"` it is already set. */
  tone?: 'green' | 'blue';
  /** Rarely: something between the lines and the buttons, e.g. a `Notice` after a failure. */
  children?: ReactNode;
}) {
  const edge = use(BlockEdgeContext);
  const color = tone ?? edge?.tone ?? 'green';
  return (
    <Ground on={color === 'blue' ? 'blockDoctor' : 'block'} style={[styles.block, edge ? styles.atTop : styles.band]}>
      {edge?.bar}
      <View style={styles.content}>
        <View style={styles.head}>
          <View style={styles.words}>
            {kicker ? <Line>{kicker}</Line> : null}
            <BlockTitle large={!!edge} beside={picture ? 52 + space[12] : form ? (edge ? 80 : 64) + space[12] : 0}>{title}</BlockTitle>
            {lines?.some(Boolean) ? (
              <View style={styles.lines}>{lines.map((line, i) => (line ? <Line key={i}>{line}</Line> : null))}</View>
            ) : null}
          </View>
          {picture ?? (form ? <FormIcon form={form} size={edge ? 80 : 64} /> : null)}
        </View>
        {children}
        {action || secondary ? (
          <ButtonPair>
            {action ? <Button variant="green" {...action} /> : null}
            {secondary ? <Button variant="outline" {...secondary} /> : null}
          </ButtonPair>
        ) : null}
      </View>
    </Ground>
  );
}

function BlockTitle({ children, large, beside }: { children: string; large: boolean; beside: number }) {
  const c = useColors();
  const look = large ? type.title : type.blockTitle;
  const fit = useWordFit(children, { fontSize: look.fontSize, maxScale: 1.3 }, beside);
  return (
    <Text style={[look, fit.style, { color: c.ink }]} maxFontSizeMultiplier={1.3} accessibilityRole="header">
      {children}
    </Text>
  );
}

function Line({ children }: { children: string }) {
  const c = useColors();
  return <Text style={[type.body, { color: c.secondary }]}>{children}</Text>;
}

/**
 * The line at the top of a home screen, in `<Screen bar={…}>`: where or when at the left, one or two actions at the right.
 * On a block it turns white by itself.
 */
export function TopBar({ title, onPress, expanded, accessibilityLabel, right }: {
  /** "Mitrovicë, qendër", "Barnatorja Qendra", "E hënë, 28 dhjetor". */
  title: string;
  /** The title opens something: it gets a small arrow. */
  onPress?: () => void;
  /** What it opens is open now. */
  expanded?: boolean;
  accessibilityLabel?: string;
  /** `HeaderAction`s or the bell. */
  right?: ReactNode;
}) {
  const st = useStyles();
  const text = <Text style={st.barTitle} maxFontSizeMultiplier={1.3} numberOfLines={2}>{title}</Text>;
  return (
    <View style={st.bar}>
      {onPress ? (
        <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} aria-expanded={expanded} onPress={onPress}
          style={({ pressed }) => [st.barButton, pressed && st.pressed]}>
          {text}
          <Icon ios={expanded ? 'chevron.up' : 'chevron.down'} md={expanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} size={18} />
        </Pressable>
      ) : (
        <View style={st.barButton} accessible={Platform.OS !== 'web'} accessibilityLabel={accessibilityLabel}>{text}</View>
      )}
      {right ? <View style={isValidElement<{ label?: string }>(right) && !right.props.label && styles.barIcon}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingBottom: space[24] },
  atTop: { paddingTop: 0 },
  // Out to both edges of the screen, over the 20 of `Screen` and `SheetBody`.
  band: { marginHorizontal: -space[20], paddingTop: space[20] },
  content: { paddingHorizontal: space[20], gap: space[20] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  words: { flex: 1 },
  lines: { marginTop: 6 },
  // An icon alone: the drawing ends at the margin, not its touch area.
  barIcon: { marginRight: -space[12] },
});

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16],
      minHeight: touch.row, paddingHorizontal: space[20], marginBottom: space[8],
    },
    barButton: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minHeight: touch.row },
    barTitle: { ...sys.bold, fontSize: 16, lineHeight: 22, color: c.ink, flexShrink: 1 },
    pressed: { opacity: 0.6 },
  }),
);
