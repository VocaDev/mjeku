// Admin: the shared medicine catalogue (MVP 15). Pharmacies pick from it, so a medicine is written the same everywhere.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { TopTitle } from '@/components/nav';
import { Button, Empty, ErrorState, Icon, LinkText, MedLabel, Muted, Screen, Skeleton } from '@/components/ui';
import { listMedicines, rxStatus } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { makeStyles, radius, touch, type, useColors } from '@/theme';

const webInputStyle = Platform.OS === 'web' ? { outlineWidth: 0 } : undefined;

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const addMedicine = () => router.push('/admin/medicine');

/** A screen full of rows is enough; thousands would freeze it. */
const SHOWN = 100;

export default function Catalogue() {
  const c = useColors();
  const st = useStyles();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const { data, error, refresh } = useQuery(() => listMedicines(), []);
  const { refreshing, onRefresh } = useRefresh(refresh);

  const q = fold(query.trim());
  const found = (data ?? [])
    .filter((m) => !q || [m.name, ...m.aliases].some((n) => fold(n).includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const list = found.slice(0, SHOWN);

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle
        title="Katalogu"
        right={(
          <Button
            label="Shto bar"
            small
            variant="green"
            onPress={addMedicine}
            icon={<Icon ios="plus" md="add" size={20} color={c.onGreen} />}
          />
        )}
      />
      <Muted>{data ? `${data.length} barna në katalog. Prek një bar për ta ndryshuar.` : ' '}</Muted>

      <View style={[st.search, Platform.OS === 'web' && focused && st.searchFocused]}>
        <Icon ios="magnifyingglass" md="search" size={22} color={c.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Kërko në katalog"
          placeholderTextColor={c.muted}
          style={[st.input, webInputStyle]}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Kërko në katalog"
        />
        {query ? <LinkText label="Pastro" onPress={() => setQuery('')} /> : null}
      </View>

      {!data ? (
        error ? <ErrorState onRetry={() => void onRefresh()} /> : <><Skeleton lines={2} /><Skeleton lines={2} /></>
      ) : !list.length ? (
        q ? (
          <Empty
            title={`Nuk e gjetëm "${query.trim()}"`}
            text="Provo emrin tregtar ose një emër tjetër."
            actionLabel="Pastro kërkimin"
            onAction={() => setQuery('')}
          />
        ) : (
          <Empty title="Katalogu është bosh" text="Shto barin e parë që barnatoret ta zgjedhin." actionLabel="Shto bar" onAction={addMedicine} />
        )
      ) : (
        list.map((m) => (
          <MedLabel
            key={m.id}
            name={m.name}
            strength={m.strength}
            form={m.form}
            rx={rxStatus(m) === 'yes'}
            otc={rxStatus(m) === 'no'}
            note={rxStatus(m) === 'unknown' ? 'Recetë: e panjohur' : undefined}
            stripe={rxStatus(m) === 'yes' ? c.amber : rxStatus(m) === 'no' ? c.green : c.grey}
            onPress={() => router.push({ pathname: '/admin/medicine', params: { id: m.id } })}
          />
        ))
      )}
      {found.length > SHOWN ? <Muted>Po shfaqen {SHOWN} nga {found.length}. Kërko për t’i parë të tjerët.</Muted> : null}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: touch.primary,
      paddingHorizontal: 14,
      borderWidth: 2,
      borderRadius: radius.input, borderCurve: 'continuous',
      borderColor: c.field,
      backgroundColor: c.card,
    },
    searchFocused: { borderColor: c.greenText },
    input: { ...type.body, color: c.ink, flex: 1, minWidth: 0, minHeight: touch.min, paddingVertical: 8 },
  }),
);
