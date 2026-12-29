import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TopTitle } from '@/components/nav';
import { byClosed, byExpiry, byOldest, reservationKey } from '@/components/pharmacy/logic';
import { NewReservationRow, openHandover, ReadyRow } from '@/components/pharmacy/rows';
import { medicineTitle, usePharmacyWork } from '@/components/PharmacyActions';
import { ReservationStatusText } from '@/components/status';
import { usePendingKeys } from '@/components/Toast';
import {
  Button, EmptyState, ErrorState, FilterTabs, Footnote, FormIcon, Group, HeaderAction, LoadingRows, OfflineNote, Row, Screen,
} from '@/components/ui';
import { startOfDay, type ReservationDetail } from '@/data/api';
import { dayLabel, hhmm, shortName } from '@/lib/format';
import { useOnline } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

const TABS = ['new', 'ready', 'picked', 'other'] as const;
type Tab = (typeof TABS)[number];

/** Closed reservations add up: this many at a time. */
const PAGE = 30;

export default function PharmacyReservations() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  // The address holds the tab, so a number on "Sot" opens the right list every time.
  const selected = TABS.find((key) => key === tab) ?? 'new';
  const select = (key: Tab) => router.setParams({ tab: key });
  const now = useNow(15_000);
  const online = useOnline();
  const pending = usePendingKeys();
  const { reservations: { data, error, refresh } } = usePharmacyWork();
  const { refreshing, onRefresh } = useRefresh(refresh);

  const rows = data ?? [];
  const lists: Record<Tab, ReservationDetail[]> = {
    new: rows.filter((r) => r.status === 'pending').sort(byOldest),
    ready: rows.filter((r) => r.status === 'confirmed').sort(byExpiry),
    picked: rows.filter((r) => r.status === 'picked').sort(byClosed),
    other: rows.filter((r) => !['pending', 'confirmed', 'picked'].includes(r.status)).sort(byClosed),
  };
  const waiting = (key: 'new' | 'ready') => lists[key].filter((r) => !pending.has(reservationKey(r.id)));
  const counts = data ? { new: waiting('new').length, ready: waiting('ready').length } : { new: undefined, ready: undefined };
  const first = waiting('ready')[0]?.id;

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Rezervimet" right={(
        <HeaderAction icon={{ ios: 'qrcode.viewfinder', md: 'qr_code_scanner' }} label="Skano" accessibilityLabel="Skano QR-në e pacientit"
          onPress={() => openHandover()} />
      )}>
        <FilterTabs accessibilityLabel="Rezervimet" selected={selected} onSelect={select} tabs={[
          { key: 'new', label: 'Të reja', count: counts.new },
          { key: 'ready', label: 'Gati', count: counts.ready },
          { key: 'picked', label: 'Të marra' },
          { key: 'other', label: 'Të tjera' },
        ]} />
      </TopTitle>
      {data && (error || !online) ? <OfflineNote onRetry={onRefresh} /> : null}
      {!data ? (error ? <ErrorState onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="thumb" />) : selected === 'new' ? (
        <>
          <Group>{lists.new.map((r) => <NewReservationRow key={r.id} reservation={r} now={now} />)}</Group>
          {counts.new ? null : (
            <EmptyState title="Asnjë rezervim i ri" text="Rezervimet e reja dalin këtu dhe te Sot."
              actionLabel={counts.ready ? 'Shih ato që janë gati' : undefined} onAction={() => select('ready')} />
          )}
        </>
      ) : selected === 'ready' ? (
        <>
          <Group>{lists.ready.map((r) => <ReadyRow key={r.id} reservation={r} now={now} first={r.id === first} />)}</Group>
          {counts.ready ? <Footnote style={{ marginTop: 6 }}>Ai që skadon i pari është në krye.</Footnote> : (
            <EmptyState title="Asgjë gati për marrje" text="Kur konfirmon një rezervim, kutia mbahet këtu deri dy orë."
              actionLabel={counts.new ? 'Shih rezervimet e reja' : undefined} onAction={() => select('new')} />
          )}
        </>
      ) : (
        <ClosedList key={selected} rows={lists[selected]} picked={selected === 'picked'} now={now} />
      )}
    </Screen>
  );
}

function ClosedList({ rows, picked, now }: { rows: ReservationDetail[]; picked: boolean; now: number }) {
  const [shown, setShown] = useState(PAGE);
  const today = startOfDay(now);
  if (!rows.length) {
    return picked
      ? <EmptyState title="Asnjë bar i marrë ende" text="Rezervimet që dorëzon dalin këtu." />
      : <EmptyState title="Asnjë rezervim tjetër" text="Këtu dalin ato që u refuzuan, u anuluan ose skaduan." />;
  }
  return (
    <>
      <Group>
        {rows.slice(0, shown).map((r) => {
          const at = r.closedAt ?? r.createdAt;
          const when = at >= today ? hhmm(at) : `${dayLabel(at).toLowerCase()}, ${hhmm(at)}`;
          return (
            <Row key={r.id} quiet leading={<FormIcon form={r.medicine.form} />} title={medicineTitle(r.medicine)}
              meta={`${shortName(r.patientName)}, ${when}`} status={picked ? undefined : <ReservationStatusText status={r.status} />} />
          );
        })}
      </Group>
      {rows.length > shown ? <Button label="Shfaq më shumë" variant="tonal" onPress={() => setShown((n) => n + PAGE)} /> : null}
    </>
  );
}
