import { View } from 'react-native';

import { Button, Icon } from '@/components/ui';
import type { Pharmacy } from '@/data/demo';
import { call, directions } from '@/lib/native';
import { useColors } from '@/theme';

/** Visible "Telefono" + "Udhëzime" buttons (the long-press menu offers the same). */
export function PharmacyActions({ pharmacy }: { pharmacy: Pharmacy }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
      <Button
        label="Telefono"
        small
        variant="ghost"
        style={{ flex: 1 }}
        onPress={() => call(pharmacy.phone)}
        icon={<Icon ios="phone.fill" md="call" size={18} color={c.ink} />}
      />
      <Button
        label="Udhëzime"
        small
        variant="ghost"
        style={{ flex: 1 }}
        onPress={() => directions(pharmacy.name, pharmacy.address)}
        icon={<Icon ios="map.fill" md="map" size={18} color={c.ink} />}
      />
    </View>
  );
}
