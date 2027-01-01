// What a pharmacist does, shared by the pharmacy's screens. Three rules:
// - an answer, a confirmation, a handover and a stock change are saved at once; only a refusal waits for "Zhbëj";
// - whatever was not saved comes back to the screen with the reason beside it (`problems`), or as a message on any other screen;
// - nothing is lost when the app is left: what still waits is written then.
import { router, usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { requestKey, reservationKey, stockKey, stockUnsure, together } from '@/components/pharmacy/logic';
import { flushToasts, showToast } from '@/components/Toast';
import { FormIcon, formLabel, Meta } from '@/components/ui';
import { Pressable } from '@/components/ui/press';
import {
  adjustStock, answerRequest, cancelReservation, confirmReservation, findMedicineByBarcode, getReservation,
  getStock, handOverReservation, listPharmacyRequests, listPharmacyReservations, rejectReservation, setStock,
  type Medicine, type PharmacyRequest, type ReservationDetail, type StockLine,
} from '@/data/api';
import { attempt, type Failure } from '@/lib/errors';
import { shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { radius, touch, type, useColors } from '@/theme';

/** A pushed screen or a sheet closes; opened from a link there is nothing under it, so it goes to its tab. */
export function closePharmacyScreen(fallback: '/pharmacy' | '/pharmacy/stock' | '/pharmacy/reservations') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

export const medicineTitle = (m: Medicine) => together(`${m.name} ${m.strength}`.trim());
export const boxes = (n: number) => `${n} kuti`;

type Saved = { ok: true } | { ok: false; message: string; code?: Failure['code'] };
/** Why something was not saved. `gone`: it left the list meanwhile, so nothing on the screen can say it. */
type Refused = { message: string; gone?: boolean };
/** The answer was lost, so the change may be saved. `qty` is what the server has since, missing until it could be read. */
export type StockUnsure = { before?: number; qty?: number };
type StockSaved = { ok: true; qty: number } | { ok: false; message: string; unsure?: StockUnsure };
const isLost = ({ code }: Failure) => code === 'network' || code === 'unknown';
/** Taps on − and + that belong together: one write, one line in the history. */
type StepBurst = { line: StockLine; delta: number; timer: ReturnType<typeof setTimeout> };

/** How long − and + wait for the next tap before the change is written. */
const STEP_MS = 700;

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
  /** What is being written now, by key. */
  const [saving, setSaving] = useState<ReadonlySet<string>>(() => new Set());
  /** What was not saved and why, by key. It stays until the next try. */
  const [problems, setProblems] = useState<Readonly<Record<string, string>>>({});
  /** The quantity shown while − and + are still being written, by medicine. */
  const [drafts, setDrafts] = useState<Readonly<Record<string, number>>>({});
  const jobs = useRef(new Map<string, Promise<unknown>>());
  const bursts = useRef(new Map<string, StepBurst>());
  const shown = useRef(new Map<string, number>());
  /**
   * Medicines whose last change got no answer, and whose quantity could not be read since; the value is the quantity
   * from before. Boxes are added to what the server has, so nothing more is added until it is read.
   */
  const unread = useRef(new Map<string, number | undefined>());
  const learned = useRef(new Map<string, Medicine>());
  const latestStock = useRef(stock.data);
  useEffect(() => { latestStock.current = stock.data; }, [stock.data]);
  const mounted = useRef(true);
  const path = usePathname();
  const at = useRef(path);
  useEffect(() => { at.current = path; }, [path]);

  function setProblem(key: string, message?: string) {
    setProblems(({ [key]: _old, ...rest }) => (message ? { ...rest, [key]: message } : rest));
  }

  /** Writes to the same thing go one after the other, everything else side by side. */
  function track<T>(key: string, write: () => Promise<T>): Promise<T> {
    const job = (jobs.current.get(key) ?? Promise.resolve()).then(write);
    const settled = job.then(() => undefined, () => undefined);
    jobs.current.set(key, settled);
    setSaving(new Set(jobs.current.keys()));
    void settled.then(() => {
      if (jobs.current.get(key) !== settled) return;
      jobs.current.delete(key);
      setSaving(new Set(jobs.current.keys()));
    });
    return job;
  }

  /** The list is read again before the item is let go, so it never flashes back in its old state. */
  async function reread(refresh: () => Promise<void>) {
    if (mounted.current) await refresh();
  }

  function fail(key: string, message: string): { ok: false; message: string } {
    haptic.error();
    setProblem(key, message);
    return { ok: false, message };
  }

  /** The reason stands beside what was not saved. A message is only for a person who has left that screen meanwhile. */
  const seenIn = (...paths: string[]) => paths.includes(at.current);

  // ---------- questions and reservations ----------

  /** `write` says what went wrong, or nothing. The answer is the sentence that still has to be shown as a message. */
  function decide(key: string, name: string, write: () => Promise<Refused | undefined>, refresh: () => Promise<void>): Promise<{ ok: true } | { ok: false; tell?: string }> {
    setProblem(key);
    return track(key, async () => {
      const refused = await write();
      await reread(refresh);
      if (!refused) return { ok: true };
      fail(key, refused.message);
      const beside = !refused.gone && seenIn('/pharmacy', ...(refresh === reservations.refresh ? ['/pharmacy/reservations'] : []));
      return { ok: false, tell: beside ? undefined : `${name}: ${refused.gone ? '' : 'nuk u ruajt. '}${refused.message}` };
    });
  }

  async function now(key: string, name: string, done: string, write: () => Promise<Refused | undefined>, refresh: () => Promise<void>) {
    if (jobs.current.has(key)) return;
    const result = await decide(key, name, write, refresh);
    if (result.ok) {
      haptic.success();
      showToast({ message: done });
    } else if (result.tell) showToast({ message: result.tell, duration: 8000 });
  }

  /** A refusal can be taken back for five seconds: a box is easily refused by mistake, and the patient is told at once. */
  function later(key: string, name: string, message: string, write: () => Promise<Refused | undefined>, refresh: () => Promise<void>) {
    haptic.warning();
    setProblem(key);
    showToast({
      message,
      pendingKeys: [key],
      commit: async () => {
        const result = await decide(key, name, write, refresh);
        return result.ok ? undefined : result.tell;
      },
    });
  }

  const why = (failure: Failure, gone: string): Refused => (failure.code === 'not-allowed' ? { message: gone, gone: true } : { message: failure.message });

  function answer(request: PharmacyRequest, reply: 'has' | 'no') {
    const key = requestKey(request.id);
    const name = medicineTitle(request.medicine);
    // "E kemi" put a box in stock that somebody else may have reserved. Without it their reservation is refused too.
    const waiting = reply === 'no' && request.myAnswer === 'has'
      ? (reservations.data ?? []).filter((r) => r.medId === request.medicine.id && r.status === 'pending') : [];
    const names = (list: ReservationDetail[]) => list.map((r) => shortName(r.patientName)).join(', ');
    const write = async () => {
      const result = await attempt(() => answerRequest(request.id, phId, reply));
      if (!result.ok) return why(result, 'Kjo pyetje është mbyllur ndërkohë.');
      if (!waiting.length) return;
      const latest = await attempt(() => listPharmacyReservations(phId));
      const refused = latest.ok ? waiting.filter(({ id }) => latest.value.some((r) => r.id === id && r.status === 'rejected')) : [];
      if (refused.length) showToast({ message: `${names(refused)} u njoftua që nuk e keni ${name}. Rezervimi u refuzua.`, duration: 8000 });
    };
    if (reply === 'has') void now(key, name, `${shortName(request.patientName)} u njoftua që e keni ${name}`, write, requests.refresh);
    else later(key, name, `Nuk e kemi ${name}${waiting.length ? `. Mund të refuzohet edhe rezervimi që pret: ${names(waiting)}` : ''}`, write, requests.refresh);
  }

  function confirm(r: ReservationDetail) {
    void now(reservationKey(r.id), medicineTitle(r.medicine), `${medicineTitle(r.medicine)} po mbahet për ${shortName(r.patientName)}`, async () => {
      const result = await attempt(() => confirmReservation(r.id));
      if (!result.ok) return why(result, 'Ky rezervim nuk mund të konfirmohet.');
      if (result.value === 'no-stock') return { message: 'Asnjë kuti e lirë në sistem. Shiko raftin dhe ndrysho stokun.' };
      if (result.value === 'not-pending') return { message: 'Ky rezervim nuk pret më: u anulua ose i kaloi koha.', gone: true };
    }, reservations.refresh);
  }

  /** Refuses a new reservation, or cancels one that is already held. */
  function refuse(r: ReservationDetail) {
    const held = r.status === 'confirmed';
    later(reservationKey(r.id), medicineTitle(r.medicine), `${medicineTitle(r.medicine)}: rezervimi u ${held ? 'anulua' : 'refuzua'}`, async () => {
      const result = await attempt(() => (held ? cancelReservation(r.id, 'pharmacy') : rejectReservation(r.id)));
      return result.ok ? undefined : why(result, 'Ky rezervim është mbyllur ndërkohë.');
    }, reservations.refresh);
  }

  /** `code` is the four digits from the patient, or the token from the QR. */
  function handOver(r: ReservationDetail, code: string): Promise<Saved> {
    return track(reservationKey(r.id), async () => {
      const result = await attempt(() => handOverReservation(r.id, code));
      let message = result.ok ? undefined : result.message;
      if (!result.ok && isLost(result)) {
        // The answer was lost, not always the handover: never let the same box be given twice.
        const latest = await getReservation(r.id).catch(() => null);
        if (latest?.status === 'picked') message = undefined;
      } else if (!result.ok && result.code === 'not-allowed') {
        message = 'Kodi nuk përputhet. Kërkoja pacientit përsëri.';
      }
      if (message) {
        haptic.error();
        return { ok: false, message, code: result.ok ? undefined : result.code };
      }
      setProblem(reservationKey(r.id));
      haptic.success();
      await Promise.all([reread(reservations.refresh), reread(stock.refresh)]);
      return { ok: true };
    });
  }

  // ---------- stock ----------

  /** Keeps `drafts` in step with `shown`, which the next tap reads even before the screen is drawn again. */
  function show(medId: string, qty?: number) {
    if (qty === undefined) shown.current.delete(medId);
    else shown.current.set(medId, qty);
    setDrafts(Object.fromEntries(shown.current));
  }

  /** What the server has now, or undefined when it can't be asked. */
  async function readQty(medId: string): Promise<number | undefined> {
    try {
      return (await getStock(phId)).find((line) => line.medicine.id === medId)?.qty ?? 0;
    } catch {
      return undefined;
    }
  }

  /** After a lost answer: reads the quantity, so that the person sees it before trying again. */
  async function afterLost(medId: string, before: number | undefined) {
    const qty = await readQty(medId);
    if (qty === undefined) unread.current.set(medId, before);
    else unread.current.delete(medId);
    return { ok: false as const, message: stockUnsure(before, qty), unsure: { before, qty } };
  }

  /** Asks again for the quantity that could not be read after a lost answer. */
  function checkStock(medicine: Medicine): Promise<StockSaved> {
    return track(stockKey(medicine.id), async () => {
      const result = await afterLost(medicine.id, unread.current.get(medicine.id));
      await reread(stock.refresh);
      return result;
    });
  }

  /** − or +. It is shown at once and added to what the server has, so two people never overwrite each other. */
  function stepStock(line: StockLine, delta: number) {
    const { id } = line.medicine;
    const before = shown.current.get(id) ?? line.qty;
    if (before + delta < line.held) return;
    if (unread.current.has(id)) {
      void checkStock(line.medicine).then((result) => { if (!result.ok) fail(stockKey(id), result.message); });
      return;
    }
    const burst = bursts.current.get(id);
    if (burst) clearTimeout(burst.timer);
    setProblem(stockKey(id));
    show(id, before + delta);
    bursts.current.set(id, { line, delta: (burst?.delta ?? 0) + delta, timer: setTimeout(() => void writeSteps(id), STEP_MS) });
  }

  async function writeSteps(id: string) {
    const burst = bursts.current.get(id);
    if (!burst) return;
    clearTimeout(burst.timer);
    bursts.current.delete(id);
    const { delta, line: { medicine } } = burst;
    if (!delta) {
      show(id);
      return;
    }
    const expected = shown.current.get(id);
    const key = stockKey(id);
    await track(key, async () => {
      // The change before this one got no answer, and the quantity is still not known.
      const blocked = unread.current.has(id);
      const result = blocked ? undefined : await attempt(() => adjustStock(phId, id, delta, user.name));
      const lost = !result ? await afterLost(id, unread.current.get(id))
        : !result.ok && isLost(result) ? await afterLost(id, expected === undefined ? undefined : expected - delta) : undefined;
      await reread(stock.refresh);
      // More taps came meanwhile: their number stays on the screen until they are written too.
      if (!bursts.current.has(id)) show(id);
      // The quantity the person asked for is there: only the answer was lost.
      if (lost && !blocked && lost.unsure.qty === expected) return;
      if (lost || !result?.ok) {
        const message = lost?.message
          ?? `${delta > 0 ? 'Shtimi' : 'Ulja'} prej ${boxes(Math.abs(delta))} nuk u ruajt. ${result?.ok === false ? result.message : ''}`;
        fail(key, message);
        if (!seenIn('/pharmacy/stock')) showToast({ message: `${medicineTitle(medicine)}: ${message}`, duration: 8000 });
      } else if (typeof result.value === 'number' && !bursts.current.has(id) && result.value !== expected) {
        showToast({ message: `${medicineTitle(medicine)}: stoku ndryshoi ndërkohë, tani ${boxes(result.value)}` });
      }
    });
  }

  /** `expected` is the quantity to end with. Without it boxes are added, so a lost answer is never simply tried again. */
  function writeStock(medicine: Medicine, write: () => Promise<number>, expected?: number): Promise<StockSaved> {
    const key = stockKey(medicine.id);
    setProblem(key);
    // Taps that still wait belong to the quantity from before.
    void writeSteps(medicine.id);
    return track(key, async () => {
      const before = latestStock.current && (latestStock.current.find((line) => line.medicine.id === medicine.id)?.qty ?? 0);
      const blocked = expected === undefined && unread.current.has(medicine.id);
      const result = blocked ? undefined : await attempt(write);
      if (!result || (!result.ok && isLost(result))) {
        const lost = await afterLost(medicine.id, blocked ? unread.current.get(medicine.id) : before);
        await reread(stock.refresh);
        // A counted quantity that is there now was saved: only the answer was lost.
        if (expected !== undefined && lost.unsure.qty === expected) {
          haptic.success();
          return { ok: true, qty: expected };
        }
        haptic.error();
        return lost;
      }
      if (result.ok) unread.current.delete(medicine.id);
      await reread(stock.refresh);
      if (!result.ok) {
        haptic.error();
        return { ok: false, message: `Nuk u ruajt. ${result.message}` };
      }
      const qty = Number(result.value);
      if (expected !== undefined && qty !== expected) {
        haptic.error();
        return { ok: false, message: `Rezervimet mbajnë ${boxes(qty)}, prandaj stoku mbeti ${qty}.` };
      }
      haptic.success();
      return { ok: true, qty };
    });
  }

  /** The number counted on the shelf. */
  const countStock = (medicine: Medicine, qty: number) => writeStock(medicine, () => setStock(phId, medicine.id, qty, user.name), qty);
  /** Boxes that arrived, on top of what is there by now. A negative number takes a wrong one back. */
  const receiveStock = (medicine: Medicine, amount: number) =>
    writeStock(medicine, () => adjustStock(phId, medicine.id, amount, user.name));

  /** Throws when the server can't be asked. */
  async function findBarcode(barcode: string): Promise<Medicine | null> {
    return learned.current.get(barcode) ?? findMedicineByBarcode(barcode);
  }

  /** Only on this phone and until the app is closed: the catalogue is shared, so there only the admin adds a barcode. */
  function learnBarcode(medicine: Medicine, barcode: string) {
    learned.current.set(barcode, medicine);
  }

  // ---------- leaving ----------

  function writeAllSteps() {
    for (const id of [...bursts.current.keys()]) void writeSteps(id);
  }

  /** Before signing out: everything that waits is written while the person is still signed in. */
  async function finishWork() {
    flushToasts();
    writeAllSteps();
    while (jobs.current.size) await Promise.all(jobs.current.values());
  }

  const leave = useRef(writeAllSteps);
  useEffect(() => { leave.current = writeAllSteps; });
  useEffect(() => {
    mounted.current = true;
    const state = AppState.addEventListener('change', (next) => { if (next !== 'active') leave.current(); });
    return () => {
      state.remove();
      leave.current();
      mounted.current = false;
    };
  }, []);

  return {
    phId, requests, reservations, stock, saving, problems, drafts, answer, confirm, refuse, handOver, stepStock, countStock,
    receiveStock, checkStock, findBarcode, learnBarcode, finishWork,
  };
}

/** The pharmacy's own line for a medicine, or an empty one when it is not in its list yet. */
export function useStockLine(medicine: Medicine | undefined): StockLine | undefined {
  const { stock, drafts } = usePharmacyWork();
  return useMemo(() => {
    if (!medicine) return undefined;
    const line = stock.data?.find((own) => own.medicine.id === medicine.id) ?? { medicine, qty: 0, held: 0, demand: 0 };
    return { ...line, qty: drafts[medicine.id] ?? line.qty };
  }, [drafts, medicine, stock.data]);
}

/** The medicine at the top of a sheet or a step: the drawing of its form, the name, and the form in words. */
export function PharmacyMedicine({ medicine, note }: { medicine: Medicine; note?: string }) {
  const c = useColors();
  return (
    <View style={styles.medicine}>
      <FormIcon form={medicine.form} size={56} />
      <View style={styles.words}>
        <Text accessibilityRole="header" style={[type.section, { color: c.ink }]}>{medicineTitle(medicine)}</Text>
        <Meta>{formLabel(medicine.form)}</Meta>
        {note ? <Meta>{note}</Meta> : null}
      </View>
    </View>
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
        haptic.tick();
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
      style={({ pressed }) => [styles.key, { backgroundColor: pressed ? c.hairline : c.raised }]}>
      <Text maxFontSizeMultiplier={1.3} style={[label === 'Fshij' ? type.buttonSmall : styles.digit, { color: c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** The one keypad of the pharmacy area (stock amounts and the pickup code): "Fshij" is always bottom-right, like a phone dialer. */
export function PharmacyKeypad({ onDigit, onDelete, disabled }: {
  onDigit: (digit: string) => void; onDelete: () => void; disabled?: boolean;
}) {
  const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'Fshij']];
  return (
    <View style={styles.keypad}>
      {rows.map((row) => (
        <View key={row.join()} style={styles.keyRow}>
          {row.map((key) => key ? (
            <KeypadKey key={key} label={key} disabled={disabled}
              onActivate={() => (key === 'Fshij' ? onDelete() : onDigit(key))} />
          ) : <View key="space" style={styles.keySpace} aria-hidden />)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  medicine: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 1 },
  keypad: { gap: 8 },
  keyRow: { flexDirection: 'row', gap: 8 },
  keySpace: { flex: 1, minHeight: touch.button },
  key: { flex: 1, minHeight: touch.button, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  digit: { ...type.number, fontSize: 24, lineHeight: 30 },
});
