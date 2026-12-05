import { NativeTabs } from 'expo-router/native-tabs';

import { useUser } from '@/auth/AuthContext';
import { useDemo } from '@/data/demo';
import { useColors } from '@/theme';

export default function PharmacyTabs() {
  const c = useColors();
  const user = useUser();
  const s = useDemo();
  const phId = user.linkedId ?? 'ph1';

  const fresh = s.requests.filter((r) => r.status === 'open' && !r.answers[phId]).length;
  const pending = s.reservations.filter((r) => r.pharmacyId === phId && r.status === 'pending').length;

  return (
    <NativeTabs tintColor={c.green}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Icon sf="megaphone.fill" md="campaign" />
        <NativeTabs.Trigger.Label>Kërkesat</NativeTabs.Trigger.Label>
        {fresh ? <NativeTabs.Trigger.Badge>{String(fresh)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="reservations">
        <NativeTabs.Trigger.Icon sf="qrcode" md="qr_code_2" />
        <NativeTabs.Trigger.Label>Rezervimet</NativeTabs.Trigger.Label>
        {pending ? <NativeTabs.Trigger.Badge>{String(pending)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="stock">
        <NativeTabs.Trigger.Icon sf="shippingbox.fill" md="inventory_2" />
        <NativeTabs.Trigger.Label>Stoku</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="person" />
        <NativeTabs.Trigger.Label>Profili</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
