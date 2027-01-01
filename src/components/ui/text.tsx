import { type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { makeStyles, space, sys, type } from '@/theme';
import { useWordFit } from './fit';

/** For `useWordFit`. */
export const TITLE = { fontSize: type.title.fontSize, maxScale: 1.3 };

type TextProps = { children: ReactNode; style?: StyleProp<TextStyle> };

/** The gap a `Screen` puts between its children. */
export const SCREEN_GAP = 10;

/** 30 semibold: the title of a sheet or a pushed screen. A tab's root uses `TopTitle` (nav.tsx) instead. */
export function Title({ children, style, beside }: TextProps & {
  /** The width of what stands next to it, with the gap. */
  beside?: number;
}) {
  const st = useStyles();
  const fit = useWordFit(typeof children === 'string' ? children : '', TITLE, beside);
  return (
    <Text style={[st.title, fit.style, style]} maxFontSizeMultiplier={TITLE.maxScale} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** 17 regular: a paragraph. */
export function Body({ children, style }: TextProps) {
  const st = useStyles();
  return <Text style={[st.body, style]}>{children}</Text>;
}

/** 15 regular in `secondary`: one line of facts, joined by a comma: "900 m, hapur deri 20:00". */
export function Meta({ children, style }: TextProps) {
  const st = useStyles();
  return <Text style={[st.meta, style]}>{children}</Text>;
}

/** 14 regular in `muted`: a note under a group. */
export function Footnote({ children, style }: TextProps) {
  const st = useStyles();
  return <Text style={[st.footnote, style]}>{children}</Text>;
}

/** The heading row itself, without the space around it. `Section` and `SectionTitle` place it. */
export function SectionHeading({ children, count, right }: {
  children: ReactNode;
  count?: number | string;
  right?: ReactNode;
}) {
  const st = useStyles();
  return (
    <View style={st.sectionRow}>
      <Text style={st.section} maxFontSizeMultiplier={1.4} accessibilityRole="header">
        {children}
        {count !== undefined ? <Text style={st.count}>{'  '}{count}</Text> : null}
      </Text>
      {right}
    </View>
  );
}

/**
 * A section title straight in a `Screen`: 32 above, 4 below. Prefer `Section`, which also holds the group and its
 * footnote; use this one when the rows under it are virtualized (a FlatList).
 */
export function SectionTitle(props: { children: ReactNode; count?: number | string; right?: ReactNode }) {
  const st = useStyles();
  return (
    <View style={st.sectionSpace}>
      <SectionHeading {...props} />
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    title: { ...type.title, color: c.ink, flexShrink: 1 },
    body: { ...type.body, color: c.ink, flexShrink: 1 },
    meta: { ...type.meta, color: c.secondary, flexShrink: 1 },
    footnote: { ...type.footnote, color: c.muted, flexShrink: 1 },
    sectionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: space[12],
    },
    sectionSpace: { marginTop: space[32] - SCREEN_GAP, marginBottom: space[4] - SCREEN_GAP },
    section: { ...type.section, color: c.ink, flexShrink: 1 },
    count: { ...type.meta, ...sys.medium, color: c.secondary },
  }),
);
