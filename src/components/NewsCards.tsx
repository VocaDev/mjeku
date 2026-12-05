// News cards with pictures: a large hero card and compact rows. Used by the home "Lajme" section and the news screen.
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Icon } from '@/components/ui';
import type { NewsItem } from '@/data/news';
import { cardShadow, makeStyles, radius, sys, type, useColors, type Palette } from '@/theme';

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
  const withMedia = items.filter(hasMedia);
  const without = items.filter((n) => !hasMedia(n));
  return [...withMedia, ...without].slice(0, count);
}

const meta = (item: NewsItem, now: number) => [item.source, newsAgo(item.publishedAt, now)].filter(Boolean).join(' · ');

const label = (item: NewsItem, now: number) =>
  `${item.video ? 'Video: ' : ''}${item.title}, ${meta(item, now)}`;

// A source without a picture gets a tile in a colour of its own, with its first letter.
const TILES = (c: Palette) => [
  { bg: c.greenSoft, fg: c.greenText },
  { bg: c.blueSoft, fg: c.blueText },
  { bg: c.amberSoft, fg: c.amberText },
];
const tileFor = (c: Palette, sourceId: string) => {
  let h = 0;
  for (const ch of sourceId) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return TILES(c)[h % 3];
};

/** The picture of a story: its photo or video thumbnail, or the source's tile when it has none (or the picture fails). */
function Media({ item, compact }: { item: NewsItem; compact?: boolean }) {
  const c = useColors();
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  const [broken, setBroken] = useState(false);
  const uri = item.image ?? item.video?.thumbnail;
  const tile = tileFor(c, item.sourceId);

  return (
    <View style={[st.media, compact ? st.mediaCompact : st.mediaHero]}>
      {uri && !broken ? (
        <Image
          source={{ uri }}
          contentFit="cover"
          transition={reducedMotion ? 0 : 220}
          recyclingKey={item.id}
          accessible={false}
          onError={() => setBroken(true)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, st.tile, { backgroundColor: tile.bg }]}>
          <Text style={[st.initial, { color: tile.fg, fontSize: compact ? 34 : 64 }]} aria-hidden>
            {item.source.charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      {item.video ? (
        <>
          <View style={[st.play, compact ? st.playCompact : null]} aria-hidden>
            <Icon ios="play.fill" md="play_arrow" size={compact ? 16 : 24} color="#FFFFFF" />
          </View>
          <View style={st.pill} aria-hidden>
            <Text style={st.pillText} maxFontSizeMultiplier={1.2}>Video</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** The first story: a large 16:9 picture with the headline under it. */
export function NewsHero({ item, now, onPress }: { item: NewsItem; now: number; onPress: () => void }) {
  const st = useStyles();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label(item, now)}
      onPress={onPress}
      style={({ pressed }) => [st.card, pressed && st.pressed]}>
      <Media item={item} />
      <View style={st.heroText}>
        <Text style={st.heroTitle} numberOfLines={3} maxFontSizeMultiplier={1.3}>{item.title}</Text>
        <Text style={st.meta} numberOfLines={1}>{meta(item, now)}</Text>
      </View>
    </Pressable>
  );
}

/** A story in a list: a 2-line headline on the left, a small picture on the right. */
export function NewsRow({ item, now, onPress }: { item: NewsItem; now: number; onPress: () => void }) {
  const st = useStyles();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label(item, now)}
      onPress={onPress}
      style={({ pressed }) => [st.row, pressed && st.pressed]}>
      <View style={st.rowText}>
        <Text style={st.rowTitle} numberOfLines={2} maxFontSizeMultiplier={1.3}>{item.title}</Text>
        <Text style={st.meta} numberOfLines={1}>{meta(item, now)}</Text>
      </View>
      <Media item={item} compact />
    </Pressable>
  );
}

/** A list of rows in one rounded surface, with hairlines between them. */
export function NewsList({ items, now, onOpen }: { items: NewsItem[]; now: number; onOpen: (item: NewsItem) => void }) {
  const st = useStyles();
  if (!items.length) return null;
  return (
    <View style={st.list}>
      {items.map((item, index) => (
        <View key={item.id}>
          {index > 0 ? <View style={st.divider} aria-hidden /> : null}
          <NewsRow item={item} now={now} onPress={() => onOpen(item)} />
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  card: {
    backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', ...cardShadow(c),
  },
  pressed: { opacity: 0.7 },
  media: { backgroundColor: c.skeleton, overflow: 'hidden' },
  mediaHero: { width: '100%', aspectRatio: 16 / 9 },
  mediaCompact: { width: 104, height: 78, borderRadius: 12, borderCurve: 'continuous', flexShrink: 0 },
  tile: { alignItems: 'center', justifyContent: 'center' },
  initial: { ...sys.heavy },
  play: {
    position: 'absolute', top: '50%', left: '50%', width: 52, height: 52, marginTop: -26, marginLeft: -26,
    borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', paddingLeft: 3,
  },
  playCompact: { width: 32, height: 32, marginTop: -16, marginLeft: -16, borderRadius: 16, paddingLeft: 2 },
  pill: {
    position: 'absolute', left: 8, bottom: 8, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.68)',
    paddingHorizontal: 9, paddingVertical: 3,
  },
  pillText: { ...type.pill, fontSize: 12, color: '#FFFFFF' },
  heroText: { padding: 16, gap: 6 },
  heroTitle: { ...type.title, fontSize: 22, lineHeight: 28, color: c.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, minHeight: 78 + 28 },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  rowTitle: { ...type.body, ...sys.bold, color: c.ink },
  meta: { ...type.meta, color: c.muted },
  list: {
    backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', ...cardShadow(c),
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginHorizontal: 14 },
}));
