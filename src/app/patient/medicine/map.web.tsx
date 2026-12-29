// react-native-maps has no web version. In the browser each pharmacy opens in the browser's own map instead.
import { useLocalSearchParams } from 'expo-router';

import { LocationNote } from '@/components/LocationNote';
import { Offline, PageHeader, StockWords } from '@/components/patient/parts';
import { pharmacyLine } from '@/components/patient/words';
import { Button, EmptyState, ErrorState, Group, LoadingRows, Meta, Row, Screen } from '@/components/ui';
import { pharmaciesWithMedicine } from '@/data/api';
import { sortByDistance } from '@/lib/location';
import { directions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

export default function PharmacyMap() {
  const { medId } = useLocalSearchParams<{ medId: string }>();
  const { coords } = useLocation();
  const now = useNow();
  const { data, failure, refresh } = useQuery(() => pharmaciesWithMedicine(medId), [medId]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <PageHeader title="Harta" />
      {!data ? (failure ? <ErrorState text={failure.message} onRetry={onRefresh} busy={refreshing} /> : <LoadingRows />)
        : !data.length ? <EmptyState title="Asnjë barnatore për hartë" text="Kthehu te bari për t'i pyetur barnatoret." /> : (
          <>
            <Offline failed={!!failure} onRetry={onRefresh} />
            <Meta>Harta me të gjitha barnatoret është në aplikacionin e telefonit. Këtu e hap rrugën për secilën.</Meta>
            <Group>
              {sortByDistance(data, coords, (item) => item.pharmacy).map(({ pharmacy, qty }) => (
                <Row key={pharmacy.id} title={pharmacy.name} meta={[pharmacy.address, pharmacyLine(pharmacy, coords, now)]} status={<StockWords qty={qty} />}
                  action={<Button label="Rruga" variant="soft" size="small" accessibilityLabel={`Rruga te ${pharmacy.name}`}
                    onPress={() => directions(pharmacy.name, pharmacy.address)} />} />
              ))}
            </Group>
            <LocationNote />
          </>
        )}
    </Screen>
  );
}
