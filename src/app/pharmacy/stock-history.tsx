// Every change of the pharmacy's stock: who, when and old -> new (MVP 12).
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Card, Empty, Icon, Muted, Pill, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { getMedicine, listStockHistory, startOfDay, type StockReason } from '@/data/api';
import { dayLabel, hhmm } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

const REASON: Record<Exclude<StockReason, 'manual'>, string> = {
  handover: 'DORËZIM',
  request: 'KËRKESË',
};

/** A change by hand is named by its direction; the other changes by what caused them. */
const changeLabel = (reason: StockReason, delta: number) => {
  if (reason !== 'manual') return REASON[reason];
  return delta > 0 ? 'SHTUAR' : delta < 0 ? 'ULUR' : 'NDRYSHUAR';
};

export default function StockHistory() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const phId = user.linkedId ?? 'ph1';
  const { medId } = useLocalSearchParams<{ medId?: string }>();
  const { data, refresh } = useQuery(
    () => Promise.all([listStockHistory(phId, medId), medId ? getMedicine(medId) : Promise.resolve(null)]),
    [phId, medId],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [rows, med] = data ?? [];

  // Group the rows by day: "Sot", "Dje", then the date.
  const today = startOfDay();
  const groups: { day: number; rows: NonNullable<typeof rows> }[] = [];
  for (const row of rows ?? []) {
    const day = startOfDay(row.at);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  }
  const dayName = (day: number) =>
    day === today ? 'Sot' : day === today - 86_400_000 ? 'Dje' : dayLabel(day);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Muted>
        {med ? `Ndryshimet e stokut për ${med.name} ${med.strength}.` : 'Çdo ndryshim i stokut: kush e bëri, kur, dhe sa ishte para e pas.'}
      </Muted>
      {!data ? <Skeleton lines={2} /> : null}
      {data && !rows?.length ? <Empty title="Asnjë ndryshim ende" text="Kur ndryshon stokun ose dorëzon një rezervim, shfaqet këtu." /> : null}

      {groups.map((g) => (
        <View key={g.day} style={{ gap: 8 }}>
          <SectionTitle>{dayName(g.day)}</SectionTitle>
          {g.rows.map((m) => {
            const up = m.after > m.before;
            return (
              <Card key={m.id} style={st.row} accessibilityLabel={`${m.medicine.name}, ${m.before} në ${m.after}`}>
                <View style={[st.arrow, { backgroundColor: up ? c.greenSoft : c.redSoft }]}>
                  <Icon ios={up ? 'arrow.up' : 'arrow.down'} md={up ? 'arrow_upward' : 'arrow_downward'} size={20} color={up ? c.green : c.red} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={st.name} numberOfLines={1}>
                    {m.medicine.name} <Text style={st.strength}>{m.medicine.strength}</Text>
                  </Text>
                  <Muted>
                    {m.by} · {hhmm(m.at)}
                  </Muted>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={st.change} maxFontSizeMultiplier={1.3}>
                    {m.before} → {m.after}
                  </Text>
                  <Pill label={changeLabel(m.reason, m.after - m.before)} color={c.ink} bg={m.reason === 'manual' ? c.amberSoft : c.line} />
                </View>
              </Card>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    arrow: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    name: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
    strength: { fontFamily: f.body, fontSize: 15, color: c.muted },
    change: { fontFamily: f.display, fontSize: 24, color: c.ink },
  }),
);
