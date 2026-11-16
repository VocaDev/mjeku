// Admin: the shared medicine catalogue (MVP 15). Pharmacies pick from it, so a medicine is written the same everywhere.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Empty, MedLabel, Muted, Screen, Skeleton } from '@/components/ui';
import { listMedicines } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export default function Catalogue() {
  const c = useColors();
  const st = useStyles();
  const [query, setQuery] = useState('');
  const { data, refresh } = useQuery(() => listMedicines(), []);
  const { refreshing, onRefresh } = useRefresh(refresh);

  const q = fold(query.trim());
  const list = (data ?? [])
    .filter((m) => !q || [m.name, ...m.aliases].some((n) => fold(n).includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Muted>{data ? `${data.length} barna në katalog. Prek një bar për ta ndryshuar, ose + për të shtuar.` : ' '}</Muted>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Kërko në katalog"
        placeholderTextColor={c.grey}
        style={st.search}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel="Kërko në katalog"
      />
      {!data ? <Skeleton lines={2} /> : null}
      {data && !list.length ? <Empty title="Asnjë bar" text="Shtoje me butonin + lart." /> : null}
      {list.map((m) => (
        <MedLabel
          key={m.id}
          name={m.name}
          strength={m.strength}
          form={m.form}
          rx={m.rx}
          stripe={m.rx ? c.amber : c.green}
          onPress={() => router.push({ pathname: '/admin/medicine', params: { id: m.id } })}
        />
      ))}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    search: {
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderColor: c.line,
      borderRadius: 14,
      paddingHorizontal: 14,
      minHeight: 52,
      fontFamily: f.body,
      fontSize: 17,
      color: c.ink,
    },
  }),
);
