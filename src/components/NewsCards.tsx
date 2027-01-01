// Health news as rows with the picture the source itself publishes. A story without a picture is only words: no tile in its place.
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/press';
import type { NewsItem } from '@/data/news';
import { makeStyles, palettes, radius, space, type } from '@/theme';

export function newsAgo(t: number, now: number) {
  if (!t) return '';
  const min = Math.max(0, Math.floor((now - t) / 60_000));
  if (min < 1) return 'tani';
  if (min < 60) return `para ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? 'para 1 ore' : `para ${h} orësh`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'dje' : `para ${d} ditësh`;
}

export const hasMedia = (n: NewsItem) => !!(n.image || n.video?.thumbnail);

/** Opens the story, or the video, in the in-app browser. Rejects when it can't. */
export function openNews(item: NewsItem) {
  return WebBrowser.openBrowserAsync(item.video?.url ?? item.url);
}

/** Stories with a picture first (up to `count`), then the rest, each group newest first. */
export function pickMedia(items: NewsItem[], count: number): NewsItem[] {
  return [...items.filter(hasMedia), ...items.filter((n) => !hasMedia(n))].slice(0, count);
}

const facts = (item: NewsItem, now: number) =>
  [item.video ? 'Video' : '', item.source, item.lang === 'en' ? 'anglisht' : '', newsAgo(item.publishedAt, now)].filter(Boolean).join(', ');

/** The story's photo or video still. Nothing when it has none, or when it doesn't load. */
function Picture({ item, large }: { item: NewsItem; large?: boolean }) {
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  const [broken, setBroken] = useState(false);
  const uri = item.image ?? item.video?.thumbnail;
  if (!uri || broken) return null;
  return (
    <View style={[st.picture, large ? st.large : st.small]} aria-hidden importantForAccessibility="no-hide-descendants">
      <Image source={{ uri }} contentFit="cover" transition={reducedMotion ? 0 : 160} recyclingKey={item.id}
        onError={() => setBroken(true)} style={StyleSheet.absoluteFill} />
      {item.video ? (
        <View style={st.play}><Icon ios="play.fill" md="play_arrow" size={large ? 28 : 20} color={palettes.light.surface} /></View>
      ) : null}
    </View>
  );
}

/** One story. `large`: the picture over the words, for the first one of the news screen. */
export function NewsStory({ item, now, large, onPress }: { item: NewsItem; now: number; large?: boolean; onPress: () => void }) {
  const st = useStyles();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${item.title}. ${facts(item, now)}`} onPress={onPress}
      style={({ pressed }) => [large ? st.lead : st.row, pressed && st.pressed]}>
      {large ? <Picture item={item} large /> : null}
      <View style={large ? st.leadWords : st.words}>
        <Text style={large ? st.leadTitle : st.title} numberOfLines={4} maxFontSizeMultiplier={1.4}>{item.title}</Text>
        <Text style={st.facts}>{facts(item, now)}</Text>
      </View>
      {large ? null : <Picture item={item} />}
    </Pressable>
  );
}

export function NewsList({ items, now, onOpen }: { items: NewsItem[]; now: number; onOpen: (item: NewsItem) => void }) {
  return <View>{items.map((item) => <NewsStory key={item.id} item={item} now={now} onPress={() => onOpen(item)} />)}</View>;
}

const useStyles = makeStyles((c) => StyleSheet.create({
  pressed: { opacity: 0.6 },
  picture: { backgroundColor: c.raised, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // The first picture goes from edge to edge, over the 20 of `Screen`.
  large: { aspectRatio: 16 / 9, marginHorizontal: -space[20] },
  small: { width: 96, height: 72, borderRadius: radius.rowButton, borderCurve: 'continuous' },
  play: {
    padding: space[8], borderRadius: radius.rowButton, borderCurve: 'continuous', backgroundColor: palettes.light.ink,
  },
  lead: { borderBottomWidth: 1, borderColor: c.hairline },
  leadWords: { paddingVertical: space[16], gap: space[4] },
  leadTitle: { ...type.blockTitle, color: c.ink },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: space[16], borderBottomWidth: 1, borderColor: c.hairline },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...type.rowTitle, color: c.ink },
  facts: { ...type.meta, color: c.secondary },
}));
