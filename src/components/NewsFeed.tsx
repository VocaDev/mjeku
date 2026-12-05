import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Segmented } from '@/components/ui';
import { NEWS, SCOPE_LABEL, type NewsItem, type NewsScope } from '@/data/news';
import { haptic } from '@/lib/haptics';
import { f } from '@/theme';

// Story covers stay dark in both themes, like a video feed.
const INK = '#14211B';
const AMBER = '#F2A007';

const COVER: Record<NewsScope, string> = {
  kosove: '#0B6B3A',
  rajoni: '#2563C9',
  bote: INK,
};

const FILTERS: (NewsScope | 'all')[] = ['all', 'kosove', 'rajoni', 'bote'];

const ago = (h: number) => (h < 1 ? 'tani' : h < 24 ? `para ${h} orësh` : `para ${Math.floor(h / 24)} ditësh`);
const count = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')}k` : String(n));

/** Full-screen vertical news feed (swipe up for the next story), TikTok / Reels style. */
export function NewsFeed() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [height, setHeight] = useState(0);
  const [filter, setFilter] = useState<NewsScope | 'all'>('all');
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState<Set<string>>(new Set());

  const items = NEWS.filter((n) => filter === 'all' || n.scope === filter);

  const toggle = (set: Set<string>, id: string, force?: boolean) => {
    const next = new Set(set);
    if (force ?? !next.has(id)) next.add(id);
    else next.delete(id);
    return next;
  };

  return (
    <View style={st.root} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {focused ? <StatusBar style="light" /> : null}

      {height > 0 ? (
        <FlatList
          key={filter}
          data={items}
          keyExtractor={(n) => n.id}
          pagingEnabled
          snapToInterval={height}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          renderItem={({ item, index }) => (
            <Story
              item={item}
              height={height}
              topInset={insets.top}
              bottomInset={insets.bottom}
              position={`${index + 1} / ${items.length}`}
              liked={liked.has(item.id)}
              saved={saved.has(item.id)}
              onLike={(force) => setLiked((s) => toggle(s, item.id, force))}
              onSave={() => setSaved((s) => toggle(s, item.id))}
            />
          )}
        />
      ) : null}

      <View style={[st.filters, { top: insets.top + 8 }]}>
        <Segmented
          values={FILTERS.map((k) => (k === 'all' ? 'Të gjitha' : SCOPE_LABEL[k]))}
          index={FILTERS.indexOf(filter)}
          onChange={(i) => setFilter(FILTERS[i])}
          forceDark
        />
      </View>
    </View>
  );
}

function Story({
  item,
  height,
  topInset,
  bottomInset,
  position,
  liked,
  saved,
  onLike,
  onSave,
}: {
  item: NewsItem;
  height: number;
  topInset: number;
  bottomInset: number;
  position: string;
  liked: boolean;
  saved: boolean;
  onLike: (force?: boolean) => void;
  onSave: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [burst, setBurst] = useState(false);
  const lastTap = useRef(0);

  // Double tap anywhere on the story = like (Instagram / TikTok habit).
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      onLike(true);
      haptic.light();
      setBurst(true);
      setTimeout(() => setBurst(false), 700);
    }
    lastTap.current = now;
  };

  return (
    <Pressable onPress={onTap} style={[st.story, { height, backgroundColor: COVER[item.scope] }]}>
      {/* Big scope word as a watermark, in the "box label" spirit. */}
      <Text style={[st.watermark, { top: topInset + 50 }]} numberOfLines={1}>
        {SCOPE_LABEL[item.scope]}
      </Text>

      {burst ? (
        <View style={st.burst} pointerEvents="none">
          <Icon ios="heart.fill" md="favorite" size={110} color="#FFFFFF" />
        </View>
      ) : null}

      {/* Bottom padding keeps the text clear of the floating tab bar. */}
      <View style={[st.bottom, { paddingBottom: bottomInset + 72 }]}>
        <View style={{ flex: 1, gap: 10 }}>
          <View style={st.tags}>
            <Text style={st.tag}>{SCOPE_LABEL[item.scope]}</Text>
            <Text style={[st.tag, st.tagSoft]}>{item.category}</Text>
          </View>
          <Text style={st.title}>{item.title}</Text>
          <Pressable onPress={() => setExpanded((e) => !e)} accessibilityRole="button">
            <Text style={st.summary} numberOfLines={expanded ? undefined : 3}>
              {item.summary}
            </Text>
            <Text style={st.more}>{expanded ? 'Më pak' : 'Lexo më shumë'}</Text>
          </Pressable>
          <Text style={st.meta}>
            {item.source} · {ago(item.hoursAgo)} · {position} · demo
          </Text>
        </View>

        <View style={st.rail}>
          <RailButton
            label={count(item.likes + (liked ? 1 : 0))}
            onPress={() => {
              if (!liked) haptic.light();
              onLike();
            }}
            a11y={liked ? 'Hiq pëlqimin' : 'Pëlqeje'}>
            <Icon
              ios={liked ? 'heart.fill' : 'heart'}
              md="favorite"
              size={30}
              color={liked ? '#FF4D5E' : '#FFFFFF'}
            />
          </RailButton>
          <RailButton label={saved ? 'Ruajtur' : 'Ruaje'} onPress={onSave} a11y="Ruaje lajmin">
            <Icon
              ios={saved ? 'bookmark.fill' : 'bookmark'}
              md="bookmark"
              size={28}
              color={saved ? AMBER : '#FFFFFF'}
            />
          </RailButton>
          <RailButton
            label="Ndaje"
            a11y="Ndaje lajmin"
            onPress={() => Share.share({ message: `${item.title}\n\n${item.summary}\n\nNga aplikacioni Mjeku` })}>
            <Icon ios="square.and.arrow.up" md="share" size={28} color="#FFFFFF" />
          </RailButton>
        </View>
      </View>
    </Pressable>
  );
}

function RailButton({
  children,
  label,
  onPress,
  a11y,
}: {
  children: ReactNode;
  label: string;
  onPress: () => void;
  a11y: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={8} style={st.railBtn}>
      {children}
      <Text style={st.railText}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: INK },
  filters: { position: 'absolute', left: 16, right: 16 },
  story: { width: '100%', justifyContent: 'flex-end', overflow: 'hidden' },
  watermark: {
    position: 'absolute',
    left: -6,
    fontFamily: f.display,
    fontSize: 150,
    lineHeight: 150,
    color: 'rgba(255,255,255,0.07)',
    textTransform: 'uppercase',
  },
  burst: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, padding: 20 },
  tags: { flexDirection: 'row', gap: 6 },
  tag: {
    fontFamily: f.bodyBold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: INK,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  tagSoft: { color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.18)' },
  title: { fontFamily: f.display, fontSize: 38, lineHeight: 40, color: '#FFFFFF', textTransform: 'uppercase' },
  summary: { fontFamily: f.body, fontSize: 17, lineHeight: 24, color: 'rgba(255,255,255,0.92)' },
  more: { fontFamily: f.bodyBold, fontSize: 15, color: '#FFFFFF', marginTop: 4 },
  meta: { fontFamily: f.body, fontSize: 13, color: 'rgba(255,255,255,0.7)' },
  rail: { gap: 20, alignItems: 'center', paddingBottom: 6 },
  railBtn: { alignItems: 'center', gap: 3, minWidth: 48 },
  railText: { fontFamily: f.bodyBold, fontSize: 12, color: '#FFFFFF' },
});
