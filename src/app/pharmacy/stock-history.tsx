import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { closePharmacyScreen, usePharmacyWork } from '@/components/PharmacyActions';
import { BigNumber, Body, Button, Card, Empty, ErrorState, FormIcon, formLabel, Muted, Pill, Screen, SectionTitle, Skeleton, Title } from '@/components/ui';
import { getMedicine, listStockHistory, startOfDay, type StockReason } from '@/data/api';
import { dayLabel, hhmm } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { sys, useColors } from '@/theme';

function changeLabel(reason: StockReason, delta: number) {
  if (reason === 'handover') return 'Dorëzim';
  if (reason === 'request') return 'Kërkesë';
  return delta > 0 ? 'Shtuar' : delta < 0 ? 'Ulur' : 'Ndryshuar';
}

export default function StockHistory() {
  const c = useColors();
  const { phId } = usePharmacyWork();
  const { medId } = useLocalSearchParams<{ medId?: string }>();
  const { data, error, refresh } = useQuery(
    () => Promise.all([listStockHistory(phId, medId), medId ? getMedicine(medId) : Promise.resolve(null)]),
    [phId, medId],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [rows, med] = data ?? [];
  const close = () => closePharmacyScreen('/pharmacy/stock');
  const today = startOfDay();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const groups: { day: number; rows: NonNullable<typeof rows> }[] = [];
  for (const row of rows ?? []) {
    const day = startOfDay(row.at);
    const last = groups.at(-1);
    if (last?.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  }
  return (
    <Screen header={false} refreshing={refreshing} onRefresh={onRefresh}>
      <Button label="‹ Stoku" small variant="link" onPress={close} style={{ alignSelf: 'flex-start' }} />
      <Title>Historiku i stokut</Title>
      {med && <Muted>{med.name} {med.strength}, {med.form}</Muted>}
      {!data ? (error ? <ErrorState onRetry={onRefresh} /> : <Skeleton />) : !rows?.length && (
        <Empty title="Asnjë ndryshim ende" text="Ndryshimet shfaqen këtu sapo të përditësosh stokun."
          actionLabel="Hap stokun" onAction={close} />
      )}
      {groups.map(({ day, rows }) => (
        <View key={day} style={{ gap: 10 }}>
          <SectionTitle>{day === today ? 'Sot' : day === yesterday.getTime() ? 'Dje' : dayLabel(day)}</SectionTitle>
          {rows.map((row) => {
            const delta = row.after - row.before;
            return (
              <Card key={row.id} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <FormIcon form={row.medicine.form} />
                <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 140 }}>
                  <Body style={{ ...sys.bold }}>{row.medicine.name} {row.medicine.strength}</Body>
                  <Muted>{formLabel(row.medicine.form)}</Muted>
                  <Muted>{row.by} · {hhmm(row.at)}</Muted>
                </View>
                <View style={{ gap: 4 }}>
                  <BigNumber>{row.before} → {row.after}</BigNumber>
                  <Pill label={changeLabel(row.reason, delta)}
                    color={delta > 0 ? c.greenText : delta < 0 ? c.red : c.muted}
                    bg={delta > 0 ? c.greenSoft : delta < 0 ? c.redSoft : c.card2} />
                </View>
              </Card>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}
