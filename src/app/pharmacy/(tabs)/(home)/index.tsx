import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { openStatus } from '@/components/hours';
import { NotificationsButton } from '@/components/NotificationsButton';
import { answerBy, byOldest, pharmacyQueue, requestKey, type Task } from '@/components/pharmacy/logic';
import { NewReservationRow, openHandover, openStockOf, QuestionRow, rxNote, waited } from '@/components/pharmacy/rows';
import { boxes, medicineTitle, usePharmacyWork } from '@/components/PharmacyActions';
import { usePendingKeys } from '@/components/Toast';
import {
  Body, Button, CountRow, ErrorState, FormIcon, formLabel, Group, HeaderAction, LoadingRows, Meta, Notice, NowBlock, OfflineNote,
  Row, Screen, Section, StatusText, Title, TopBar,
} from '@/components/ui';
import { VerificationBanner } from '@/components/VerificationBanner';
import { getPharmacy, getPharmacySummary, type PharmacyRequest } from '@/data/api';
import { hhmm, shortName } from '@/lib/format';
import { useOnline, useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

const scanIcon = { ios: 'qrcode.viewfinder', md: 'qr_code_scanner' } as const;

export default function PharmacyToday() {
  const { phId, requests, reservations } = usePharmacyWork();
  const pharmacy = useQuery(() => getPharmacy(phId), [phId]);
  const summary = useQuery(() => getPharmacySummary(phId), [phId]);
  const online = useOnline();
  const now = useNow(15_000);
  const pending = usePendingKeys();
  const all = [pharmacy, summary, requests, reservations];
  const { refreshing, onRefresh } = useRefresh(() => Promise.all(all.map((query) => query.refresh())));

  const ph = pharmacy.data;
  const loaded = requests.data && reservations.data ? { requests: requests.data, reservations: reservations.data } : undefined;
  const failed = !loaded && (requests.error || reservations.error);
  const stale = !online || all.some((query) => query.error && query.data !== undefined);
  // What was just refused leaves the queue at once and comes back with "Zhbëj".
  const queue = loaded ? pharmacyQueue(loaded.requests, loaded.reservations, now).filter((task) => !pending.has(task.key)) : [];
  const [first, ...next] = queue;
  // The task the screen opened with. Any other one has slid into its place.
  const [opening, setOpening] = useState<string>();
  if (first && !opening) setOpening(first.key);
  const answered = loaded?.requests.filter((r) => r.myAnswer).sort(byOldest) ?? [];
  const ready = loaded?.reservations.filter((r) => r.status === 'confirmed' && (r.expiresAt ?? Infinity) > now).length ?? 0;
  const hours = ph?.hours ? openStatus(ph.hours, new Date(now), ph.onDuty) : undefined;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}
      bar={(
        <TopBar title={ph?.name ?? 'Barnatorja'} right={(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: -12 }}>
            <HeaderAction icon={scanIcon} label="Skano" accessibilityLabel="Skano QR-në e pacientit" onPress={() => openHandover()} />
            <NotificationsButton />
          </View>
        )} />
      )}
      block={first ? <TaskBlock key={first.key} task={first} now={now} replaced={!!opening && first.key !== opening} /> : null}>
      <VerificationBanner status={ph?.verification} license={ph?.license} refresh={pharmacy.refresh} who="pharmacy" />
      {stale && loaded ? <OfflineNote onRetry={onRefresh} /> : null}
      {!loaded ? (failed ? <ErrorState onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="thumb" />) : (
        <>
          {first ? null : (
            <View style={{ gap: 12 }}>
              <Title>Askush nuk pret përgjigje</Title>
              <Body>Pyetjet dhe rezervimet e reja dalin këtu.</Body>
              <Button label="Dorëzo një rezervim" variant="green" icon={scanIcon} onPress={() => openHandover()} />
            </View>
          )}
          {next.length ? (
            <Section title="Pas kësaj" right={<Meta>{next.length === 1 ? '1 pret' : `${next.length} presin`}</Meta>}>
              <Group>
                {next.map((task) => task.kind === 'question'
                  ? <QuestionRow key={task.key} request={task.request} now={now} />
                  : <NewReservationRow key={task.key} reservation={task.reservation} now={now} named />)}
              </Group>
            </Section>
          ) : null}
          <Section title="Sot" right={hours ? <Meta>{hours.label}</Meta> : undefined}>
            <Group>
              <CountRow label="Gati për marrje" count={ready}
                onPress={() => router.navigate({ pathname: '/pharmacy/reservations', params: { tab: 'ready' } })} />
              {summary.data ? (
                <>
                  <CountRow label="Rezervime të reja" count={summary.data.toConfirm}
                    onPress={() => router.navigate({ pathname: '/pharmacy/reservations', params: { tab: 'new' } })} />
                  <CountRow label="Pa stok" count={summary.data.outOfStock} tone="low"
                    onPress={() => router.navigate({ pathname: '/pharmacy/stock', params: { filter: 'out' } })} />
                </>
              ) : summary.error ? <Notice tone="error" text="Numrat e stokut nuk u ngarkuan." actionLabel="Provo përsëri" onAction={() => void summary.retry()} /> : null}
            </Group>
          </Section>
          {answered.length ? (
            <Section title="U përgjigjët">
              <Group>{answered.map((r) => <AnsweredRow key={r.id} request={r} />)}</Group>
            </Section>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/** A tap meant for the task before it must not answer this one, which has just taken its place under the finger. */
const SETTLE_MS = 450;

function TaskBlock({ task, now, replaced }: { task: Task; now: number; replaced: boolean }) {
  const { answer, confirm, refuse, saving, problems } = usePharmacyWork();
  const [since] = useState(() => Date.now());
  const guard = (act: () => void) => () => { if (!replaced || Date.now() - since > SETTLE_MS) act(); };
  const busy = saving.has(task.key);
  const problem = problems[task.key];
  const notice = problem ? <Notice tone="error" text={problem} /> : null;

  if (task.kind === 'question') {
    const { request: r } = task;
    const name = medicineTitle(r.medicine);
    return (
      <NowBlock title={`A e keni ${r.medicine.name}?`} form={r.medicine.form}
        lines={[
          `${r.medicine.strength}, ${formLabel(r.medicine.form).toLowerCase()}`,
          `${shortName(r.patientName)} pret prej ${waited(r.createdAt, now)}`,
          r.inStock ? `Në sistem ${boxes(r.inStock)}` : 'Në sistem 0, shiko raftin',
        ]}
        action={{ label: 'E kemi', accessibilityLabel: `E kemi ${name}`, busy, onPress: guard(() => answer(r, 'has')) }}
        secondary={{ label: 'Nuk e kemi', accessibilityLabel: `Nuk e kemi ${name}`, disabled: busy, onPress: guard(() => answer(r, 'no')) }}>
        {notice}
      </NowBlock>
    );
  }
  const { reservation: r } = task;
  const name = medicineTitle(r.medicine);
  const empty = r.freeUnits < 1;
  return (
    <NowBlock kicker={`Rezervim, përgjigju deri në ${hhmm(answerBy(r))}`} title={name} form={r.medicine.form}
      lines={[
        [formLabel(r.medicine.form), rxNote(r.medicine)].filter(Boolean).join(', '),
        `${shortName(r.patientName)} pret prej ${waited(r.createdAt, now)}`,
        empty ? 'Asnjë kuti e lirë në sistem, shiko raftin' : `Në sistem ${boxes(r.freeUnits)} ${r.freeUnits === 1 ? 'e lirë' : 'të lira'}`,
      ]}
      action={empty ? { label: 'Ndrysho stokun', busy, onPress: guard(() => openStockOf(r.medId)) }
        : { label: 'Konfirmo', accessibilityLabel: `Konfirmo ${name}`, busy, onPress: guard(() => confirm(r)) }}
      secondary={{ label: 'Refuzo', accessibilityLabel: `Refuzo ${name}`, disabled: busy, onPress: guard(() => refuse(r)) }}>
      {notice}
    </NowBlock>
  );
}

/** An answer is sent at once, so a wrong one is corrected here while the question is open. */
function AnsweredRow({ request: r }: { request: PharmacyRequest }) {
  const { answer, saving, problems } = usePharmacyWork();
  const [open, setOpen] = useState(false);
  const key = requestKey(r.id);
  const other = r.myAnswer === 'has' ? 'no' : 'has';
  const label = { has: 'E kemi', no: 'Nuk e kemi' };
  const hidden = usePendingKeys().has(key);
  return (
    <Row quiet leading={<FormIcon form={r.medicine.form} />} title={medicineTitle(r.medicine)} meta={shortName(r.patientName)}
      trailing={r.myAnswer && !hidden ? <StatusText tone={r.myAnswer === 'has' ? 'ok' : 'neutral'} label={label[r.myAnswer]} icon={null} /> : undefined}
      expanded={open} onPress={() => setOpen((was) => !was)} accessibilityHint={open ? 'Mbyll' : 'Ndrysho përgjigjen'}
      footer={open || problems[key] ? (
        <>
          {problems[key] ? <Notice tone="error" text={problems[key]} /> : null}
          {open ? <Button label={`Ndrysho në "${label[other]}"`} variant="tonal" size="small" busy={saving.has(key)}
            onPress={() => { setOpen(false); answer(r, other); }} /> : null}
        </>
      ) : undefined} />
  );
}
