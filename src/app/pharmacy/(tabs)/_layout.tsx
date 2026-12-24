import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { Platform, Text, View } from 'react-native';

import { requestKey, reservationKey, usePharmacyWork } from '@/components/PharmacyActions';
import { usePendingKeys } from '@/components/Toast';
import { Icon } from '@/components/ui';
import { radius, sys, type, useColors } from '@/theme';

const tabs = [
  { name: '(home)', label: 'Sot', ios: 'calendar', md: 'today' },
  { name: 'stock', label: 'Stoku', ios: 'shippingbox', md: 'inventory' },
  { name: 'reservations', label: 'Rezervimet', ios: 'receipt', md: 'receipt_long' },
  { name: 'profile', label: 'Profili', ios: 'person', md: 'person' },
] as const satisfies readonly { name: string; label: string; ios: SFSymbol; md: AndroidSymbol }[];

export default function PharmacyTabs() {
  const c = useColors();
  const { requests, reservations } = usePharmacyWork();
  const pending = usePendingKeys();
  const badge =
    (requests.data?.filter((r) => !r.myAnswer && !pending.has(requestKey(r.id))).length ?? 0) +
    (reservations.data?.filter((r) => r.status === 'pending' && !pending.has(reservationKey(r.id))).length ?? 0);

  if (Platform.OS === 'web') {
    return (
      <Tabs screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.ink,
        tabBarInactiveTintColor: c.muted,
        tabBarAllowFontScaling: true,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: { height: 72, paddingTop: 5, paddingBottom: 8, backgroundColor: c.card, borderTopColor: c.line },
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
            tabBarIcon: ({ focused }) => (
              <View style={{ width: 56, height: 32, borderRadius: radius.pill, borderCurve: 'continuous', alignItems: 'center',
                justifyContent: 'center', backgroundColor: focused ? c.greenSoft : 'transparent' }}>
                <Icon ios={ios} md={md} size={22} color={focused ? c.greenText : c.muted} />
              </View>
            ),
          }} />
        ))}
      </Tabs>
    );
  }
  return (
    <NativeTabs tintColor={c.greenText} backgroundColor={c.card}
      labelStyle={{ ...sys.bold, fontSize: type.tabLabel.fontSize }}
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
