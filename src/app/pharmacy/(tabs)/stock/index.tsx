import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Icon, MedLabel, Muted, Pill, Screen, Segmented } from '@/components/ui';
import { heldCount, searchMedicines, setStock, useDemo } from '@/data/demo';
import { haptic } from '@/lib/haptics';
import { f, makeStyles, useColors } from '@/theme';

const FILTERS = ['Të gjitha', 'Pa stok', 'Kërkohen'] as const;

export default function PharmacyStock() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const s = useDemo();
  const phId = user.linkedId ?? 'ph1';
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(0);

  const qty = (medId: string) => s.stock[phId]?.[medId] ?? 0;
  const demand = (medId: string) => s.requests.filter((r) => r.status === 'open' && r.medId === medId).length;
  const held = (medId: string) => heldCount(s, phId, medId);

  const list = useMemo(() => {
    const base = query.trim() ? searchMedicines(s, query) : s.medicines;
    return base.filter((m) => {
      if (filter === 1) return (s.stock[phId]?.[m.id] ?? 0) === 0;
      if (filter === 2) return s.requests.some((r) => r.status === 'open' && r.medId === m.id);
      return true;
    });
  }, [s, query, filter, phId]);

  const step = (medId: string, next: number) => {
    haptic.tick();
    setStock(phId, medId, next);
  };

  return (
    <Screen>
      <Muted>Pacientët ju gjejnë vetëm për barnat që keni në stok. Mbajeni të saktë.</Muted>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Kërko barin"
        placeholderTextColor={c.grey}
        style={st.search}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel="Kërko në stok"
      />
      <Segmented values={[...FILTERS]} index={filter} onChange={setFilter} />

      {list.length ? null : <Muted style={{ textAlign: 'center', marginTop: 12 }}>Asgjë këtu.</Muted>}

      {list.map((m) => {
        const n = qty(m.id);
        const d = demand(m.id);
        const h = held(m.id);
        return (
          <View key={m.id} style={{ gap: 6 }}>
            <MedLabel
              name={m.name}
              strength={m.strength}
              form={m.form}
              stripe={n === 0 ? c.red : n <= 2 ? c.amber : c.green}
              right={
                <View style={st.stepper}>
                  <Pressable
                    onPress={() => step(m.id, n - 1)}
                    disabled={n <= h}
                    style={({ pressed }) => [st.stepBtn, (pressed || n <= h) && { opacity: 0.5 }]}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Pakëso ${m.name}`}>
                    <Icon ios="minus" md="remove" size={18} />
                  </Pressable>
                  <Text style={st.qty} maxFontSizeMultiplier={1.3}>
                    {n}
                  </Text>
                  <Pressable
                    onPress={() => step(m.id, n + 1)}
                    style={({ pressed }) => [st.stepBtn, pressed && { opacity: 0.5 }]}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Shto ${m.name}`}>
                    <Icon ios="plus" md="add" size={18} />
                  </Pressable>
                </View>
              }
            />
            {h ? (
              <View style={{ paddingLeft: 6 }}>
                <Pill
                  label={h === 1 ? '1 COPË E MBAJTUR PËR REZERVIM' : `${h} COPË TË MBAJTURA PËR REZERVIME`}
                  color={c.green}
                  bg={c.greenSoft}
                />
              </View>
            ) : null}
            {d ? (
              <View style={{ paddingLeft: 6 }}>
                <Pill
                  label={d === 1 ? '1 PACIENT E KËRKON TANI' : `${d} PACIENTË E KËRKOJNË TANI`}
                  color={c.ink}
                  bg={c.amberSoft}
                />
              </View>
            ) : null}
          </View>
        );
      })}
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
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    stepBtn: {
      width: 40,
      height: 40,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qty: { fontFamily: f.display, fontSize: 22, color: c.ink, minWidth: 34, textAlign: 'center' },
  }),
);
