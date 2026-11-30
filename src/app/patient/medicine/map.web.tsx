// react-native-maps has no web support. On web, the same pharmacies are listed by distance.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAccountScreen } from '@/auth/gate';
import { LocationNote } from '@/components/LocationNote';
import { BigNumber, Button, Card, Empty, ErrorState, Icon, Muted, Screen, SectionTitle, Segmented, Skeleton, StockPill } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine } from '@/data/api';
import { km } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, makeStyles, type, useColors } from '@/theme';

export default function PharmacyMap() {
  const c = useColors();
  const st = useStyles();
  const { medId, fromList } = useLocalSearchParams<{ medId: string; fromList?: string }>();
  const { coords } = useLocation();
  const openAccountScreen = useAccountScreen();
  const [refreshing, setRefreshing] = useState(false);

  const query = useQuery(async () => {
    const [med, found] = await Promise.all([getMedicine(medId), pharmaciesWithMedicine(medId)]);
    return { med, found };
  }, [medId]);
  const list = sortByDistance(query.data?.found ?? [], coords, (item) => item.pharmacy);

  const showList = () => {
    if (fromList === '1' && router.canGoBack()) router.back();
    else if (medId) router.replace({ pathname: '/patient/medicine/[id]', params: { id: medId } });
    else router.replace('/patient');
  };
  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Harta' }} />
      <Screen header={false} refreshing={refreshing} onRefresh={refresh}>
        <View style={st.row}>
          <Button label="Kërko" small variant="link" onPress={() => router.dismissTo('/patient')}
            icon={<Icon ios="arrow.backward" md="arrow_back" size={20} color={c.greenText} />} />
          <View style={st.switch}><Segmented values={['Lista', 'Harta']} index={1} onChange={showList} /></View>
        </View>
        {query.error && !query.data ? (
          <ErrorState onRetry={refresh} />
        ) : !query.data ? (
          <Skeleton />
        ) : !query.data.med || !list.length ? (
          <Empty title="Asnjë barnatore për hartë" text="Kthehu te lista për të pyetur barnatoret afër."
            actionLabel="Shih listën" onAction={showList} />
        ) : (
          <>
            <Muted>Harta hapet në aplikacionin e telefonit. Këtu i sheh barnatoret sipas distancës.</Muted>
            <LocationNote />
            <SectionTitle>{query.data.med.name} · {list.length === 1 ? '1 barnatore afër e ka' : `${list.length} barnatore afër e kanë`}</SectionTitle>
            {list.map(({ pharmacy, qty }) => (
              <Card key={pharmacy.id}>
                <View style={st.row}>
                  <Text style={st.name}>{pharmacy.name}</Text>
                  <BigNumber style={st.distance}>{km(distanceKm(coords, pharmacy))}</BigNumber>
                </View>
                <Muted>{pharmacy.address}</Muted>
                <StockPill qty={qty} />
                <Button label="Rezervo" variant="green" onPress={() =>
                  openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId, pharmacyId: pharmacy.id } })
                } />
              </Card>
            ))}
          </>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  switch: { width: 150, maxWidth: '100%' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  name: { ...type.body, fontFamily: f.bodyBold, color: c.ink, flexShrink: 1 },
  distance: { fontSize: 20 },
}));
