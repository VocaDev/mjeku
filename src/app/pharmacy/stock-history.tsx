import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { closePharmacyScreen, medicineTitle, PharmacyMedicine, usePharmacyWork, useStockLine } from '@/components/PharmacyActions';
import { Button, EmptyState, ErrorState, FormIcon, Group, LoadingRows, Meta, OfflineNote, Row, Screen, Section, statusColor } from '@/components/ui';
import { getMedicine, listStockHistory, startOfDay, type Medicine, type StockMovementDetail } from '@/data/api';
import { dayLabel, hhmm } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { type, useColors } from '@/theme';

const PAGE = 40;

/** Every change of the stock, by day. With `medId`, of one medicine. */
export default function StockHistory() {
  const { medId } = useLocalSearchParams<{ medId?: string }>();
  const { phId } = usePharmacyWork();
  const [shown, setShown] = useState(PAGE);
  const today = startOfDay(useNow());
  const { data, error, refresh } = useQuery(
    () => Promise.all([listStockHistory(phId, medId), medId ? getMedicine(medId) : Promise.resolve(null)]),
    [phId, medId],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [rows, medicine] = data ?? [];

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const days: { day: number; rows: StockMovementDetail[] }[] = [];
  for (const row of rows?.slice(0, shown) ?? []) {
    const day = startOfDay(row.at);
    const last = days.at(-1);
    if (last?.day === day) last.rows.push(row);
    else days.push({ day, rows: [row] });
  }

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      {medicine ? <Head medicine={medicine} /> : null}
      {data && error ? <OfflineNote onRetry={onRefresh} /> : null}
      {!rows ? (error ? <ErrorState onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="thumb" />) : !rows.length ? (
        <EmptyState title="Asnjë ndryshim ende" text="Çdo shtim, ulje dhe dorëzim shënohet këtu." actionLabel="Kthehu te stoku"
          onAction={() => closePharmacyScreen('/pharmacy/stock')} />
      ) : null}
      {days.map(({ day, rows: changes }, i) => (
        <Section key={day} title={day === today ? 'Sot' : day === yesterday.getTime() ? 'Dje' : dayLabel(day)} style={i === 0 && !medicine ? styles.first : undefined}>
          <Group>{changes.map((row) => <Change key={row.id} row={row} named={!medId} />)}</Group>
        </Section>
      ))}
      {rows && rows.length > shown ? <Button label="Shfaq më shumë" variant="tonal" onPress={() => setShown((n) => n + PAGE)} /> : null}
    </Screen>
  );
}

function Head({ medicine }: { medicine: Medicine }) {
  const line = useStockLine(medicine);
  return <PharmacyMedicine medicine={medicine} note={line ? `Tani ${line.qty} kuti${line.held ? `, ${line.held} për rezervime` : ''}` : undefined} />;
}

function Change({ row: { medicine, before, after, by, at }, named }: { row: StockMovementDetail; named: boolean }) {
  const c = useColors();
  const delta = after - before;
  return (
    <Row leading={named ? <FormIcon form={medicine.form} /> : undefined} title={named ? medicineTitle(medicine) : by} meta={named ? [by, hhmm(at)] : hhmm(at)}
      trailing={(
        <View style={styles.change}>
          <Text style={[type.number, { color: statusColor(c, delta > 0 ? 'ok' : 'neutral') }]}>{delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}</Text>
          <Meta>{`${before} në ${after}`}</Meta>
        </View>
      )} />
  );
}

const styles = StyleSheet.create({
  first: { marginTop: 0 },
  change: { alignItems: 'flex-end' },
});
