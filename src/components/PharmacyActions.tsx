import { router } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Collapse } from '@/components/motion';
import { SwipeRow } from '@/components/SwipeRow';
import { flushToasts, showToast, usePendingKeys } from '@/components/Toast';
import { Button, Card, FormIcon, formLabel, Icon, Muted, Pill } from '@/components/ui';
import {
  answerRequest, cancelReservation, confirmReservation, getStock, handOverReservation,
  listPharmacyRequests, listPharmacyReservations, rejectReservation, setStock,
  type Medicine, type Pharmacy, type PharmacyRequest, type ReservationDetail, type StockLine,
} from '@/data/api';
import { hhmm, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { call, directions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { radius, sys, touch, type, useColors } from '@/theme';

export function PharmacyActions({ pharmacy }: { pharmacy: Pharmacy }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 }}>
      <Button label="Telefono" small variant="ghost" style={{ flexGrow: 1 }}
        onPress={() => call(pharmacy.phone)}
        icon={<Icon ios="phone.fill" md="call" size={18} color={c.ink} />} />
      <Button label="Udhëzime" small variant="ghost" style={{ flexGrow: 1 }}
        onPress={() => directions(pharmacy.name, pharmacy.address)}
        icon={<Icon ios="map.fill" md="map" size={18} color={c.ink} />} />
    </View>
  );
}

type Receipt = { id: number; name: string; added: number; total: number };
type StockChange = { mode: 'step' | 'set' | 'add'; amount: number };
type StockResult = { announce?: () => void } | { error: string };
type StockBurst = { medId: string; before?: number; after?: number; revision: number; undone: boolean };
const stockError = "Sasia s'u ruajt. Kontrollo stokun dhe provo përsëri.";

export const requestKey = (id: string) => 'pharmacy-request:' + id;
export const reservationKey = (id: string) => 'pharmacy-reservation:' + id;
export const byOldest = (a: { createdAt: number }, b: { createdAt: number }) => a.createdAt - b.createdAt;
export const byExpiry = (a: ReservationDetail, b: ReservationDetail) =>
  (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) || byOldest(a, b);

export function closePharmacyScreen(fallback: '/pharmacy' | '/pharmacy/stock' | '/pharmacy/reservations') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

const PharmacyContext = createContext<ReturnType<typeof usePharmacyState> | null>(null);

export function PharmacyProvider({ children }: { children: ReactNode }) {
  const state = usePharmacyState();
  return <PharmacyContext.Provider value={state}>{children}</PharmacyContext.Provider>;
}

export function usePharmacyWork() {
  const context = useContext(PharmacyContext);
  if (!context) throw new Error('Missing PharmacyProvider');
  return context;
}

function usePharmacyState() {
  const user = useUser();
  const phId = user.linkedId ?? 'ph1';
  const requests = useQuery(() => listPharmacyRequests(phId), [phId]);
  const reservations = useQuery(() => listPharmacyReservations(phId), [phId]);
  const stock = useQuery(() => getStock(phId), [phId]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const nextReceipt = useRef(0);
  const work = useRef<Promise<unknown>>(Promise.resolve());
  const stockBurst = useRef<StockBurst | null>(null);
  const lifecycle = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    return () => controller.abort();
  }, []);

  // Serialize writes so quick deltas, undo, and reservations changing held stock see the previous result.
  function enqueue<T>(action: () => Promise<T>) {
    const job = work.current.then(action);
    work.current = job.catch(() => {});
    return job;
  }

  async function finishWork() {
    flushToasts();
    await work.current;
    flushToasts();
  }

  async function refreshWhileMounted(refresh: () => Promise<void>) {
    const signal = lifecycle.current?.signal;
    if (!signal || signal.aborted) return;
    await new Promise<void>((resolve, reject) => {
      const done = () => {
        signal.removeEventListener('abort', done);
        resolve();
      };
      signal.addEventListener('abort', done, { once: true });
      void refresh().then(done, (error: unknown) => {
        signal.removeEventListener('abort', done);
        reject(error);
      });
    });
  }

  function defer(key: string, message: string, write: () => Promise<string>, refresh: () => Promise<void>, retry: string) {
    showToast({
      message,
      pendingKeys: [key],
      commit: () => {
        return enqueue(async () => {
          try {
            const result = await write();
            if (result === 'ok') {
              await refreshWhileMounted(refresh);
              return;
            }
            haptic.error();
            if (result === 'no-stock') {
              return "Konfirmimi dështoi. Kontrollo raftin dhe ndrysho stokun.";
            }
            if (result === 'too-many-attempts') return 'Nuk u dorëzua: shumë prova të gabuara. Provo pas 15 minutash.';
            if (result === 'code-blocked') {
              return 'Nuk u dorëzua: kodi u bllokua pas 5 provave të gabuara. Pacienti mund ta anulojë dhe ta rezervojë përsëri.';
            }
            return retry;
          } catch {
            haptic.error();
            return retry;
          }
        });
      },
    });
    stockBurst.current = null;
  }

  function answer(request: PharmacyRequest, answer: 'has' | 'no') {
    if (answer === 'has') haptic.success();
    else haptic.tick();
    defer(requestKey(request.id), request.medicine.name + ': ' + (answer === 'has' ? 'E kemi' : 'Nuk e kemi'),
      () => answerRequest(request.id, phId, answer), requests.refresh,
      "Përgjigjja s'u dërgua. Rifresko kërkesat dhe provo përsëri.");
  }

  /** `code` is the pickup code the pharmacist typed: a handover needs it, the other changes don't. */
  function changeReservation(r: ReservationDetail, action: 'confirm' | 'reject' | 'cancel' | 'handover', code?: string) {
    if (action === 'handover' && !code) {
      showToast({ message: 'Shkruaj kodin e pacientit që ta dorëzosh.' });
      return;
    }
    const [write, result, retry] = ({
      confirm: [() => confirmReservation(r.id), 'u konfirmua', "Rezervimi s'u konfirmua. Rifresko listën dhe provo përsëri."],
      reject: [() => rejectReservation(r.id), 'u refuzua', "Rezervimi s'u refuzua. Rifresko listën dhe provo përsëri."],
      cancel: [() => cancelReservation(r.id, 'pharmacy'), 'u anulua', "Rezervimi s'u anulua. Rifresko listën dhe provo përsëri."],
      handover: [
        () => handOverReservation(r.id, code ?? ''),
        'u dorëzua',
        "Nuk u dorëzua: kodi nuk përputhet ose rezervimi nuk është më i vlefshëm. Kontrollo kodin dhe provo sërish.",
      ],
    } as const)[action];
    if (action === 'reject' || action === 'cancel') haptic.warning();
    else haptic.success();
    defer(reservationKey(r.id), r.medicine.name + ' ' + result, write, reservations.refresh, retry);
  }

  function changeStock(line: StockLine, { mode, amount }: StockChange): Promise<StockResult> {
    const { id, name } = line.medicine;
    const previous = stockBurst.current;
    const batch = mode === 'step' && previous?.medId === id && !previous.undone
      ? previous : { medId: id, revision: 0, undone: false };
    stockBurst.current = batch;

    return enqueue(async () => {
      try {
        const current = (await getStock(phId, name)).find(({ medicine }) => medicine.id === id);
        if (!current) return { error: stockError };
        const before = current.qty;
        const next = mode === 'set' ? amount : before + amount;
        if (next < current.held) return { error: current.held ? heldMinimum(current.held) : 'Ky bar është pa stok.' };
        if (next === before) return {};
        const after = await setStock(phId, id, next, user.name);
        await refreshWhileMounted(stock.refresh);
        if (after !== next) return { error: "Sasia e mbajtur ndryshoi. Kontrollo stokun dhe provo përsëri." };
        haptic.light();
        // A write outside this batch breaks the link to the original quantity.
        if (batch.before === undefined || batch.after !== before) batch.before = before;
        batch.after = after;

        const announce = () => {
          if (batch.undone || lifecycle.current?.signal.aborted) return;
          const revision = ++batch.revision;
          if (!stockBurst.current) stockBurst.current = batch;
          const receiptId = ++nextReceipt.current;
          if (mode === 'add') {
            setReceipts((rows) => [...rows, { id: receiptId, name, added: after - before, total: after }]);
          }
          showToast({
            message: name + ': ' + batch.before + ' → ' + after,
            commit: () => {
              if (stockBurst.current === batch && batch.revision === revision) stockBurst.current = null;
            },
            undo: () => {
              batch.undone = true;
              if (stockBurst.current === batch) stockBurst.current = null;
              return enqueue(async () => {
                try {
                  const { before, after } = batch;
                  if (before === undefined || after === undefined) return;
                  const latest = (await getStock(phId, name)).find(({ medicine }) => medicine.id === id);
                  if (!latest || latest.qty !== after || latest.held > before) {
                    return "Stoku ndryshoi ndërkohë. Kontrollo sasinë te Stoku.";
                  }
                  const restored = await setStock(phId, id, before, user.name);
                  await refreshWhileMounted(stock.refresh);
                  if (restored !== before) return "Sasia s'u rikthye. Kontrollo kutitë e mbajtura te Stoku.";
                  if (mode === 'add') setReceipts((rows) => rows.filter((row) => row.id !== receiptId));
                  haptic.light();
                } catch {
                  return "Sasia s'u rikthye. Kontrollo stokun dhe provo përsëri.";
                }
              });
            },
          });
        };
        if (mode !== 'step') return { announce };
        announce();
        return {};
      } catch {
        return { error: stockError };
      }
    });
  }

  return { phId, requests, reservations, stock, answer, changeReservation, changeStock, finishWork, receipts, setReceipts };
}

export const heldMinimum = (n: number) =>
  "S'mund të jetë nën " + n + ': ' + (n === 1 ? 'është mbajtur për rezervim.' : 'janë të mbajtura për rezervime.');

export function PharmacyLabel({ children, stripe }: { children: ReactNode; stripe: string }) {
  return (
    <Card style={{ padding: 0, gap: 0, borderRadius: radius.label, borderCurve: 'continuous', flexDirection: 'row' }}>
      <View aria-hidden style={{ width: 8, backgroundColor: stripe, borderTopLeftRadius: radius.label - 1, borderBottomLeftRadius: radius.label - 1 }} />
      <View style={{ flex: 1, minWidth: 0, padding: 14, gap: 4 }}>{children}</View>
    </Card>
  );
}

/** The medicine of a card: the drawing of its form, the name, and the form in words. */
export function PharmacyMedicine({ medicine }: { medicine: Medicine }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 }}>
      <FormIcon form={medicine.form} />
      <View style={{ flexShrink: 1 }}>
        <Text maxFontSizeMultiplier={1.4} style={[type.medName, { color: c.ink }]}>{medicine.name} {medicine.strength}</Text>
        <Muted>{formLabel(medicine.form)}</Muted>
      </View>
    </View>
  );
}

export function PharmacyReservationCard({ reservation: r, now, manage = false }: {
  reservation: ReservationDetail; now: number; manage?: boolean;
}) {
  const c = useColors();
  const { changeReservation } = usePharmacyWork();
  const pendingKeys = usePendingKeys();
  const awaiting = r.status === 'pending';
  const missingStock = awaiting && r.freeUnits === 0;
  const expiry = r.expiresAt;
  const expiring = expiry !== undefined && expiry - now < 15 * 60_000;
  const primary = awaiting ? (missingStock ? 'Ndrysho stokun' : 'Konfirmo dhe mbaje') : 'Dorëzo';
  const run = () => {
    if (pendingKeys.has(reservationKey(r.id))) return;
    if (!awaiting) router.push({ pathname: '/pharmacy/handover', params: { id: r.id } });
    else if (missingStock) router.push({ pathname: '/pharmacy/stock-keypad', params: { medId: r.medId } });
    else changeReservation(r, 'confirm');
  };

  const label = (
    <PharmacyLabel stripe={c.green}>
      <PharmacyMedicine medicine={r.medicine} />
      <Muted>{r.patientName}{awaiting ? ' · ' + timeAgo(r.createdAt) + ' · ' + (r.forWhom === 'self' ? 'për vete' : 'për dikë tjetër') : ''}</Muted>
      {expiry !== undefined && <Muted style={expiring ? { color: c.red } : undefined}>Mbahet deri {hhmm(expiry)}{expiring ? ' · Skadon së shpejti' : ''}</Muted>}
      {missingStock && <Muted style={{ color: c.red }}>Asnjë kuti e lirë në sistem. Shiko raftin dhe ndrysho stokun.</Muted>}
      <Button label={primary} onPress={run} variant={missingStock ? 'ghost' : 'green'} style={{ marginTop: 8 }} />
      {manage && (
        <Pressable accessibilityRole="button" onPress={() => changeReservation(r, awaiting ? 'reject' : 'cancel')}
          style={styles.destructive}>
          <Text maxFontSizeMultiplier={1.4} style={[type.body, { color: c.red, ...sys.bold, textAlign: 'center' }]}>
            {awaiting ? 'Refuzo' : 'Anulo rezervimin'}
          </Text>
        </Pressable>
      )}
    </PharmacyLabel>
  );

  return (
    <Collapse collapsed={pendingKeys.has(reservationKey(r.id))}>
      {manage && !missingStock
        ? <SwipeRow label={awaiting ? 'Konfirmo' : 'Dorëzo'} color={c.green} onAction={run}>{label}</SwipeRow>
        : label}
    </Collapse>
  );
}

/**
 * One key. It registers on touch-down, so a quick tap is never lost when a finger slides a little (a pressed-and-moved
 * `onPress` is cancelled). A screen reader's "activate" arrives as `onPress` without a touch-down: that one counts too,
 * and a normal tap is not counted twice.
 */
function KeypadKey({ label, onActivate, disabled }: { label: string; onActivate: () => void; disabled?: boolean }) {
  const c = useColors();
  const touched = useRef(false);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={() => {
        touched.current = true;
        onActivate();
      }}
      onPress={() => {
        if (touched.current) touched.current = false;
        else onActivate();
      }}
      onPressOut={() => {
        // Released outside the key: the next press starts clean.
        setTimeout(() => { touched.current = false; }, 0);
      }}
      style={({ pressed }) => [styles.key, { backgroundColor: pressed ? c.line : c.card2, borderColor: c.line }]}>
      <Text maxFontSizeMultiplier={1.4} style={[label === 'Fshij' ? type.body : type.bigNumber, { color: c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** The one keypad of the pharmacy area (stock amounts and the pickup code): "Fshij" is always bottom-right, like a phone dialer. */
export function PharmacyKeypad({ onDigit, onDelete, disabled }: {
  onDigit: (digit: string) => void; onDelete: () => void; disabled?: boolean;
}) {
  const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'Fshij']];
  return (
    <View style={{ gap: 8 }}>
      {rows.map((row) => (
        <View key={row.join()} style={{ flexDirection: 'row', gap: 8 }}>
          {row.map((key) => key ? (
            <KeypadKey key={key} label={key} disabled={disabled}
              onActivate={() => (key === 'Fshij' ? onDelete() : onDigit(key))} />
          ) : <View key="space" style={styles.keySpace} aria-hidden />)}
        </View>
      ))}
    </View>
  );
}

export function ChangePill({ change }: { change: number }) {
  const c = useColors();
  return <Pill label={change < 0 ? '−' + Math.abs(change) : '+' + change}
    color={change < 0 ? c.red : c.greenText} bg={change < 0 ? c.redSoft : c.greenSoft} />;
}

const styles = StyleSheet.create({
  destructive: { minHeight: touch.min, minWidth: touch.min, justifyContent: 'center', marginTop: 4 },
  keySpace: { flex: 1, minWidth: touch.min, minHeight: touch.primary },
  key: { flex: 1, minWidth: touch.min, minHeight: touch.primary, borderWidth: 1, borderRadius: radius.button, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', paddingVertical: 3 },
});
