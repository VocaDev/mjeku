import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { Icon } from '@/components/ui';
import { TabStack } from '@/components/nav';

function AddButton() {
  return (
    <Pressable
      onPress={() => router.push('/admin/medicine')}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Shto bar në katalog"
      style={{ padding: 4 }}>
      <Icon ios="plus" md="add" size={26} />
    </Pressable>
  );
}

export default function Layout() {
  return <TabStack title="Katalogu" right={() => <AddButton />} />;
}
