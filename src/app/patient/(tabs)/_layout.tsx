import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { usePatient } from '@/auth/AuthContext';
import { Icon } from '@/components/ui';
import { getPatientSummary } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useKeyboardShown } from '@/lib/useKeyboardShown';
import { useTabLabel } from '@/lib/useTabLabel';
import { touch, type, useColors } from '@/theme';

const TABS = [
  { name: '(home)', title: 'Barnat', sf: 'pills.fill', md: 'medication' },
  { name: 'doctors', title: 'Mjekët', sf: 'stethoscope', md: 'stethoscope' },
  { name: 'mine', title: 'Të miat', sf: 'tray.full.fill', md: 'inventory_2' },
  { name: 'profile', title: 'Profili', sf: 'person.crop.circle', md: 'person' },
] as const;
const NAMES = TABS.map((tab) => tab.title);

export default function PatientTabs() {
  const c = useColors();
  const tabLabel = useTabLabel(NAMES);
  const typing = useKeyboardShown();
  const reduceMotion = useReducedMotion();
  const patientId = usePatient()?.id;
  const { data } = useQuery(async () => (
    patientId ? { patientId, summary: await getPatientSummary(patientId) } : null
  ), [patientId]);

  const summary = data && data.patientId === patientId ? data.summary : null;
  const badge = summary ? summary.replies + summary.readyReservations : 0;

  // The SDK 58 NativeTabs web renderer ignores icons.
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
            tabBarBadge: name === 'mine' && badge ? badge : undefined,
            // Doctors are the blue part of the app, like in the mockups; the other tabs are green.
            tabBarIcon: ({ focused }) => (
              <Icon ios={sf} md={md} color={focused ? (name === 'doctors' ? c.blueText : c.greenText) : c.muted} />
            ),
          }} />
        ))}
      </Tabs>
    );
  }

  return (
    <NativeTabs
      tintColor={c.greenText}
      iconColor={{ default: c.muted, selected: c.greenText }}
      // Android shows only the chosen tab's name unless it is told to show them all.
      labelVisibilityMode="labeled"
      labelStyle={{ default: { ...tabLabel, color: c.muted }, selected: { ...tabLabel, color: c.ink } }}
      backgroundColor={c.card}
      hidden={typing}
      disableIndicator
      badgeBackgroundColor={c.red}
      badgeTextColor={c.onRed}
      minimizeBehavior={reduceMotion ? 'never' : 'onScrollDown'}>
      {TABS.map(({ name, title, sf, md }) => (
        <NativeTabs.Trigger key={name} name={name}>
          <NativeTabs.Trigger.Icon sf={sf} md={md} />
          <NativeTabs.Trigger.Label>{title}</NativeTabs.Trigger.Label>
          {name === 'mine' && badge ? <NativeTabs.Trigger.Badge>{String(badge)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

const styles = StyleSheet.create({
  item: { minHeight: touch.min, minWidth: touch.min },
});
