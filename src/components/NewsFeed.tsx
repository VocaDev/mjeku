import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Segmented } from '@/components/ui';
import { NEWS_SOURCES, SCOPE_LABEL, type NewsItem, type NewsScope } from '@/data/news';
import { useNews } from '@/data/useNews';
import { hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useNow } from '@/lib/useNow';
import { f } from '@/theme';

// Story covers stay dark in both themes, like a video feed.
const INK = '#14211B';
const AMBER = '#F2A007';
const WHITE = '#FFFFFF';

const COVER: Record<NewsScope, string> = {
  kosove: '#0B6B3A',
  rajoni: '#2563C9',
  bote: INK,
};

const FILTERS: (NewsScope | 'all')[] = ['all', 'kosove', 'rajoni', 'bote'];

type Row = { kind: 'story'; item: NewsItem } | { kind: 'end' };

function newsAgo(t: number, now: number) {
  if (!t) return '';
  const min = Math.max(0, Math.floor((now - t) / 60_000));
  if (min < 1) return 'tani';
  if (min < 60) return `para ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? 'para 1 ore' : `para ${h} orësh`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'dje' : `para ${d} ditësh`;
}

/** Full-screen vertical feed of live health news (swipe up for the next story), TikTok / Reels style. */
export function NewsFeed() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const now = useNow();
  const { items, updatedAt, failed, loading, refresh } = useNews(focused);
  const [height, setHeight] = useState(0);
  const [filter, setFilter] = useState<NewsScope | 'all'>('all');
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState<Set<string>>(new Set());

  const stories = items.filter((n) => filter === 'all' || n.scope === filter);
  const rows: Row[] = [...stories.map((item) => ({ kind: 'story' as const, item })), { kind: 'end' }];

  const toggle = (set: Set<string>, id: string, force?: boolean) => {
    const next = new Set(set);
    if (force ?? !next.has(id)) next.add(id);
    else next.delete(id);
    return next;
  };

  const firstLoad = !items.length && (loading || !updatedAt);

  return (
    <View style={st.root} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {focused ? <StatusBar style="light" /> : null}

      {firstLoad ? (
        <View style={st.center}>
          <ActivityIndicator color={WHITE} size="large" />
          <Text style={st.centerText}>Po marr lajmet e fundit…</Text>
        </View>
      ) : height > 0 ? (
        <FlatList
          key={filter}
          data={rows}
          keyExtractor={(r) => (r.kind === 'story' ? r.item.id : 'end')}
          pagingEnabled
          snapToInterval={height}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={WHITE} />}
          renderItem={({ item: row, index }) =>
            row.kind === 'story' ? (
              <Story
                item={row.item}
                now={now}
                height={height}
                topInset={insets.top}
                bottomInset={insets.bottom}
                position={`${index + 1} / ${stories.length}`}
                liked={liked.has(row.item.id)}
                saved={saved.has(row.item.id)}
                onLike={(force) => setLiked((s) => toggle(s, row.item.id, force))}
                onSave={() => setSaved((s) => toggle(s, row.item.id))}
              />
            ) : (
              <EndCard
                height={height}
                bottomInset={insets.bottom}
                empty={!stories.length}
                updatedAt={updatedAt}
                failed={failed}
                loading={loading}
                onRefresh={refresh}
              />
            )
          }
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
  now,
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
  now: number;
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
    const t = Date.now();
    if (t - lastTap.current < 300) {
      onLike(true);
      haptic.light();
      setBurst(true);
      setTimeout(() => setBurst(false), 700);
    }
    lastTap.current = t;
  };

  // Long real headlines get a smaller size, so the story still fits the screen.
  const titleSize = item.title.length > 110 ? 24 : item.title.length > 70 ? 28 : 34;
  const canExpand = item.summary.length > 150;

  return (
    <Pressable onPress={onTap} style={[st.story, { height, backgroundColor: COVER[item.scope] }]}>
      {/* Big scope word as a watermark, in the "box label" spirit. */}
      <Text style={[st.watermark, { top: topInset + 50 }]} numberOfLines={1}>
        {SCOPE_LABEL[item.scope]}
      </Text>

      {burst ? (
        <View style={st.burst} pointerEvents="none">
          <Icon ios="heart.fill" md="favorite" size={110} color={WHITE} />
        </View>
      ) : null}

      {/* Bottom padding keeps the text clear of the floating tab bar. */}
      <View style={[st.bottom, { paddingBottom: bottomInset + 72 }]}>
        <View style={{ flex: 1, gap: 10 }}>
          <View style={st.tags}>
            <Text style={st.tag}>{SCOPE_LABEL[item.scope]}</Text>
            <Text style={[st.tag, st.tagSoft]}>{item.category}</Text>
            {item.lang === 'en' ? <Text style={[st.tag, st.tagSoft]}>Anglisht</Text> : null}
          </View>
          <Text style={[st.title, { fontSize: titleSize, lineHeight: titleSize + 4 }]} maxFontSizeMultiplier={1.2}>
            {item.title}
          </Text>
          {item.summary ? (
            <Pressable
              onPress={() => canExpand && setExpanded((e) => !e)}
              disabled={!canExpand}
              accessibilityRole={canExpand ? 'button' : undefined}>
              <Text style={st.summary} numberOfLines={expanded ? undefined : 3}>
                {item.summary}
              </Text>
              {canExpand ? <Text style={st.more}>{expanded ? 'Më pak' : 'Më shumë'}</Text> : null}
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => WebBrowser.openBrowserAsync(item.url)}
            accessibilityRole="link"
            accessibilityLabel={`Lexo në ${item.source}`}
            style={({ pressed }) => [st.read, pressed && { opacity: 0.8 }]}>
            <Text style={st.readText}>Lexo në {item.source}</Text>
            <Icon ios="arrow.up.right" md="open_in_new" size={16} color={INK} />
          </Pressable>
          <Text style={st.meta}>
            {[item.source, newsAgo(item.publishedAt, now), position].filter(Boolean).join(' · ')}
          </Text>
        </View>

        <View style={st.rail}>
          <RailButton
            label={liked ? 'Pëlqyer' : 'Pëlqeje'}
            onPress={() => {
              if (!liked) haptic.light();
              onLike();
            }}
            a11y={liked ? 'Hiq pëlqimin' : 'Pëlqeje'}>
            <Icon ios={liked ? 'heart.fill' : 'heart'} md="favorite" size={30} color={liked ? '#FF4D5E' : WHITE} />
          </RailButton>
          <RailButton label={saved ? 'Ruajtur' : 'Ruaje'} onPress={onSave} a11y="Ruaje lajmin">
            <Icon ios={saved ? 'bookmark.fill' : 'bookmark'} md="bookmark" size={28} color={saved ? AMBER : WHITE} />
          </RailButton>
          <RailButton
            label="Ndaje"
            a11y="Ndaje lajmin"
            onPress={() => Share.share({ message: `${item.title}\n${item.url}\n\nNga aplikacioni Mjeku` })}>
            <Icon ios="square.and.arrow.up" md="share" size={28} color={WHITE} />
          </RailButton>
        </View>
      </View>
    </Pressable>
  );
}

/** The last card: where the news comes from, when it was updated, and that it isn't medical advice. */
function EndCard({
  height,
  bottomInset,
  empty,
  updatedAt,
  failed,
  loading,
  onRefresh,
}: {
  height: number;
  bottomInset: number;
  empty: boolean;
  updatedAt: number | null;
  failed: string[];
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <View style={[st.story, st.end, { height, paddingBottom: bottomInset + 72 }]}>
      <Text style={st.endTitle}>{empty ? 'Asnjë lajm këtu' : 'Kaq për tani'}</Text>
      <Text style={st.summary}>
        {empty
          ? 'Lajmet nuk u ngarkuan ose nuk ka lajme të reja për këtë zgjedhje. Kontrollo internetin dhe provo përsëri.'
          : `Përditësuar në ${updatedAt ? hhmm(updatedAt) : '…'}. Lajmet rifreskohen vetë çdo 10 minuta, ose tërhiqe poshtë në krye.`}
      </Text>
      <Text style={st.meta}>Burimet: {NEWS_SOURCES.map((s) => s.name).join(', ')}.</Text>
      {failed.length ? <Text style={st.meta}>Nuk u lexuan këtë herë: {failed.join(', ')}.</Text> : null}
      <Text style={st.meta}>
        Çdo lajm vjen nga burimi i vet, me lidhje te origjinali. Lajmet nuk janë këshillë mjekësore: për shëndetin tënd
        pyet mjekun ose farmacistin.
      </Text>
      <Pressable
        onPress={onRefresh}
        disabled={loading}
        accessibilityRole="button"
        style={({ pressed }) => [st.read, (pressed || loading) && { opacity: 0.7 }]}>
        <Text style={st.readText}>{loading ? 'Po rifreskohet…' : 'Rifresko tani'}</Text>
      </Pressable>
    </View>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  centerText: { fontFamily: f.bodyBold, fontSize: 16, color: WHITE },
  story: { width: '100%', justifyContent: 'flex-end', overflow: 'hidden' },
  end: { backgroundColor: INK, padding: 24, gap: 14 },
  endTitle: { fontFamily: f.display, fontSize: 40, lineHeight: 44, color: WHITE, textTransform: 'uppercase' },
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
  tags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: {
    fontFamily: f.bodyBold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: INK,
    backgroundColor: WHITE,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  tagSoft: { color: WHITE, backgroundColor: 'rgba(255,255,255,0.18)' },
  title: { fontFamily: f.display, color: WHITE },
  summary: { fontFamily: f.body, fontSize: 17, lineHeight: 24, color: 'rgba(255,255,255,0.92)' },
  more: { fontFamily: f.bodyBold, fontSize: 15, color: WHITE, marginTop: 4 },
  read: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: WHITE,
    borderRadius: 999,
    paddingHorizontal: 14,
    minHeight: 40,
  },
  readText: { fontFamily: f.bodyBold, fontSize: 15, color: INK },
  meta: { fontFamily: f.body, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.7)' },
  rail: { gap: 20, alignItems: 'center', paddingBottom: 6 },
  railBtn: { alignItems: 'center', gap: 3, minWidth: 48 },
  railText: { fontFamily: f.bodyBold, fontSize: 12, color: WHITE },
});
