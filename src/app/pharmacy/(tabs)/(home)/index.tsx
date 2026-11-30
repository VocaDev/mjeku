import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { openStatus } from '@/components/hours';
import { Collapse } from '@/components/motion';
import { NotificationsButton } from '@/components/NotificationsButton';
import { byExpiry, byOldest, PharmacyLabel, PharmacyMedicine, PharmacyReservationCard, requestKey, reservationKey, usePharmacyWork } from '@/components/PharmacyActions';
import { usePendingKeys } from '@/components/Toast';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Body, Button, Empty, ErrorState, Icon, Muted, Pill, Screen, SectionTitle, Skeleton, Title } from '@/components/ui';
import { getPharmacy } from '@/data/api';
import { km, timeAgo } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, touch, useColors } from '@/theme';

export default function PharmacyDashboard() {
  const c = useColors();
  const { phId, requests, reservations, stock, answer } = usePharmacyWork();
  const pharmacy = useQuery(() => getPharmacy(phId), [phId]);
  const pending = usePendingKeys();
  const now = useNow(30_000);
  const refresh = () => Promise.all([pharmacy.refresh(), requests.refresh(), reservations.refresh(), stock.refresh()]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const ph = pharmacy.data;
  const fresh = (requests.data ?? []).filter((r) => !r.myAnswer).sort(byOldest);
  const answered = requests.data?.filter((r) => r.myAnswer) ?? [];
  const toConfirm = (reservations.data ?? []).filter((r) => r.status === 'pending').sort(byOldest);
  const ready = (reservations.data ?? []).filter((r) => r.status === 'confirmed').sort(byExpiry);
  const freshCount = fresh.filter((r) => !pending.has(requestKey(r.id))).length;
  const confirmCount = toConfirm.filter((r) => !pending.has(reservationKey(r.id))).length;
  const readyCount = ready.filter((r) => !pending.has(reservationKey(r.id))).length;
  const outOfStock = stock.data?.filter((line) => line.qty === 0).length;
  const hours = ph?.hours ? openStatus(ph.hours, new Date(now)) : undefined;
  const hoursLabel = hours?.known ? hours.label.charAt(0).toUpperCase() + hours.label.slice(1) : hours?.label;
  const missing = [pharmacy, requests, reservations, stock].filter((query) => query.data === undefined);
  const failed = missing.some((query) => query.error) || ph === null;
  const openStock = () => router.navigate('/pharmacy/stock');
  const hasQueue = freshCount + confirmCount + readyCount + answered.length > 0;

  return (
    <Screen header={false} refreshing={refreshing} onRefresh={onRefresh}>
      <VerificationBanner status={ph?.verification} note={ph?.license?.note} who="pharmacy" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Title>{ph?.name ?? 'Barnatorja'}</Title>
        <View style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ transform: [{ scale: 1.5 }] }}><NotificationsButton /></View>
        </View>
      </View>
      {ph && (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          {ph.onDuty && <Pill label="Kujdestare sot" color={c.greenText} bg={c.greenSoft} icon={{ ios: 'moon.fill', md: 'dark_mode' }} />}
          {hoursLabel ? <Muted>{hoursLabel}</Muted> : null}
        </View>
      )}
      {failed ? <ErrorState onRetry={onRefresh} /> : missing.length ? <><Skeleton /><Skeleton /></> : (
        <Body>
          <Text style={{ fontFamily: f.bodyBold }}>{freshCount}</Text>{freshCount === 1 ? ' kërkesë e re' : ' kërkesa të reja'}
          {' · '}<Text style={{ fontFamily: f.bodyBold }}>{confirmCount}</Text> për ta konfirmuar
          {' · '}<Text style={{ fontFamily: f.bodyBold }}>{outOfStock}</Text> pa stok
        </Body>
      )}

      {freshCount > 0 && <SectionTitle>Kërkesa të reja</SectionTitle>}
      {fresh.map((r) => (
        <Collapse key={r.id} collapsed={pending.has(requestKey(r.id))}>
          <PharmacyLabel stripe={c.amber}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <PharmacyMedicine>{r.medicine.name}</PharmacyMedicine>
              {r.medicine.rx && <Pill label="Recetë" color={c.amberText} bg={c.amberSoft} />}
            </View>
            <Muted>{[r.medicine.strength, r.medicine.form, timeAgo(r.createdAt), km(r.km)].filter(Boolean).join(' · ')}</Muted>
            <Muted style={r.inStock === 0 ? { color: c.amberText } : undefined}>
              {r.inStock === 0 ? 'Sipas stokut: 0. Shiko raftin.' : 'Sipas stokut: ' + r.inStock + ' kuti.'}
            </Muted>
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
              <Button label="E kemi" variant="green" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => answer(r, 'has')} />
              <Button label="Nuk e kemi" variant="ghost" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => answer(r, 'no')} />
            </View>
          </PharmacyLabel>
        </Collapse>
      ))}

      {confirmCount > 0 && <SectionTitle>Për ta konfirmuar</SectionTitle>}
      {toConfirm.map((r) => <PharmacyReservationCard key={r.id} reservation={r} now={now} />)}

      {readyCount > 0 && <SectionTitle>Gati për marrje</SectionTitle>}
      {ready.map((r) => <PharmacyReservationCard key={r.id} reservation={r} now={now} />)}

      {answered.length > 0 && <SectionTitle>U përgjigjët</SectionTitle>}
      {answered.map((r) => (
        <PharmacyLabel key={r.id} stripe={r.myAnswer === 'has' ? c.green : c.field}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <PharmacyMedicine>{r.medicine.name}</PharmacyMedicine>
            <Pill label={r.myAnswer === 'has' ? 'E kemi' : 'Nuk e kemi'}
              color={r.myAnswer === 'has' ? c.greenText : c.muted} bg={r.myAnswer === 'has' ? c.greenSoft : c.card2} />
          </View>
        </PharmacyLabel>
      ))}
      {!missing.length && !failed && !hasQueue && (
        <Empty title="Asgjë për momentin" text="Mbaje stokun të saktë që pacientët t'ju gjejnë."
          actionLabel="Hap stokun" onAction={openStock} />
      )}
      <Button label="Dorëzo me kod" variant={hasQueue ? 'ghost' : 'ink'} onPress={() => router.push('/pharmacy/handover')}
        icon={<Icon ios="number" md="pin" size={20} color={hasQueue ? c.ink : c.paper} />} />
    </Screen>
  );
}
