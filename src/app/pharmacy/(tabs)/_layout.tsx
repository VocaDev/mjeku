import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { Platform, Text } from 'react-native';

import { pharmacyQueue } from '@/components/pharmacy/logic';
import { usePharmacyWork } from '@/components/PharmacyActions';
import { usePendingKeys } from '@/components/Toast';
import { Icon } from '@/components/ui';
import { useNow } from '@/lib/useNow';
import { useKeyboardShown } from '@/lib/useKeyboardShown';
import { useTabLabel } from '@/lib/useTabLabel';
import { sys, type, useColors } from '@/theme';

const tabs = [
  { name: '(home)', label: 'Sot', ios: 'calendar', md: 'today' },
  { name: 'reservations', label: 'Rezervimet', ios: 'list.bullet', md: 'list' },
  { name: 'stock', label: 'Stoku', ios: 'shippingbox', md: 'inventory_2' },
  { name: 'profile', label: 'Profili', ios: 'person', md: 'person' },
] as const satisfies readonly { name: string; label: string; ios: SFSymbol; md: AndroidSymbol }[];
const NAMES = tabs.map((tab) => tab.label);

export default function PharmacyTabs() {
  const c = useColors();
  const tabLabel = useTabLabel(NAMES);
  const typing = useKeyboardShown();
  const { requests, reservations } = usePharmacyWork();
  const pending = usePendingKeys();
  const now = useNow();
  const badge = pharmacyQueue(requests.data ?? [], reservations.data ?? [], now).filter((task) => !pending.has(task.key)).length;

  if (Platform.OS === 'web') {
    return (
      <Tabs screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.greenText,
        tabBarInactiveTintColor: c.muted,
        tabBarAllowFontScaling: true,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: { height: 72, paddingTop: 5, paddingBottom: 8, backgroundColor: c.surface, borderTopColor: c.hairline },
        tabBarItemStyle: { minHeight: 48, minWidth: 48 },
        tabBarBadgeStyle: { backgroundColor: c.red, color: c.onRed, ...sys.bold, fontSize: 14 },
      }}>
        {tabs.map(({ name, label, ios, md }) => (
          <Tabs.Screen key={name} name={name} options={{
            title: label,
            tabBarLabel: ({ color }) => (
              <Text maxFontSizeMultiplier={1.3} style={[type.tabLabel, { color, textAlign: 'center' }]}>{label}</Text>
            ),
            tabBarBadge: name === '(home)' && badge ? badge : undefined,
            tabBarIcon: ({ focused }) => <Icon ios={ios} md={md} size={22} color={focused ? c.greenText : c.muted} />,
          }} />
        ))}
      </Tabs>
    );
  }
  return (
    <NativeTabs tintColor={c.greenText} backgroundColor={c.surface} hidden={typing} disableIndicator
      // Android shows only the chosen tab's name unless it is told to show them all.
      labelVisibilityMode="labeled"
      labelStyle={tabLabel}
      badgeBackgroundColor={c.red} badgeTextColor={c.onRed}>
      {tabs.map(({ name, label, ios, md }) => (
        <NativeTabs.Trigger key={name} name={name}>
          <NativeTabs.Trigger.Icon sf={ios} md={md} />
          <NativeTabs.Trigger.Label>{label}</NativeTabs.Trigger.Label>
          {name === '(home)' && badge ? <NativeTabs.Trigger.Badge>{String(badge)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
