import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { TabStack } from '@/components/nav';
import { Icon } from '@/components/ui';

function HistoryButton() {
  return (
    <Pressable
      onPress={() => router.push('/pharmacy/stock-history')}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Historiku i stokut"
      style={{ padding: 4 }}>
      <Icon ios="clock.arrow.circlepath" md="history" size={24} />
    </Pressable>
  );
}

export default function Layout() {
  return <TabStack title="Stoku" right={() => <HistoryButton />} />;
}
