// Admin: the shared medicine catalogue (MVP 15). Pharmacies pick from it, so a medicine is written the same everywhere.
import { router } from 'expo-router';
import { useState } from 'react';

import { TopTitle } from '@/components/nav';
import {
  Button, EmptyState, ErrorState, Footnote, FormIcon, formLabel, Group, LoadingRows, Meta, OfflineNote, Row, rxLabel,
  Screen, SearchField,
} from '@/components/ui';
import { listMedicines } from '@/data/api';
import { isWhole, matchesTerms, searchTerms } from '@/data/medicine-search';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';

const addMedicine = () => router.push('/admin/medicine');

/** A screen full of rows is enough; thousands would freeze it. */
const SHOWN = 100;

export default function Catalogue() {
  const [query, setQuery] = useState('');
  const { data, error, refresh } = useQuery(() => listMedicines(), []);
  const { refreshing, onRefresh } = useRefresh(refresh);

  const terms = searchTerms(query);
  const found = (data ?? [])
    .filter((m) => !terms.phrase || matchesTerms(m, terms))
    .sort((a, b) => Number(isWhole(b, terms)) - Number(isWhole(a, terms)) || a.name.localeCompare(b.name));
  const list = found.slice(0, SHOWN);

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Barnat" right={<Button label="Shto bar" variant="tonal" size="small" onPress={addMedicine} />} />
      <SearchField label="Kërko në katalog" value={query} onChangeText={setQuery} />

      {!data ? (
        error ? <ErrorState onRetry={onRefresh} /> : <LoadingRows count={6} leading="thumb" />
      ) : (
        <>
          {error ? <OfflineNote onRetry={onRefresh} /> : null}
          {!list.length ? (
            terms.phrase ? (
              <EmptyState title={`Nuk e gjetëm "${query.trim()}"`} text="Provo emrin tregtar ose një emër tjetër."
                actionLabel="Shto këtë bar" onAction={addMedicine} />
            ) : (
              <EmptyState title="Katalogu është bosh" text="Shto barin e parë që barnatoret ta zgjedhin." actionLabel="Shto bar" onAction={addMedicine} />
            )
          ) : (
            <>
              <Meta>{terms.phrase ? (found.length === 1 ? '1 bar' : `${found.length} barna`) : `${data.length === 1 ? '1 bar' : `${data.length} barna`} në katalog`}</Meta>
              <Group>
                {list.map((m) => (
                  <Row
                    key={m.id}
                    leading={<FormIcon form={m.form} />}
                    title={`${m.name} ${m.strength}`.trim()}
                    meta={[formLabel(m.form), m.rxKnown === false ? 'Receta nuk dihet' : rxLabel(m)]}
                    chevron
                    onPress={() => router.push({ pathname: '/admin/medicine', params: { id: m.id } })}
                  />
                ))}
              </Group>
              {found.length > SHOWN ? <Footnote>Po shfaqen {SHOWN} nga {found.length}. Kërko për t’i parë të tjerët.</Footnote> : null}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
