import { NativeTabs } from 'expo-router/native-tabs';

import { useUser } from '@/auth/AuthContext';
import { useDemo } from '@/data/demo';
import { useColors } from '@/theme';

// System tab bar: Liquid Glass on iOS 26, Material bottom navigation on Android.
export default function PatientTabs() {
  const c = useColors();
  const user = useUser();
  const s = useDemo();

  // Badge on "Të miat": pharmacies that answered "E kemi" + reservations ready to pick up.
  const replies = s.requests
    .filter((r) => r.patientId === user.id && r.status === 'open')
    .reduce((n, r) => n + Object.values(r.answers).filter((a) => a === 'has').length, 0);
  const ready = s.reservations.filter((r) => r.patientId === user.id && r.status === 'confirmed').length;
  const badge = replies + ready;

  return (
    <NativeTabs tintColor={c.ink} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Icon sf="pills.fill" md="medication" />
        <NativeTabs.Trigger.Label>Barnat</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="news">
        <NativeTabs.Trigger.Icon sf="newspaper.fill" md="newspaper" />
        <NativeTabs.Trigger.Label>Lajme</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="doctors">
        <NativeTabs.Trigger.Icon sf="stethoscope" md="stethoscope" />
        <NativeTabs.Trigger.Label>Mjekët</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mine">
        <NativeTabs.Trigger.Icon sf="tray.full.fill" md="inventory_2" />
        <NativeTabs.Trigger.Label>Të miat</NativeTabs.Trigger.Label>
        {badge ? <NativeTabs.Trigger.Badge>{String(badge)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="person" />
        <NativeTabs.Trigger.Label>Profili</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
