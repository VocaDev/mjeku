import { useIsFocused } from 'expo-router';
import { useState } from 'react';

import { hasMedia, NewsList, NewsStory, openNews } from '@/components/NewsCards';
import { Offline } from '@/components/patient/parts';
import { EmptyState, ErrorState, FilterTabs, Footnote, LoadingRows, Notice, Screen } from '@/components/ui';
import { SCOPE_LABEL, useNews, type NewsItem, type NewsScope } from '@/data/api';
import { hhmm } from '@/lib/format';
import { useNow } from '@/lib/useNow';

type Filter = NewsScope | 'all';
const FILTERS: Filter[] = ['all', 'kosove', 'rajoni', 'bote'];

/** Live health news: one large story, then rows with their pictures. Every story opens at its source. */
export function NewsFeed() {
  const focused = useIsFocused();
  const now = useNow();
  const { items, updatedAt, failed, problem, loading, refresh } = useNews(focused);
  const [filter, setFilter] = useState<Filter>('all');
  const [openError, setOpenError] = useState(false);

  const stories = items.filter((n) => filter === 'all' || n.scope === filter);
  // The large one is the first with a picture among the newest few, so the screen opens on a picture.
  const leadAt = stories.slice(0, 6).findIndex(hasMedia);
  const lead = stories[leadAt] as NewsItem | undefined;
  const open = (item: NewsItem) => {
    setOpenError(false);
    void openNews(item).catch(() => setOpenError(true));
  };

  return (
    <Screen refreshing={loading && !!items.length} onRefresh={() => void refresh()}>
      <FilterTabs accessibilityLabel="Lajmet" selected={filter} onSelect={setFilter}
        tabs={FILTERS.map((key) => ({ key, label: key === 'all' ? 'Të gjitha' : SCOPE_LABEL[key] }))} />
      {openError ? <Notice tone="error" text="Lajmi nuk u hap. Provo përsëri." /> : null}
      {!items.length ? (
        loading || !updatedAt ? <LoadingRows /> : <ErrorState title="Lajmet nuk u ngarkuan"
          text={problem === 'sources' ? 'Faqet e lajmeve nuk po përgjigjen. Provo përsëri pas pak.' : undefined} onRetry={() => void refresh()} />
      ) : !stories.length ? (
        <EmptyState title="Asnjë lajm këtu tani" text="Zgjidh një pjesë tjetër lart." />
      ) : (
        <>
          {problem === 'sources' ? <Notice tone="info" text="Faqet e lajmeve nuk po përgjigjen. Po sheh lajmet e fundit." />
            : <Offline failed={problem === 'offline'} onRetry={() => void refresh()} />}
          {lead ? <NewsStory item={lead} now={now} large onPress={() => open(lead)} /> : null}
          <NewsList items={stories.filter((item) => item !== lead)} now={now} onOpen={open} />
          <Footnote>
            {`Çdo lajm hapet te burimi i vet. Lajmet nuk janë këshillë mjekësore.${updatedAt && !problem ? ` Përditësuar në ${hhmm(updatedAt)}.` : ''}`}
            {failed.length && !problem ? ` Nuk u lexuan: ${failed.join(', ')}.` : ''}
          </Footnote>
        </>
      )}
    </Screen>
  );
}
