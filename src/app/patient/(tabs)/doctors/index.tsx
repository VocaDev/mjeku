import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { LocationNote } from '@/components/LocationNote';
import { Card, Chip, Muted, Screen } from '@/components/ui';
import { listDoctors, startOfDay } from '@/data/api';
import { hhmm, km, relativeDay } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { call, directions, showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, makeStyles, useColors } from '@/theme';

export default function DoctorsTab() {
  const c = useColors();
  const st = useStyles();
  const { data: doctors = [] } = useQuery(listDoctors, []);
  const { coords } = useLocation();
  const [spec, setSpec] = useState<string | null>(null);
  const today = startOfDay();

  const specialties = [...new Set(doctors.map((d) => d.specialty))];
  const list = sortByDistance(
    doctors.filter((d) => !spec || d.specialty === spec),
    coords,
    (d) => d,
  );

  const nextFree = (slot: number | null) =>
    slot ? `${relativeDay(startOfDay(slot), today)} ${hhmm(slot)}` : null;

  const open = (id: string) => router.push({ pathname: '/patient/doctor/[id]', params: { id } });

  return (
    <Screen>
      <Muted>Mjekët afër teje, me orarin e lirë të radhës.</Muted>
      <LocationNote />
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
        const free = nextFree(d.nextFree);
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
            accessibilityLabel={`${d.name}, ${d.specialty}, ${km(distanceKm(coords, d))}`}>
            <View style={st.rowBetween}>
              <Text style={st.name}>{d.name}</Text>
              <Text style={st.km}>{km(distanceKm(coords, d))}</Text>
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
