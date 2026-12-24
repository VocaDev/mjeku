import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAccountScreen } from '@/auth/gate';
import { BigNumber, Button, Card, Empty, ErrorState, Icon, Muted, Pill, Segmented, Skeleton, StockPill, stockLabel } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine } from '@/data/api';
import { coordsOf } from '@/data/geo';
import { km } from '@/lib/format';
import { distanceKm, haversineKm, sortByDistance, type Coords } from '@/lib/location';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { makeStyles, sys, touch, type, useColors, useIsDark } from '@/theme';

const MAX_FIT_KM = 30;

export default function PharmacyMap() {
  const c = useColors();
  const st = useStyles();
  const dark = useIsDark();
  const { medId, fromList } = useLocalSearchParams<{ medId: string; fromList?: string }>();
  const { coords, source } = useLocation();
  const openAccountScreen = useAccountScreen();
  const map = useRef<MapView>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const query = useQuery(async () => {
    const [med, found] = await Promise.all([getMedicine(medId), pharmaciesWithMedicine(medId)]);
    return { med, found };
  }, [medId]);
  const list = sortByDistance(query.data?.found ?? [], coords, (item) => item.pharmacy);
  const selected = list.find((item) => item.pharmacy.id === picked) ?? list[0];
  const points: Coords[] = list.flatMap(({ pharmacy }) => coordsOf(pharmacy.id) ?? []);
  const showMe = source === 'device' && points.some((p) => haversineKm(coords, p) <= MAX_FIT_KM);

  const showList = () => {
    if (fromList === '1' && router.canGoBack()) router.back();
    else if (medId) router.replace({ pathname: '/patient/medicine/[id]', params: { id: medId } });
    else router.replace('/patient');
  };

  const fit = () => {
    const all = showMe ? [...points, coords] : points;
    if (all.length < 2) return;
    map.current?.fitToCoordinates(all, {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: false,
    });
  };

  return (
    <SafeAreaView style={st.fill} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false, title: 'Harta' }} />
      <View style={st.header}>
        <Button label="Kërko" small variant="link" onPress={() => router.dismissTo('/patient')}
          icon={<Icon ios="arrow.backward" md="arrow_back" size={20} color={c.greenText} />} />
        <View style={st.switch}><Segmented values={['Lista', 'Harta']} index={1} onChange={showList} /></View>
      </View>
      {query.error && !query.data ? (
        <ErrorState onRetry={query.refresh} />
      ) : !query.data ? (
        <Skeleton />
      ) : !query.data.med || !selected ? (
        <Empty title="Asnjë barnatore për hartë" text="Kthehu te lista për të pyetur barnatoret afër."
          actionLabel="Shih listën" onAction={showList} />
      ) : (
        <>
          <MapView
            ref={map}
            style={st.map}
            initialRegion={{ ...(points[0] ?? coords), latitudeDelta: 0.04, longitudeDelta: 0.04 }}
            onMapReady={fit}
            showsUserLocation={showMe}
            userInterfaceStyle={dark ? 'dark' : 'light'}
            onPress={() => setPicked(null)}>
            {list.map(({ pharmacy, qty }) => {
              const position = coordsOf(pharmacy.id);
              if (!position) return null;
              const status = stockLabel(qty);
              const low = status === 'Pak të mbetura';
              return (
                <Marker
                  key={pharmacy.id}
                  coordinate={position}
                  title={pharmacy.name}
                  description={`${status} · ${km(distanceKm(coords, pharmacy))}`}
                  accessibilityLabel={`${pharmacy.name}, ${status}`}
                  anchor={{ x: 0.5, y: 0.5 }}
                  onPress={() => setPicked(pharmacy.id)}>
                  <View collapsable={false} style={[st.pin, { backgroundColor: low ? c.amber : c.green }]}>
                    <Icon ios="storefront.fill" md="storefront" color={low ? c.onAmber : c.onGreen} size={22} />
                  </View>
                </Marker>
              );
            })}
          </MapView>
          <View style={st.details}>
            <View style={st.legend}>
              <Pill label="Ka në stok" color={c.greenText} bg={c.greenSoft} />
              <Pill label="Pak të mbetura" color={c.amberText} bg={c.amberSoft} />
            </View>
            <Card>
              <View style={st.row}>
                <Text style={st.name}>{selected.pharmacy.name}</Text>
                <BigNumber style={st.distance}>{km(distanceKm(coords, selected.pharmacy))}</BigNumber>
              </View>
              <Muted>{selected.pharmacy.address}</Muted>
              <StockPill qty={selected.qty} />
              <Button label="Rezervo" variant="green" onPress={() =>
                openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId, pharmacyId: selected.pharmacy.id } })
              } />
            </Card>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  fill: { flex: 1, backgroundColor: c.paper },
  map: { flex: 1 },
  pin: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, borderCurve: 'continuous', borderWidth: 2, borderColor: c.card, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 8, gap: 12 },
  switch: { width: 150, maxWidth: '100%' },
  details: { paddingHorizontal: 18, paddingVertical: 12, gap: 10 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { ...type.body, ...sys.bold, color: c.ink, flexShrink: 1 },
  distance: { fontSize: 20 },
}));
