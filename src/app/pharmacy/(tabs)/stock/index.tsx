import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopTitle } from '@/components/nav';
import { stockKey, together } from '@/components/pharmacy/logic';
import { openStockOf } from '@/components/pharmacy/rows';
import { medicineTitle, usePharmacyWork } from '@/components/PharmacyActions';
import { Scanner } from '@/components/Scanner';
import {
  AboveKeyboard, EmptyState, ErrorState, FilterTabs, FormIcon, formLabel, HeaderAction, LoadingRows, LOW_STOCK_MAX, Notice, OfflineNote, Row,
  SearchField, StatusText, Stepper,
} from '@/components/ui';
import { getStock, type StockLine } from '@/data/api';
import { useOnline, useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { space, useColors } from '@/theme';

const FILTERS = [
  { key: 'all', label: 'Të gjitha', empty: 'Stoku është bosh', match: (_line: StockLine) => true },
  { key: 'low', label: 'Pak', empty: 'Asnjë bar me pak kuti', match: ({ qty }: StockLine) => qty >= 1 && qty <= LOW_STOCK_MAX },
  { key: 'out', label: 'Pa stok', empty: 'Asnjë bar pa stok', match: ({ qty }: StockLine) => qty === 0 },
  { key: 'asked', label: 'Kërkohen', empty: 'Askush nuk pyet për barna tani', match: ({ demand }: StockLine) => demand > 0 },
] as const;
type FilterKey = (typeof FILTERS)[number]['key'];

const receive = () => router.push('/pharmacy/receive');

export default function PharmacyStock() {
  const c = useColors();
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  // The address holds the filter, so "Pa stok" on "Sot" opens the right list every time.
  const chosen = FILTERS.find(({ key }) => key === filter) ?? FILTERS[0];
  const select = (key: FilterKey) => router.setParams({ filter: key });
  const { phId, stock: { data, error, refresh }, drafts, findBarcode } = usePharmacyWork();
  const online = useOnline();
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const term = query.trim();
  // The search reads the whole catalogue from the server, so it waits until the typing stops.
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const search = useQuery(async () => ({ term: asked, lines: asked ? await getStock(phId, asked) : [] }), [phId, asked]);
  const { refreshing, onRefresh } = useRefresh(() => Promise.all([refresh(), search.refresh()]));

  const all = data ?? [];
  // Results of an earlier word are never shown under the new one, and the pharmacy's own line is the fresher one.
  const results = search.data?.term === term ? search.data.lines : undefined;
  const list = term ? (results ?? []).map((line) => all.find((own) => own.medicine.id === line.medicine.id) ?? line) : all.filter(chosen.match);

  const onScan = async (barcode: string) => {
    const medicine = await findBarcode(barcode);
    if (!medicine) return 'Ky barkod nuk është në katalog. Kërkoje barin me emër.';
    setScanning(false);
    setQuery(`${medicine.name} ${medicine.strength}`.trim());
  };

  const header = (
    <View style={styles.header}>
      <TopTitle title="Stoku" right={(
        <View style={styles.actions}>
          <HeaderAction icon={{ ios: 'barcode.viewfinder', md: 'barcode_scanner' }} label="Pranim" accessibilityLabel="Pranim malli" onPress={receive} />
          <HeaderAction icon={{ ios: 'clock.arrow.circlepath', md: 'history' }} accessibilityLabel="Historiku i stokut"
            onPress={() => router.push('/pharmacy/stock-history')} />
        </View>
      )} />
      <SearchField value={query} onChangeText={setQuery} label="Kërko barin" autoCapitalize="none" onScan={() => setScanning(true)} />
      {term ? null : (
        <FilterTabs accessibilityLabel="Stoku" selected={chosen.key} onSelect={select}
          tabs={FILTERS.map(({ key, label, match }) => ({ key, label, count: data && key !== 'all' ? all.filter(match).length : undefined }))} />
      )}
      {data && (error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
    </View>
  );

  const failed = term ? search.error && asked === term : error;
  const waiting = term ? !results : !data;
  // One element, not a fragment: FlatList gives its empty component an onLayout.
  const empty = waiting ? (failed ? <ErrorState onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="thumb" />)
    : term ? <EmptyState title={`"${term}" nuk u gjet`} text="Provo vetëm fillimin e emrit." actionLabel="Pastro kërkimin" onAction={() => setQuery('')} />
      : !all.length ? <EmptyState title="Stoku është bosh" text="Shto barnat që ke në raft, që pacientët t'i gjejnë." actionLabel="Fillo pranimin" onAction={receive} />
        : <EmptyState title={chosen.empty} actionLabel="Shih të gjitha" onAction={() => select('all')} />;

  return (
    // On iOS the native large title sits above the list, so no top inset of our own.
    <AboveKeyboard>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.page }} edges={Platform.OS === 'ios' ? [] : ['top']}>
        {scanning ? <Scanner mode="barcode" onScan={onScan} onClose={() => setScanning(false)} /> : null}
        <FlatList data={list} keyExtractor={(line) => line.medicine.id} extraData={drafts}
          contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="automatic" showsVerticalScrollIndicator={false}
          refreshing={refreshing} onRefresh={onRefresh} ListHeaderComponent={header} ListEmptyComponent={empty}
          renderItem={({ item }) => <StockRow line={item} />} />
      </SafeAreaView>
    </AboveKeyboard>
  );
}

function StockRow({ line }: { line: StockLine }) {
  const { drafts, problems, stepStock } = usePharmacyWork();
  const { medicine, held, demand } = line;
  const qty = drafts[medicine.id] ?? line.qty;
  const name = medicineTitle(medicine);
  const problem = problems[stockKey(medicine.id)];
  const asked = demand ? `${demand} e ${demand === 1 ? 'kërkon' : 'kërkojnë'}` : undefined;
  const label = [qty === 0 ? 'Pa stok' : qty <= LOW_STOCK_MAX ? 'Pak' : undefined, asked].filter(Boolean).join(', ');
  return (
    <Row dense leading={<FormIcon form={medicine.form} size={38} />} title={medicine.name}
      meta={[together([medicine.strength, formLabel(medicine.form).toLowerCase()].filter(Boolean).join(', ')), held ? `${held} për rezervime` : undefined]}
      status={label ? <StatusText tone={qty === 0 ? 'out' : 'low'} label={label} icon={null} /> : undefined}
      onPress={() => router.push({ pathname: '/pharmacy/stock-history', params: { medId: medicine.id } })} accessibilityHint="Hap historikun"
      action={(
        <Stepper value={qty} min={held} of={`sasinë për ${name}`} onChange={(_next, delta) => stepStock(line, delta)}
          onPressValue={() => openStockOf(medicine.id)} />
      )}
      footer={problem ? <Notice tone="error" text={problem} /> : undefined} />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: space[20], paddingBottom: space[40] },
  header: { gap: 10, marginBottom: space[4] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[8], marginRight: -space[8] },
});
