import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { NewsHero, NewsList, hasMedia, openNews } from '@/components/NewsCards';
import { Button, LinkText, Notice, Screen, Segmented, Skeleton, Title } from '@/components/ui';
import { NEWS_SOURCES, SCOPE_LABEL, useNews, type NewsItem, type NewsScope } from '@/data/api';
import { hhmm } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { makeStyles, type } from '@/theme';

export { newsAgo } from '@/components/NewsCards';

const FILTERS: (NewsScope | 'all')[] = ['all', 'kosove', 'rajoni', 'bote'];

/** Live health news as a visual feed: a large first story, then stories with a picture, a video thumbnail or a source tile. */
export function NewsFeed({ onBack }: { onBack: () => void }) {
  const st = useStyles();
  const focused = useIsFocused();
  const now = useNow();
  const { items, updatedAt, failed, loading, refresh } = useNews(focused);
  const [filter, setFilter] = useState<NewsScope | 'all'>('all');
  const [openError, setOpenError] = useState(false);

  const stories = items.filter((n) => filter === 'all' || n.scope === filter);
  // The big card goes to the first story with a picture among the newest few, so the feed opens on a picture.
  const heroAt = Math.max(0, stories.slice(0, 6).findIndex(hasMedia));
  const hero = stories[heroAt] as NewsItem | undefined;
  const rest = stories.filter((_, i) => i !== heroAt);
  const firstLoad = !items.length && (loading || !updatedAt);
  const offline = !items.length && !firstLoad;

  const open = (item: NewsItem) => {
    setOpenError(false);
    void openNews(item).catch(() => setOpenError(true));
  };

  return (
    <Screen header={false} refreshing={loading} onRefresh={refresh}>
      <LinkText label="‹ Barnat" onPress={onBack} style={st.back} />
      <Title>Lajme</Title>
      <Segmented
        values={FILTERS.map((key) => (key === 'all' ? 'Të gjitha' : SCOPE_LABEL[key]))}
        index={FILTERS.indexOf(filter)}
        onChange={(index) => setFilter(FILTERS[index])}
      />
      {openError ? <Notice tone="error" text="Lajmi s’u hap. Provo përsëri." /> : null}

      {firstLoad ? (
        <Skeleton />
      ) : hero ? (
        <>
          <NewsHero item={hero} now={now} onPress={() => open(hero)} />
          <NewsList items={rest} now={now} onOpen={open} />
        </>
      ) : (
        <View style={st.empty}>
          <Text style={st.emptyTitle} maxFontSizeMultiplier={1.3}>{offline ? 'Lajmet s’u ngarkuan' : 'Asnjë lajm këtu'}</Text>
          <Text style={st.meta}>
            {offline ? 'Kontrollo internetin dhe provo përsëri.' : 'S’ka lajme për këtë kategori. Zgjidh një tjetër.'}
          </Text>
        </View>
      )}

      <View style={st.footer}>
        {stories.length ? (
          <Text style={st.meta}>
            Përditësuar në {updatedAt ? hhmm(updatedAt) : '…'}. Lajmet rifreskohen vetë çdo 10 minuta, ose tërhiqe poshtë në krye.
          </Text>
        ) : null}
        <Text style={st.meta}>Burimet: {NEWS_SOURCES.map((source) => source.name).join(', ')}.</Text>
        {failed.length ? <Text style={st.meta}>Nuk u lexuan këtë herë: {failed.join(', ')}.</Text> : null}
        <Text style={st.meta}>
          Çdo lajm vjen nga burimi i vet, me lidhje te origjinali. Lajmet nuk janë këshillë mjekësore: për shëndetin tënd
          pyet mjekun ose farmacistin.
        </Text>
        <Button
          label={loading ? 'Po rifreskohet…' : offline ? 'Provo përsëri' : 'Rifresko tani'}
          variant={offline ? 'green' : 'ghost'}
          disabled={loading}
          onPress={refresh}
        />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  back: { alignSelf: 'flex-start' },
  empty: { gap: 6, paddingVertical: 24 },
  emptyTitle: { ...type.section, color: c.ink },
  meta: { ...type.meta, color: c.muted },
  footer: { gap: 10, marginTop: 8 },
}));
