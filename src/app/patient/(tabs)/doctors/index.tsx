import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, Chip, Muted, Screen } from '@/components/ui';
import { freeSlots, startOfDay, useDemo } from '@/data/demo';
import { hhmm, km, relativeDay } from '@/lib/format';
import { call, directions, showActions } from '@/lib/native';
import { f, makeStyles, useColors } from '@/theme';

const DAY = 86_400_000;

export default function DoctorsTab() {
  const c = useColors();
  const st = useStyles();
  const s = useDemo();
  const [spec, setSpec] = useState<string | null>(null);

  const specialties = useMemo(() => [...new Set(s.doctors.map((d) => d.specialty))], [s.doctors]);
  const list = s.doctors.filter((d) => !spec || d.specialty === spec).sort((a, b) => a.km - b.km);

  const nextFree = (doctorId: string) => {
    const today = startOfDay();
    for (let i = 0; i < 7; i++) {
      const slot = freeSlots(s, doctorId, today + i * DAY)[0];
      if (slot) return `${relativeDay(today + i * DAY, today)} ${hhmm(slot)}`;
    }
    return null;
  };

  const open = (id: string) => router.push({ pathname: '/patient/doctor/[id]', params: { id } });

  return (
    <Screen>
      <Muted>Mjekët afër teje, me orarin e lirë të radhës.</Muted>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
        style={{ marginHorizontal: -20 }}>
        <Chip label="Të gjithë" active={!spec} onPress={() => setSpec(null)} color={c.blue} />
        {specialties.map((sp) => (
          <Chip key={sp} label={sp} active={spec === sp} onPress={() => setSpec(sp)} color={c.blue} />
        ))}
      </ScrollView>

      {list.map((d) => {
        const free = nextFree(d.id);
        return (
          <Card
            key={d.id}
            onPress={() => open(d.id)}
            onLongPress={() =>
              showActions(d.name, [
                { label: 'Cakto termin', onPress: () => open(d.id) },
                { label: 'Telefono', onPress: () => call(d.phone) },
                { label: 'Udhëzime', onPress: () => directions(d.clinic, d.address) },
              ])
            }
            accessibilityLabel={`${d.name}, ${d.specialty}, ${km(d.km)}`}>
            <View style={st.rowBetween}>
              <Text style={st.name}>{d.name}</Text>
              <Text style={st.km}>{km(d.km)}</Text>
            </View>
            <Muted>
              {d.specialty} · {d.clinic}
            </Muted>
            <View style={st.rowBetween}>
              <Text style={st.meta}>
                ★ {d.rating.toFixed(1)} · {d.price} €
              </Text>
              {free ? <Text style={st.free}>E lirë: {free}</Text> : <Muted>Pa termine këtë javë</Muted>}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    name: { fontFamily: f.bodyBold, fontSize: 18, color: c.ink, flex: 1 },
    km: { fontFamily: f.bodyBold, fontSize: 15, color: c.muted },
    meta: { fontFamily: f.bodyBold, fontSize: 15, color: c.ink },
    free: { fontFamily: f.bodyBold, fontSize: 15, color: c.blue },
  }),
);
