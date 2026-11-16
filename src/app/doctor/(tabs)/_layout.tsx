import { NativeTabs } from 'expo-router/native-tabs';

import { useUser } from '@/auth/AuthContext';
import { listDoctorAppointments, startOfDay } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useColors } from '@/theme';

const DAY = 86_400_000;

export default function DoctorTabs() {
  const c = useColors();
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const today = startOfDay();
  const { data: todays = [] } = useQuery(() => listDoctorAppointments(docId, today, today + DAY), [docId, today]);

  // Badge on "Sot": patients still to see today.
  const left = todays.filter((a) => a.status === 'booked' || a.status === 'arrived').length;

  return (
    <NativeTabs tintColor={c.blue}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Icon sf="clock.fill" md="schedule" />
        <NativeTabs.Trigger.Label>Sot</NativeTabs.Trigger.Label>
        {left ? <NativeTabs.Trigger.Badge>{String(left)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="week">
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
        <NativeTabs.Trigger.Label>Terminet</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="hours">
        <NativeTabs.Trigger.Icon sf="clock.badge.checkmark.fill" md="edit_calendar" />
        <NativeTabs.Trigger.Label>Orari</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="person" />
        <NativeTabs.Trigger.Label>Profili</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
