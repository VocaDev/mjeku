import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, StyleSheet, View } from 'react-native';

import { verificationKey } from '@/components/admin/keys';
import { usePendingKeys } from '@/components/Toast';
import { Icon } from '@/components/ui';
import { listVerifications } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { radius, touch, type, useColors } from '@/theme';

const TABS = [
  { name: '(home)', title: 'Paneli', sf: 'square.grid.2x2', md: 'dashboard' },
  { name: 'verify', title: 'Verifiko', sf: 'checkmark.seal', md: 'verified' },
  { name: 'catalogue', title: 'Barnat', sf: 'books.vertical', md: 'library_books' },
  { name: 'profile', title: 'Profili', sf: 'person.crop.circle', md: 'person' },
] as const;

export default function AdminTabs() {
  const c = useColors();
  const pending = usePendingKeys();
  const { data } = useQuery(() => listVerifications('pending'), []);
  // A request that is being approved or refused no longer waits, even before the write is done.
  const waiting = data?.filter((item) => !pending.has(verificationKey(item.kind, item.id))).length ?? 0;

  if (Platform.OS === 'web') {
    return (
      <Tabs screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.ink,
        tabBarInactiveTintColor: c.muted,
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: type.tabLabel,
        tabBarItemStyle: styles.item,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 'auto', minHeight: 74, paddingVertical: 6 },
        tabBarBadgeStyle: { backgroundColor: c.red, color: c.onRed, fontSize: type.pill.fontSize },
      }}>
        {TABS.map(({ name, title, sf, md }) => (
          <Tabs.Screen key={name} name={name} options={{
            title,
            tabBarBadge: name === 'verify' && waiting ? waiting : undefined,
            tabBarAccessibilityLabel: name === 'verify' && waiting ? `Verifiko, ${waiting} në pritje` : title,
            tabBarIcon: ({ focused }) => (
              <View style={[styles.icon, focused && { backgroundColor: c.amberSoft }]}>
                <Icon ios={sf} md={md} color={focused ? c.amberText : c.muted} />
              </View>
            ),
          }} />
        ))}
      </Tabs>
    );
  }

  return (
    <NativeTabs
      tintColor={c.amberText}
      iconColor={{ default: c.muted, selected: c.amberText }}
      labelStyle={{ default: { ...type.tabLabel, color: c.muted }, selected: { ...type.tabLabel, color: c.ink } }}
      backgroundColor={c.card}
      indicatorColor={c.amberSoft}
      badgeBackgroundColor={c.red}
      badgeTextColor={c.onRed}
      minimizeBehavior="never">
      {TABS.map(({ name, title, sf, md }) => (
        <NativeTabs.Trigger key={name} name={name}>
          <NativeTabs.Trigger.Icon sf={sf} md={md} />
          <NativeTabs.Trigger.Label>{title}</NativeTabs.Trigger.Label>
          {name === 'verify' && waiting ? <NativeTabs.Trigger.Badge>{String(waiting)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

const styles = StyleSheet.create({
  item: { minHeight: touch.min, minWidth: touch.min },
  icon: { width: 56, height: 32, borderRadius: radius.pill, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
});
