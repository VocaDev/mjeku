import { useIsFocused } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon, LinkText, Notice, Segmented, Skeleton } from '@/components/ui';
import { NEWS_SOURCES, SCOPE_LABEL, useNews, type NewsItem, type NewsScope } from '@/data/api';
import { hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useNow } from '@/lib/useNow';
import { makeStyles, sys, touch, type, useColors } from '@/theme';

const FILTERS: (NewsScope | 'all')[] = ['all', 'kosove', 'rajoni', 'bote'];

type Row = { kind: 'story'; item: NewsItem } | { kind: 'end' };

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

/** Full-screen vertical feed of live health news (swipe up for the next story), TikTok / Reels style. */
export function NewsFeed({ onBack }: { onBack: () => void }) {
  const c = useColors();
  const st = useStyles();
  const reducedMotion = useReducedMotion();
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
    <SafeAreaView style={st.root} edges={['top', 'left', 'right']}>
      <View style={st.header}>
        <LinkText label="‹ Barnat" onPress={onBack} style={st.back} />
        <Segmented
          values={FILTERS.map((key) => key === 'all' ? 'Të gjitha' : SCOPE_LABEL[key])}
          index={FILTERS.indexOf(filter)}
          onChange={(index) => setFilter(FILTERS[index])}
        />
      </View>
      <View style={st.viewport} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
        {firstLoad ? (
          <View style={st.loading}><Skeleton /></View>
        ) : height > 0 ? (
          <FlatList
            key={filter}
            data={rows}
            keyExtractor={(r) => (r.kind === 'story' ? r.item.id : 'end')}
            pagingEnabled
            snapToInterval={height}
            decelerationRate="fast"
            disableIntervalMomentum={reducedMotion}
            showsVerticalScrollIndicator={false}
            contentInsetAdjustmentBehavior="never"
            getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={c.muted} />}
            renderItem={({ item: row, index }) =>
              row.kind === 'story' ? (
                <Story
                  item={row.item}
                  now={now}
                  height={height}
                  position={`${index + 1} / ${stories.length}`}
                  liked={liked.has(row.item.id)}
                  saved={saved.has(row.item.id)}
                  onLike={(force) => setLiked((s) => toggle(s, row.item.id, force))}
                  onSave={() => setSaved((s) => toggle(s, row.item.id))}
                />
              ) : (
                <EndCard
                  height={height}
                  empty={!stories.length}
                  offline={!items.length}
                  updatedAt={updatedAt}
                  failed={failed}
                  loading={loading}
                  onRefresh={refresh}
                />
              )
            }
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function Story({
  item,
  now,
  height,
  position,
  liked,
  saved,
  onLike,
  onSave,
}: {
  item: NewsItem;
  now: number;
  height: number;
  position: string;
  liked: boolean;
  saved: boolean;
  onLike: (force?: boolean) => void;
  onSave: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const [burst, setBurst] = useState(false);
  const lastTap = useRef(0);

  // Double tap anywhere on the story = like (Instagram / TikTok habit).
  const onTap = () => {
    const t = Date.now();
    if (t - lastTap.current < 300) {
      onLike(true);
      haptic.light();
      if (!reducedMotion) {
        setBurst(true);
        setTimeout(() => setBurst(false), 700);
      }
    }
    lastTap.current = t;
  };

  // Long real headlines get a smaller size, so the story still fits the screen.
  const titleSize = item.title.length > 110 ? 24 : item.title.length > 70 ? 28 : 34;
  const canExpand = item.summary.length > 150;

  const cover = { kosove: c.greenSoft, rajoni: c.blueSoft, bote: c.card2 }[item.scope];

  return (
    <Page height={height} backgroundColor={cover}>
      <Pressable onPress={onTap} accessible={false} style={st.story}>
        {burst ? (
          <View style={st.burst} pointerEvents="none" aria-hidden>
            <Icon ios="heart.fill" md="favorite" size={90} color={c.red} />
          </View>
        ) : null}

        <View style={st.tags}>
          <Text style={st.tag}>{SCOPE_LABEL[item.scope]}</Text>
          <Text style={st.tag}>{item.category}</Text>
          {item.lang === 'en' ? <Text style={st.tag}>Anglisht</Text> : null}
        </View>
        <Text style={[st.title, { fontSize: titleSize, lineHeight: titleSize + 4 }]} maxFontSizeMultiplier={1.3}>
          {item.title}
        </Text>
        {item.summary ? (
          <>
            <Text style={st.summary} numberOfLines={expanded ? undefined : 3}>{item.summary}</Text>
            {canExpand ? (
              <LinkText label={expanded ? 'Më pak' : 'Më shumë'} onPress={() => setExpanded((open) => !open)} style={st.back} />
            ) : null}
          </>
        ) : null}
        <Button
          label={`Lexo në ${item.source}`}
          variant="green"
          icon={<Icon ios="arrow.up.right" md="open_in_new" size={18} color={c.onGreen} />}
          onPress={() => {
            setActionError(undefined);
            void WebBrowser.openBrowserAsync(item.url).catch(() => setActionError('Lajmi s’u hap. Provo përsëri.'));
          }}
        />
        <Text style={st.meta}>
          {[item.source, newsAgo(item.publishedAt, now), position].filter(Boolean).join(' · ')}
        </Text>
        <View style={st.rail}>
          <RailButton
            label={liked ? 'Pëlqyer' : 'Pëlqeje'}
            onPress={() => {
              if (!liked) haptic.light();
              onLike();
            }}
            a11y={liked ? 'Hiq pëlqimin' : 'Pëlqeje'}>
            <Icon ios={liked ? 'heart.fill' : 'heart'} md="favorite" color={liked ? c.red : c.ink} />
          </RailButton>
          <RailButton label={saved ? 'Ruajtur' : 'Ruaje'} onPress={onSave} a11y="Ruaje lajmin">
            <Icon ios={saved ? 'bookmark.fill' : 'bookmark'} md="bookmark" color={saved ? c.amberText : c.ink} />
          </RailButton>
          <RailButton
            label="Ndaje"
            a11y="Ndaje lajmin"
            onPress={() => {
              setActionError(undefined);
              void Share.share({ message: `${item.title}\n${item.url}\n\nNga aplikacioni Mjeku` })
                .catch(() => setActionError('Lajmi s’u nda. Provo përsëri.'));
            }}>
            <Icon ios="square.and.arrow.up" md="share" color={c.ink} />
          </RailButton>
        </View>
        {actionError ? <Notice tone="error" text={actionError} /> : null}
      </Pressable>
    </Page>
  );
}

function Page({ height, backgroundColor, children }: { height: number; backgroundColor: string; children: ReactNode }) {
  const st = useStyles();
  const [contentHeight, setContentHeight] = useState(0);
  return (
    <ScrollView
      style={[st.pageViewport, { height, backgroundColor }]}
      contentContainerStyle={st.page}
      contentInsetAdjustmentBehavior="never"
      onContentSizeChange={(_, measuredHeight) => setContentHeight(measuredHeight)}
      scrollEnabled={contentHeight > height + 1}
      nestedScrollEnabled>
      {children}
    </ScrollView>
  );
}

/** The last card: where the news comes from, when it was updated, and that it isn't medical advice. */
function EndCard({
  height,
  empty,
  offline,
  updatedAt,
  failed,
  loading,
  onRefresh,
}: {
  height: number;
  empty: boolean;
  offline: boolean;
  updatedAt: number | null;
  failed: string[];
  loading: boolean;
  onRefresh: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  return (
    <Page height={height} backgroundColor={c.paper}>
      <View style={st.story}>
        <Text style={st.endTitle} maxFontSizeMultiplier={1.3}>{empty ? 'Asnjë lajm këtu' : 'Kaq për tani'}</Text>
        <Text style={st.summary}>
          {offline
            ? "Lajmet s'u ngarkuan. Kontrollo internetin."
            : empty
            ? 'S’ka lajme për këtë kategori. Zgjidh një kategori tjetër ose provo përsëri.'
            : `Përditësuar në ${updatedAt ? hhmm(updatedAt) : '…'}. Lajmet rifreskohen vetë çdo 10 minuta, ose tërhiqe poshtë në krye.`}
        </Text>
        <Text style={st.meta}>Burimet: {NEWS_SOURCES.map((source) => source.name).join(', ')}.</Text>
        {failed.length ? <Text style={st.meta}>Nuk u lexuan këtë herë: {failed.join(', ')}.</Text> : null}
        <Text style={st.meta}>
          Çdo lajm vjen nga burimi i vet, me lidhje te origjinali. Lajmet nuk janë këshillë mjekësore: për shëndetin tënd
          pyet mjekun ose farmacistin.
        </Text>
        <Button
          label={loading ? 'Po rifreskohet…' : empty ? 'Provo përsëri' : 'Rifresko tani'}
          variant="green"
          disabled={loading}
          onPress={onRefresh}
        />
      </View>
    </Page>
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
  const st = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={st.railBtn}>
      {children}
      <Text style={st.railText} maxFontSizeMultiplier={1.4}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.paper },
  header: { paddingHorizontal: 18, paddingBottom: 8 },
  back: { alignSelf: 'flex-start' },
  viewport: { flex: 1, minHeight: 0 },
  loading: { padding: 18 },
  pageViewport: { flexGrow: 0, flexShrink: 0 },
  page: { flexGrow: 1, justifyContent: 'flex-end', padding: 18 },
  story: { gap: 10 },
  endTitle: { ...type.title, color: c.ink },
  burst: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  tags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: {
    ...type.meta, ...sys.bold, color: c.ink, backgroundColor: c.card, borderRadius: 6, borderCurve: 'continuous',
    paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden', flexShrink: 1,
  },
  title: { ...type.title, color: c.ink },
  summary: { ...type.body, color: c.ink },
  meta: { ...type.meta, color: c.muted },
  rail: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', gap: 12 },
  railBtn: { minHeight: touch.min, minWidth: touch.min, alignItems: 'center', justifyContent: 'center', gap: 3, flexShrink: 1 },
  railText: { ...type.meta, ...sys.bold, color: c.ink, textAlign: 'center' },
}));
