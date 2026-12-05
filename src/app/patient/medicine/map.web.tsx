// The web version of map.tsx. react-native-maps has no web support, so the browser gets the same
// pharmacies as a list, nearest first. The phone app shows the real map.
import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useAccountScreen } from '@/auth/gate';
import { LocationNote } from '@/components/LocationNote';
import { PharmacyActions } from '@/components/PharmacyActions';
import { Button, Card, Empty, Muted, Pill, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine } from '@/data/api';
import { km } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, makeStyles, useColors } from '@/theme';

export default function PharmacyMap() {
  const c = useColors();
  const st = useStyles();
  const { medId } = useLocalSearchParams<{ medId: string }>();
  const { coords } = useLocation();
  const openAccountScreen = useAccountScreen();

  const { data: med } = useQuery(() => getMedicine(medId), [medId]);
  const { data: found } = useQuery(() => pharmaciesWithMedicine(medId), [medId]);

  const list = med && found ? sortByDistance(found, coords, (a) => a.pharmacy) : [];

  return (
    <>
      <Stack.Screen options={{ title: 'Harta' }} />
      <Screen>
        <Card style={st.note}>
          <Muted>Harta shfaqet vetëm në aplikacionin e telefonit. Këtu barnatoret janë të renditura sipas distancës.</Muted>
        </Card>
        {!found || med === undefined ? (
          <Skeleton />
        ) : !med || !list.length ? (
          <Empty title="Asnjë barnatore për hartë" text="Asnjë barnatore afër nuk e ka këtë bar në sistem." />
        ) : (
          <>
            <LocationNote />
            <SectionTitle>
              {med.name} · {list.length === 1 ? '1 barnatore e ka' : `${list.length} barnatore e kanë`}
            </SectionTitle>
            {list.map(({ pharmacy: p, qty }) => (
              <Card key={p.id}>
                <View style={st.rowBetween}>
                  <Text style={st.name}>{p.name}</Text>
                  <Text style={st.km}>{km(distanceKm(coords, p))}</Text>
                </View>
                <Muted>
                  {p.address} · {p.hours}
                </Muted>
                <View style={st.rowBetween}>
                  {qty <= 2 ? (
                    <Pill label={`PAK: ${qty}`} color={c.ink} bg={c.amberSoft} />
                  ) : (
                    <Pill label={`NË STOK: ${qty}`} color={c.green} bg={c.greenSoft} />
                  )}
                  <Button
                    label="Rezervo"
                    small
                    variant="green"
                    onPress={() =>
                      openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: med.id, pharmacyId: p.id } })
                    }
                  />
                </View>
                <PharmacyActions pharmacy={p} />
              </Card>
            ))}
          </>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    note: { backgroundColor: c.blueSoft, borderColor: c.blue },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    name: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink, flex: 1 },
    km: { fontFamily: f.bodyBold, fontSize: 15, color: c.muted },
  }),
);
