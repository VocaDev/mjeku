import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, StyleSheet } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { usePendingKeys } from '@/components/Toast';
import { Icon } from '@/components/ui';
import { listDoctorAppointments, startOfDay } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useKeyboardShown } from '@/lib/useKeyboardShown';
import { useTabLabel } from '@/lib/useTabLabel';
import { touch, type, useColors } from '@/theme';

const TABS = [
  { name: '(home)', title: 'Dita', sf: 'calendar.badge.clock', md: 'event' },
  { name: 'week', title: 'Java', sf: 'calendar', md: 'calendar_month' },
  { name: 'hours', title: 'Orari', sf: 'clock', md: 'schedule' },
  { name: 'profile', title: 'Profili', sf: 'person.crop.circle', md: 'person' },
] as const;
const NAMES = TABS.map((tab) => tab.title);

export default function DoctorTabs() {
  const c = useColors();
  const tabLabel = useTabLabel(NAMES);
  const typing = useKeyboardShown();
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const now = useNow();
  const today = startOfDay(now);
  const pending = usePendingKeys();
  const { data } = useQuery(async () => {
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return { today, docId, list: await listDoctorAppointments(docId, today, tomorrow.getTime()) };
  }, [docId, today]);

  const left = data?.today === today && data.docId === docId
    ? data.list.filter((a) => (a.status === 'booked' || a.status === 'arrived') &&
        !pending.has('doctor:done:' + a.id) && !pending.has('doctor:noshow:' + a.id)).length
    : 0;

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
        tabBarBadgeStyle: { backgroundColor: c.blue, color: c.onBlue, fontSize: type.pill.fontSize },
      }}>
        {TABS.map(({ name, title, sf, md }) => (
          <Tabs.Screen key={name} name={name} options={{
            title,
            tabBarBadge: name === '(home)' && left ? left : undefined,
            tabBarAccessibilityLabel: name === '(home)' && left
              ? 'Dita, ' + left + (left === 1 ? ' pacient në pritje' : ' pacientë në pritje') : title,
            tabBarIcon: ({ focused }) => <Icon ios={sf} md={md} color={focused ? c.blueText : c.muted} />,
          }} />
        ))}
      </Tabs>
    );
  }

  return (
    <NativeTabs
      tintColor={c.blueText}
      iconColor={{ default: c.muted, selected: c.blueText }}
      // Android shows only the chosen tab's name unless it is told to show them all.
      labelVisibilityMode="labeled"
      labelStyle={{ default: { ...tabLabel, color: c.muted }, selected: { ...tabLabel, color: c.ink } }}
      backgroundColor={c.card}
      badgeBackgroundColor={c.blue}
      badgeTextColor={c.onBlue}
      minimizeBehavior="never"
      hidden={typing}
      disableIndicator
      disableTransparentOnScrollEdge>
      {TABS.map(({ name, title, sf, md }) => (
        <NativeTabs.Trigger key={name} name={name}>
          <NativeTabs.Trigger.Icon sf={sf} md={md} />
          <NativeTabs.Trigger.Label>{title}</NativeTabs.Trigger.Label>
          {name === '(home)' && left ? <NativeTabs.Trigger.Badge>{String(left)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

const styles = StyleSheet.create({
  item: { minHeight: touch.min, minWidth: touch.min },
});
