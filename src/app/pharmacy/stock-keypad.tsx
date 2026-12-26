import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SlideIn } from '@/components/motion';
import { ChangePill, closePharmacyScreen, heldMinimum, PharmacyKeypad, PharmacyMedicine, usePharmacyWork } from '@/components/PharmacyActions';
import { BigNumber, Button, Chip, Empty, ErrorState, Muted, Notice, Skeleton, Title } from '@/components/ui';
import { getMedicine, getStock, type StockLine } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { palettes, radius, useColors } from '@/theme';

export default function StockKeypad() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { medId, mode } = useLocalSearchParams<{ medId?: string; mode?: string }>();
  const { phId, stock } = usePharmacyWork();
  const own = stock.data?.find(({ medicine }) => medicine.id === medId);
  // A medicine the pharmacy has not added yet is not in its stock list: read it from the catalogue.
  const isNew = !!stock.data && !own;
  const found = useQuery(async () => {
    if (!isNew) return undefined;
    const medicine = medId ? await getMedicine(medId) : null;
    return medicine ? (await getStock(phId, medicine.name)).find((l) => l.medicine.id === medId) ?? null : null;
  }, [phId, medId, isNew]);
  const line = own ?? found.data;
  const close = () => closePharmacyScreen('/pharmacy/stock');
  const web = Platform.OS === 'web';
  const content = (
    <ScrollView style={{ flexGrow: web ? 0 : 1 }} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
      {web && <View aria-hidden style={[styles.handle, { backgroundColor: c.line }]} />}
      {line ? <QuantityForm key={line.medicine.id} line={line} adding={mode === 'add'} close={close} /> : (
        <>
          {found.data === null ? <Empty title="Bari nuk u gjet" text="Kërko barin te Stoku." actionLabel="Hap stokun" onAction={close} />
            : stock.error || found.error ? <ErrorState onRetry={() => { void stock.refresh(); void found.refresh(); }} /> : <Skeleton />}
          <Button label="Anulo" variant="ghost" small onPress={close} />
        </>
      )}
    </ScrollView>
  );

  if (!web) return <View style={{ flex: 1, backgroundColor: c.card }}>{content}</View>;
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: palettes.dark.paper, opacity: 0.55 }]} />
      <SlideIn from="bottom" duration={340} style={{ backgroundColor: c.card, borderTopLeftRadius: 26,
        borderTopRightRadius: 26, maxHeight: '100%', flexShrink: 1, overflow: 'hidden' }}>
        {content}
      </SlideIn>
    </View>
  );
}

function QuantityForm({ line, adding, close }: { line: StockLine; adding: boolean; close: () => void }) {
  const c = useColors();
  const { changeStock } = usePharmacyWork();
  const [digits, setDigits] = useState<string | null>(null);
  const [chip, setChip] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));
  const amount = digits === null ? (adding ? 0 : line.qty) : Number(digits);
  const next = adding ? line.qty + amount : amount;
  const belowHeld = next < line.held;
  const change = next - line.qty;
  const update = (value: string, quick: number | null = null) => {
    if (locked.current) return;
    setDigits(value);
    setChip(quick);
    setError(null);
  };

  const save = async () => {
    if (locked.current || belowHeld || amount > 9999 || (adding && !amount)) return;
    locked.current = true;
    setSaving(true);
    setError(null);
    const result = await changeStock(line, { mode: adding ? 'add' : 'set', amount });
    if ('error' in result) {
      locked.current = false;
      setSaving(false);
      setError(result.error);
      haptic.error();
      return;
    }
    if (focused.current) close();
    result.announce?.();
  };

  return (
    <>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <PharmacyMedicine>{line.medicine.name} {line.medicine.strength}</PharmacyMedicine>
          <Muted>Tani: {line.qty} kuti</Muted>
        </View>
        {change !== 0 && <ChangePill change={change} />}
        <Button label="Anulo" small variant="link" disabled={saving} onPress={close} />
      </View>
      {adding && <Title style={{ textAlign: 'center', fontSize: 22 }}>Shto kutitë e pranuara</Title>}
      <BigNumber style={{ fontSize: 64, textAlign: 'center', color: c.ink }}>{amount}</BigNumber>
      <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
        {[5, 10, 20, 50].map((n) => (
          <Chip key={n} label={'+' + n} active={chip === n} onPress={() => {
            if (amount + n <= 9999) update(String(amount + n), n);
          }} />
        ))}
      </View>
      <PharmacyKeypad disabled={saving}
        onDigit={(digit) => {
          const previous = digits ? String(Number(digits)) : '';
          if (previous.length < 4) update(previous + digit);
        }}
        onDelete={() => update((digits ?? String(amount)).slice(0, -1))} />
      {belowHeld ? <Notice tone="error" text={heldMinimum(line.held)} /> : null}
      {error ? <Notice tone="error" text={error} /> : null}
      <Button variant="green" disabled={saving || belowHeld || amount > 9999 || (adding && amount === 0)} onPress={() => void save()}
        label={saving ? 'Duke ruajtur…' : adding ? 'Shto: +' + amount + ' → ' + next + ' kuti' : 'Ruaj: ' + amount + ' kuti'} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  handle: { width: 40, height: 5, borderRadius: radius.pill, borderCurve: 'continuous', alignSelf: 'center' },
});
