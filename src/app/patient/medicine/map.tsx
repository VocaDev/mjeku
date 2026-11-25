// Map of the pharmacies that have the medicine (from the "Harta" button on the medicine screen).
// Tap a marker to select the pharmacy; the card at the bottom reserves, calls or gives directions.
// Uses the default map of the phone (Apple Maps on iPhone, Google Maps on Android): no API key in Expo Go.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccountScreen } from '@/auth/gate';
import { PharmacyActions } from '@/components/PharmacyActions';
import { Button, Card, Empty, Muted, Pill, Skeleton } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine } from '@/data/api';
import { coordsOf } from '@/data/geo';
import { km } from '@/lib/format';
import { distanceKm, haversineKm, sortByDistance, type Coords } from '@/lib/location';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, fixed, makeStyles, useColors, useIsDark } from '@/theme';

/** Farther than this from the pharmacies and the phone's position is left out of the view (testing from another city). */
const MAX_FIT_KM = 30;

export default function PharmacyMap() {
  const c = useColors();
  const st = useStyles();
  const dark = useIsDark();
  const insets = useSafeAreaInsets();
  const { medId } = useLocalSearchParams<{ medId: string }>();
  const { coords, source } = useLocation();
  const openAccountScreen = useAccountScreen();
  const map = useRef<MapView>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const { data: med } = useQuery(() => getMedicine(medId), [medId]);
  const { data: found } = useQuery(() => pharmaciesWithMedicine(medId), [medId]);

  if (!found || med === undefined) {
    return (
      <View style={st.fill}>
        <Stack.Screen options={{ title: 'Harta' }} />
        <Skeleton />
      </View>
    );
  }
  if (!med || !found.length) {
    return (
      <View style={st.fill}>
        <Stack.Screen options={{ title: 'Harta' }} />
        <Empty title="Asnjë barnatore për hartë" text="Asnjë barnatore afër nuk e ka këtë bar në sistem." />
      </View>
    );
  }

  const list = sortByDistance(found, coords, (a) => a.pharmacy);
  const selected = list.find((a) => a.pharmacy.id === picked) ?? list[0];
  const sp = selected.pharmacy;

  const reserve = (pharmacyId: string) =>
    openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: med.id, pharmacyId } });

  // What the first view shows: all the pharmacies, and the phone's position if it is near them.
  const points: Coords[] = list.flatMap(({ pharmacy }) => coordsOf(pharmacy.id) ?? []);
  const showMe = source === 'device' && points.some((p) => haversineKm(coords, p) <= MAX_FIT_KM);
  const fit = () => {
    const all = showMe ? [...points, coords] : points;
    map.current?.fitToCoordinates(all, {
      edgePadding: { top: 60, right: 60, bottom: 280 + insets.bottom, left: 60 },
      animated: false,
    });
  };

  return (
    <View style={st.fill}>
      <Stack.Screen options={{ title: 'Harta' }} />
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...(points[0] ?? coords), latitudeDelta: 0.04, longitudeDelta: 0.04 }}
        onMapReady={fit}
        showsUserLocation={showMe}
        userInterfaceStyle={dark ? 'dark' : 'light'}
        onPress={() => setPicked(null)}>
        {list.map(({ pharmacy: p, qty }) => {
          const at = coordsOf(p.id);
          if (!at) return null;
          return (
            <Marker
              key={p.id}
              coordinate={at}
              title={p.name}
              description={`${km(distanceKm(coords, p))} · ${qty <= 2 ? `pak: ${qty}` : `në stok: ${qty}`}`}
              pinColor={p.id === sp.id ? c.blue : c.green}
              onPress={() => setPicked(p.id)}
              onCalloutPress={() => reserve(p.id)}
            />
          );
        })}
      </MapView>

      <View style={[st.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <Card style={st.card}>
          <View style={st.rowBetween}>
            <Text style={st.name}>{sp.name}</Text>
            <Text style={st.km}>{km(distanceKm(coords, sp))}</Text>
          </View>
          <Muted>
            {sp.address} · {sp.hours}
          </Muted>
          <View style={st.rowBetween}>
            {selected.qty <= 2 ? (
              <Pill label={`PAK: ${selected.qty}`} color={c.ink} bg={c.amberSoft} />
            ) : (
              <Pill label={`NË STOK: ${selected.qty}`} color={c.green} bg={c.greenSoft} />
            )}
            <Button label="Rezervo" small variant="green" onPress={() => reserve(sp.id)} />
          </View>
          <PharmacyActions pharmacy={sp} />
        </Card>
        <Muted style={st.count}>
          {med.name} · {list.length === 1 ? '1 barnatore e ka' : `${list.length} barnatore e kanë`}
        </Muted>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: c.paper },
    sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, gap: 6 },
    card: { gap: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    name: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink, flex: 1 },
    km: { fontFamily: f.bodyBold, fontSize: 15, color: c.muted },
    count: { textAlign: 'center', color: fixed.white, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },
  }),
);
