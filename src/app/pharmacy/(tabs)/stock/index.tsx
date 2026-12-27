import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopTitle } from '@/components/nav';
import { FlashRow, TickNumber } from '@/components/motion';
import { PharmacyLabel, usePharmacyWork } from '@/components/PharmacyActions';
import { Button, Chip, Empty, ErrorState, FormIcon, formLabel, Icon, LOW_STOCK_MAX, Muted, Notice, SectionTitle, Skeleton } from '@/components/ui';
import { getStock, type StockLine } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { radius, sys, touch, type, useColors } from '@/theme';

const filters = [
  { label: 'Të gjitha', empty: 'Stoku është bosh', match: (_line: StockLine) => true },
  { label: 'Pak', empty: 'Asnjë bar me pak kuti', match: ({ qty }: StockLine) => qty >= 1 && qty <= LOW_STOCK_MAX },
  { label: 'Pa stok', empty: 'Asnjë bar pa stok', match: ({ qty }: StockLine) => qty === 0 },
  { label: 'Kërkohen', empty: 'Asnjë bar që kërkohet tani', match: ({ demand }: StockLine) => demand > 0 },
];

export default function PharmacyStock() {
  const c = useColors();
  const { phId, stock: { data, error, refresh }, changeStock, receipts, setReceipts } = usePharmacyWork();
  const [query, setQuery] = useState('');
  const term = query.trim();
  // The search reads the whole catalogue from the server, so it waits until the typing stops.
  const [searched, setSearched] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearched(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const search = useQuery(async () => ({ term: searched, lines: searched ? await getStock(phId, searched) : [] }), [phId, searched]);
  const { refreshing, onRefresh } = useRefresh(() => Promise.all([refresh(), search.refresh()]));
  const [searchFocused, setSearchFocused] = useState(false);
  const [filter, setFilter] = useState(0);
  const [receiving, setReceiving] = useState(false);
  const [actionError, setActionError] = useState<{ medId: string; message: string } | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  useFocusEffect(useCallback(() => {
    if (!receiving) return;
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [receiving]));

  const all = data ?? [];
  // Results of an earlier word are never shown under the new one.
  const results = search.data?.term === term ? search.data.lines : undefined;
  // The stock list is refreshed after every change, so its line wins over the one from the search.
  const matching = term ? (results ?? []).map((line) => all.find((own) => own.medicine.id === line.medicine.id) ?? line) : all;
  const list = receiving ? (term ? matching : []) : matching.filter(filters[filter].match);
  const setReceivingMode = (next: boolean) => {
    setReceipts([]);
    setQuery('');
    setFilter(0);
    setReceiving(next);
  };
  const edit = (line: StockLine) => {
    input.current?.blur();
    if (receiving) setQuery('');
    router.push({ pathname: '/pharmacy/stock-keypad', params: { medId: line.medicine.id, ...(receiving ? { mode: 'add' } : {}) } });
  };
  const step = async (line: StockLine, delta: number) => {
    setActionError(null);
    const result = await changeStock(line, { mode: 'step', amount: delta });
    if ('error' in result) {
      haptic.error();
      setActionError({ medId: line.medicine.id, message: result.error });
    }
  };

  const header = (
    <View style={{ gap: 12 }}>
      <TopTitle
        title={receiving ? 'Pranim malli' : 'Stoku'}
        right={!receiving ? (
          <Pressable accessibilityLabel="Historiku i stokut" accessibilityRole="button"
            style={({ pressed }) => [styles.target, pressed && { backgroundColor: c.line }]}
            onPress={() => router.push('/pharmacy/stock-history')}>
            <Icon ios="clock.arrow.circlepath" md="history" size={24} />
          </Pressable>
        ) : undefined}
      />
      {actionError && !list.some(({ medicine }) => medicine.id === actionError.medId) && (
        <Notice tone="error" text={actionError.message} onClose={() => setActionError(null)} />
      )}
      <View style={[
        styles.search,
        { backgroundColor: c.card, borderColor: c.field },
        Platform.OS === 'web' && searchFocused && { borderColor: c.greenText, borderWidth: 2 },
      ]}>
        <Icon ios="magnifyingglass" md="search" size={20} color={c.muted} />
        <TextInput ref={input} value={query} onChangeText={setQuery} placeholder="Kërko barin" placeholderTextColor={c.muted}
          accessibilityLabel="Kërko barin" returnKeyType="search"
          onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)}
          style={[styles.input, { color: c.ink }, Platform.OS === 'web' && styles.webInput]} />
      </View>
      {receiving ? (
        <>
          <Button label="Përfundo" variant="green" onPress={() => setReceivingMode(false)} />
          {receipts.length > 0 && (
            <View style={{ gap: 8 }}>
              <SectionTitle>Pranuar tani</SectionTitle>
              {receipts.map(({ id, name, added, total }) => (
                <Muted key={id}>{name} · +{added} · {total} kuti gjithsej</Muted>
              ))}
            </View>
          )}
        </>
      ) : (
        <>
          <Button label="Pranim malli" onPress={() => setReceivingMode(true)}
            icon={<Icon ios="truck.box" md="local_shipping" size={22} color={c.paper} />} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {filters.map(({ label, match }, index) => (
              <Chip key={label} label={index ? label + ' (' + all.filter(match).length + ')' : label}
                active={filter === index} onPress={() => setFilter(index)} />
            ))}
          </View>
        </>
      )}
    </View>
  );

  // A View, not a fragment: FlatList gives its empty component an onLayout.
  const loading = <View style={{ gap: 10 }}><Skeleton /><Skeleton /></View>;
  const empty = !data ? (error ? <ErrorState onRetry={onRefresh} /> : loading)
    : receiving && !term ? <Empty title="Kërko barin që more" text="Zgjidhe nga rezultatet për të shtuar kutitë."
      actionLabel="Kërko barin" onAction={() => input.current?.focus()} />
      : term && !results ? (search.error && searched === term ? <ErrorState onRetry={onRefresh} /> : loading)
      : !term && !all.length ? <Empty title="Stoku është bosh" text="Shto barin e parë që ke në raft."
        actionLabel="Pranim malli" onAction={() => setReceivingMode(true)} />
      : term && !matching.length ? <Empty title={'Nuk e gjetëm "' + query.trim() + '"'}
        text="Provo emrin e barit ose pastro kërkimin." actionLabel="Pastro kërkimin" onAction={() => { setQuery(''); input.current?.focus(); }} />
        : <Empty title={filters[filter].empty} text="Ndrysho filtrin për të parë barnat e tjera."
          actionLabel="Shih të gjitha" onAction={() => { setFilter(0); setQuery(''); }} />;

  return (
    // On iOS the native large title sits above the list, so no top inset of our own.
    <SafeAreaView style={{ flex: 1, backgroundColor: c.paper }} edges={Platform.OS === 'ios' ? [] : ['top']}>
      <FlatList data={list} keyExtractor={(line) => line.medicine.id}
        contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic"
        refreshing={refreshing} onRefresh={onRefresh} ListHeaderComponent={header} ListEmptyComponent={empty}
        renderItem={({ item }) => (
          <View style={{ gap: 8 }}>
            <StockRow line={item} receiving={receiving} onEdit={() => edit(item)} onStep={(delta) => void step(item, delta)} />
            {actionError?.medId === item.medicine.id && (
              <Notice tone="error" text={actionError.message} onClose={() => setActionError(null)} />
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function StockRow({ line, receiving, onEdit, onStep }: {
  line: StockLine; receiving: boolean; onEdit: () => void; onStep: (delta: number) => void;
}) {
  const c = useColors();
  const { medicine, qty, held, demand } = line;
  const status = qty === 0 ? 'Pa stok' : qty <= LOW_STOCK_MAX ? 'Pak' : null;
  const tone = qty === 0 ? c.red : qty <= LOW_STOCK_MAX ? c.amberText : c.muted;
  const stripe = qty === 0 ? c.red : qty <= LOW_STOCK_MAX ? c.amber : c.green;
  const history = () => router.push({ pathname: '/pharmacy/stock-history', params: { medId: medicine.id } });
  return (
    <PharmacyLabel stripe={stripe}>
      <FlashRow value={qty} style={{ borderRadius: radius.button, borderCurve: 'continuous' }}>
        <View style={[styles.between, { flexWrap: 'wrap', gap: 6 }]}>
          <Pressable accessibilityRole="button"
            accessibilityLabel={receiving ? 'Shto kuti për ' + medicine.name : 'Historiku për ' + medicine.name}
            onPress={receiving ? onEdit : history}
            style={({ pressed }) => [styles.medicineTarget, pressed && { backgroundColor: c.card2 }]}>
            <FormIcon form={medicine.form} size={36} />
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={1.4} style={[type.medName, { fontSize: 18, color: c.ink }]}>{medicine.name} {medicine.strength}</Text>
              <Muted>{formLabel(medicine.form)}{status && <Text style={{ color: tone }}> · {status}</Text>}</Muted>
            </View>
          </Pressable>
          {receiving ? (
            <Button label="Shto kuti" small variant="ghost" onPress={onEdit} />
          ) : (
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <StockStep label={'Pakëso sasinë për ' + medicine.name} symbol="−" disabled={qty <= held} onPress={() => onStep(-1)} />
              <Pressable accessibilityRole="button" accessibilityLabel={'Vendos sasinë për ' + medicine.name + ', tani ' + qty}
                onPress={onEdit} style={({ pressed }) => [
                  styles.target, { minWidth: 48, paddingHorizontal: 3, borderBottomWidth: 2, borderStyle: 'dashed',
                    borderColor: c.field, backgroundColor: pressed ? c.card2 : 'transparent' },
                ]}>
                <TickNumber value={qty} style={{ fontSize: 26, textAlign: 'center' }} />
              </Pressable>
              <StockStep label={'Shto sasinë për ' + medicine.name} symbol="+" disabled={false} onPress={() => onStep(1)} />
            </View>
          )}
        </View>
        {held > 0 && <Muted>{held === 1 ? '1 kuti e mbajtur' : held + ' kuti të mbajtura'}{qty <= held ? ' · Sasia nuk mund të ulet.' : ''}</Muted>}
        {demand > 0 && <Muted style={{ color: c.amberText }}>{demand === 1 ? '1 pacient po e kërkon' : demand + ' pacientë po e kërkojnë'}</Muted>}
      </FlashRow>
    </PharmacyLabel>
  );
}

function StockStep({ label, symbol, disabled, onPress }: {
  label: string; symbol: string; disabled: boolean; onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [
        styles.target, { borderWidth: 1, borderColor: c.field, backgroundColor: pressed ? c.line : c.card, opacity: disabled ? 0.45 : 1 },
      ]}>
      <Text style={{ ...sys.bold, fontSize: 24, color: c.ink }} maxFontSizeMultiplier={1.4}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  target: { minWidth: touch.min, minHeight: touch.min, borderRadius: radius.button, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  search: { minHeight: touch.primary, borderWidth: 1.5, borderRadius: radius.input, borderCurve: 'continuous', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: { ...type.body, flex: 1, minHeight: touch.primary - 3, paddingVertical: 8 },
  webInput: { outlineWidth: 0 },
  medicineTarget: { flexGrow: 1, flexShrink: 1, flexBasis: 156, minHeight: touch.min, minWidth: touch.min, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 8, borderCurve: 'continuous' },
});
