// The same pharmacies as the medicine page, on a map. The chosen one stands under it, with the one button. The browser gets
// a list with directions instead (map.web.tsx): react-native-maps has no web version.
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccountScreen } from '@/auth/gate';
import { PageHeader, stockWords, StockWords } from '@/components/patient/parts';
import { pharmacyLine, pharmacyNow } from '@/components/patient/words';
import { Button, distanceLabel, EmptyState, ErrorState, Icon, LoadingRows, Row, shortPharmacy } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine } from '@/data/api';
import { coordsOf } from '@/data/geo';
import { distanceKm, haversineKm, sortByDistance, type Coords } from '@/lib/location';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { makeStyles, space, touch, useColors, useIsDark } from '@/theme';

const MAX_FIT_KM = 30;

export default function PharmacyMap() {
  const c = useColors();
  const st = useStyles();
  const dark = useIsDark();
  const insets = useSafeAreaInsets();
  const { medId } = useLocalSearchParams<{ medId: string }>();
  const { coords, source } = useLocation();
  const now = useNow();
  const openAccountScreen = useAccountScreen();
  const map = useRef<MapView>(null);
  const [picked, setPicked] = useState<string>();
  const { data, failure, retry } = useQuery(async () => {
    const [medicine, found] = await Promise.all([getMedicine(medId), pharmaciesWithMedicine(medId)]);
    return { medicine, found };
  }, [medId]);
  const list = sortByDistance(data?.found ?? [], coords, (item) => item.pharmacy);
  const selected = list.find((item) => item.pharmacy.id === picked)
    ?? list.find((item) => pharmacyNow(item.pharmacy, now).open) ?? list[0];
  const points: Coords[] = list.flatMap(({ pharmacy }) => coordsOf(pharmacy.id) ?? []);
  const showMe = source === 'device' && points.some((p) => haversineKm(coords, p) <= MAX_FIT_KM);

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/patient/medicine/[id]', params: { id: medId } });
  };
  const fit = () => {
    const all = showMe ? [...points, coords] : points;
    if (all.length < 2) return;
    map.current?.fitToCoordinates(all, { edgePadding: { top: 60, right: 60, bottom: 60, left: 60 }, animated: false });
  };

  if (!data || !data.medicine || !selected) {
    return (
      <View style={st.state}>
        <PageHeader title="Harta" />
        {data ? <EmptyState title="Asnjë barnatore për hartë" text="Kthehu te bari për t'i pyetur barnatoret." actionLabel="Kthehu te bari" onAction={back} />
          : failure ? <ErrorState text={failure.message} onRetry={() => void retry()} /> : <LoadingRows />}
      </View>
    );
  }
  const { pharmacy, qty } = selected;
  const { open, opens } = pharmacyNow(pharmacy, now);
  return (
    <View style={st.fill}>
      <PageHeader title={data.medicine.name} />
      <MapView ref={map} style={st.fill} initialRegion={{ ...(points[0] ?? coords), latitudeDelta: 0.04, longitudeDelta: 0.04 }}
        onMapReady={fit} showsUserLocation={showMe} userInterfaceStyle={dark ? 'dark' : 'light'}>
        {list.map(({ pharmacy: place, qty: boxes }) => {
          const position = coordsOf(place.id);
          if (!position) return null;
          const on = place.id === pharmacy.id;
          const takes = pharmacyNow(place, now).open;
          return (
            <Marker key={`${place.id}:${on}:${takes}`} coordinate={position} anchor={{ x: 0.5, y: 0.5 }} zIndex={on ? 1 : 0}
              accessibilityLabel={`${place.name}, ${distanceLabel(distanceKm(coords, place))}, ${takes ? stockWords(boxes) : 'mbyllur tani'}`}
              onPress={() => setPicked(place.id)}>
              <View collapsable={false} style={[st.pin, { backgroundColor: on ? c.ink : takes ? c.green : c.field }]}>
                <Icon ios="cross.fill" md="add" color={c.surface} size={on ? 24 : 18} />
              </View>
            </Marker>
          );
        })}
      </MapView>
      <View style={[st.details, { paddingBottom: insets.bottom + space[16] }]}>
        <Row title={pharmacy.name} chevron onPress={() => router.push({ pathname: '/patient/pharmacy/[id]', params: { id: pharmacy.id } })}
          meta={[pharmacy.address, pharmacyLine(pharmacy, coords, now)]} status={<StockWords qty={qty} />} />
        <Button label={open ? `Rezervo te ${shortPharmacy(pharmacy.name)}` : opens ?? 'E mbyllur tani'} variant="green" disabled={!open}
          onPress={() => openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId, pharmacyId: pharmacy.id } })} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  fill: { flex: 1, backgroundColor: c.page },
  state: { flex: 1, backgroundColor: c.page, paddingHorizontal: space[20] },
  pin: {
    width: touch.hit, height: touch.hit, borderRadius: touch.hit / 2, borderWidth: 2, borderColor: c.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  details: { paddingHorizontal: space[20], gap: space[12], backgroundColor: c.page },
}));
