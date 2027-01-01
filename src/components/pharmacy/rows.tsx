// One row per thing a pharmacist answers, the same on "Sot" and on "Rezervimet". The usual action is on the row itself;
// a tap on the row opens the rest under it, where the thumb already is.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';

import { Collapse } from '@/components/motion';
import { answerBy, answerSoon, EXPIRES_SOON_MS, requestKey, reservationKey, together } from '@/components/pharmacy/logic';
import { medicineTitle, usePharmacyWork } from '@/components/PharmacyActions';
import { SwipeRow } from '@/components/SwipeRow';
import { usePendingKeys } from '@/components/Toast';
import { Button, ButtonPair, FormIcon, Notice, Row, StatusText } from '@/components/ui';
import { rxStatus, type Medicine, type PharmacyRequest, type ReservationDetail } from '@/data/api';
import { hhmm, shortName, timeLeft } from '@/lib/format';

/** "35 min", "1 orë e 5 min": how long somebody has waited, never broken over two lines. */
export const waited = (since: number, now: number) => timeLeft(Math.max(60_000, now - since)).replace(/ /g, '\u00a0');

/** Only what changes something at the counter: nothing is said about a medicine without a prescription. */
export const rxNote = (m: Medicine) => ({ yes: 'me recetë', unknown: 'recetë: kontrolloje', no: undefined })[rxStatus(m)];

const facts = (...parts: (string | undefined)[]) => together(parts.filter(Boolean).join(', '));

export const openHandover = (id?: string) => router.push({ pathname: '/pharmacy/handover', params: id ? { id } : { scan: '1' } });
export const openStockOf = (medId: string) => router.push({ pathname: '/pharmacy/stock-keypad', params: { medId } });

/** The row, what opens under it, and why the last try was not saved. A refused row closes and comes back with "Zhbëj". */
function TaskRow({ id, medicine, meta, status, action, more, swipe }: {
  id: string;
  medicine: Medicine;
  meta: string[];
  status?: ReactNode;
  action: { label: string; onPress: () => void; filled?: boolean };
  more?: ReactNode;
  /** The red action behind the row. */
  swipe?: { label: string; onPress: () => void };
}) {
  const { saving, problems } = usePharmacyWork();
  const hidden = usePendingKeys().has(id);
  const [open, setOpen] = useState(false);
  const busy = saving.has(id);
  const name = medicineTitle(medicine);
  const problem = problems[id];
  const row = (
    <Row leading={<FormIcon form={medicine.form} />} title={name} meta={meta} status={status}
      expanded={more ? open : undefined} onPress={more ? () => setOpen((was) => !was) : undefined} accessibilityHint={more ? (open ? 'Mbyll zgjedhjet' : 'Hap zgjedhjet e tjera') : undefined}
      action={(
        <Button label={action.label} accessibilityLabel={`${action.label} ${name}`} variant={action.filled ? 'green' : 'soft'} size="small"
          busy={busy && !hidden} onPress={action.onPress} />
      )}
      footer={problem || (open && more) ? (
        <>
          {problem ? <Notice tone="error" text={problem} /> : null}
          {open ? more : null}
        </>
      ) : undefined} />
  );
  return (
    <Collapse collapsed={hidden}>
      {swipe ? (
        <SwipeRow label={swipe.label} accessibilityLabel={`${swipe.label} ${name}`} disabled={busy || hidden} onAction={swipe.onPress}>{row}</SwipeRow>
      ) : row}
    </Collapse>
  );
}

/** "A e keni?": it needs a yes or a no, so its button opens the two answers. */
export function QuestionRow({ request: r, now }: { request: PharmacyRequest; now: number }) {
  const { answer, saving, problems } = usePharmacyWork();
  const id = requestKey(r.id);
  const name = medicineTitle(r.medicine);
  const [open, setOpen] = useState(false);
  const hidden = usePendingKeys().has(id);
  const busy = saving.has(id);
  return (
    <Collapse collapsed={hidden}>
      <Row leading={<FormIcon form={r.medicine.form} />} title={name}
        meta={facts('Pyetje', shortName(r.patientName), waited(r.createdAt, now))}
        onPress={() => setOpen((was) => !was)} accessibilityHint={open ? 'Mbyll përgjigjet' : 'Hap përgjigjet'}
        action={open ? undefined : (
          <Button label="Përgjigju" accessibilityLabel={`Përgjigju për ${name}`} variant="soft" size="small" busy={busy && !hidden}
            onPress={() => setOpen(true)} />
        )}
        footer={open || problems[id] ? (
          <>
            {problems[id] ? <Notice tone="error" text={problems[id]} /> : null}
            {open ? (
              <ButtonPair>
                <Button label="E kemi" accessibilityLabel={`E kemi ${name}`} variant="soft" size="small" busy={busy && !hidden}
                  onPress={() => answer(r, 'has')} />
                <Button label="Nuk e kemi" accessibilityLabel={`Nuk e kemi ${name}`} variant="tonal" size="small" disabled={busy}
                  onPress={() => answer(r, 'no')} />
              </ButtonPair>
            ) : null}
          </>
        ) : undefined} />
    </Collapse>
  );
}

/** A new reservation. `named`: on "Sot" it stands among questions, so it says what it is. */
export function NewReservationRow({ reservation: r, now, named }: { reservation: ReservationDetail; now: number; named?: boolean }) {
  const { confirm, refuse } = usePharmacyWork();
  const empty = r.freeUnits < 1;
  const who = shortName(r.patientName);
  return (
    <TaskRow id={reservationKey(r.id)} medicine={r.medicine}
      meta={named ? [facts('Rezervim', who, waited(r.createdAt, now))] : [facts(who, rxNote(r.medicine)), `Pret prej ${waited(r.createdAt, now)}`]}
      status={empty ? <StatusText tone="low" label="Në sistem 0, shiko raftin" icon={null} />
        : answerSoon(r, now) ? <StatusText tone="low" label={`Përgjigju deri në ${hhmm(answerBy(r))}`} icon={null} /> : undefined}
      action={empty ? { label: 'Stoku', onPress: () => openStockOf(r.medId) } : { label: 'Konfirmo', onPress: () => confirm(r) }}
      more={<Button label="Refuzo rezervimin" variant="tonal" size="small" onPress={() => refuse(r)} />}
      swipe={{ label: 'Refuzo', onPress: () => refuse(r) }} />
  );
}

/** A box that is held. `first`: the one that expires first has the filled button. */
export function ReadyRow({ reservation: r, now, first }: { reservation: ReservationDetail; now: number; first?: boolean }) {
  const { refuse } = usePharmacyWork();
  const until = r.expiresAt;
  const left = until === undefined ? Infinity : until - now;
  return (
    <TaskRow id={reservationKey(r.id)} medicine={r.medicine}
      meta={[facts(shortName(r.patientName), rxNote(r.medicine)), ...(until !== undefined && left > EXPIRES_SOON_MS ? [`Deri në ${hhmm(until)}`] : [])]}
      status={until === undefined || left > EXPIRES_SOON_MS ? undefined
        : <StatusText tone="low" icon={null} label={left > 0 ? `Edhe ${timeLeft(left)}, deri në ${hhmm(until)}` : `Skadoi në ${hhmm(until)}`} />}
      action={{ label: 'Dorëzo', onPress: () => openHandover(r.id), filled: first }}
      more={<Button label="Anulo rezervimin" variant="tonal" size="small" onPress={() => refuse(r)} />}
      swipe={{ label: 'Anulo', onPress: () => refuse(r) }} />
  );
}
