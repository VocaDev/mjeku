import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin, openRegister } from '@/auth/gate';
import { openStatus } from '@/components/hours';
import { GateCard } from '@/components/LoginRequired';
import { EmptyState, ErrorState, LoadingRows, TicketFrame, TicketScreen, ticketState, type Offer } from '@/components/ui';
import {
  cancelReservation, DataError, getReservation, pharmaciesWithMedicine, pickupQrPayload, reserve,
  type PharmacyAvailability, type ReservationDetail, type User,
} from '@/data/api';
import { hhmm, shortName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm, sortByDistance, type Coords } from '@/lib/location';
import { call, directions, share } from '@/lib/native';
import { toggleSaved, useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';

/** How long the pharmacy has to answer. The backend closes the reservation after it (status `unanswered`). */
const ANSWER_MS = 60 * 60_000;
/** Streets are longer than the straight line, and a person walks about 80 m a minute. */
const WALK_MINUTES_PER_KM = 1.3 * 1000 / 80;

const home = () => router.replace('/patient');
const close = () => (router.canGoBack() ? router.back() : home());

export default function ReservationScreen() {
  const patient = usePatient();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Rezervimi' }} />
      {patient ? <ReservationTicket key={`${patient.id}:${id}`} id={id} patient={patient} /> : (
        <TicketFrame onClose={close}>
          <GateCard reason="reservation" onEmail={() => openLogin('reservation')} onRegister={openRegister} onDismiss={close} />
        </TicketFrame>
      )}
    </>
  );
}

/**
 * The text of the QR, or null when there is nothing to scan yet. It holds the long `pickupToken`, never the 4-digit code.
 * Reservations from before that token existed have none, and show only the code.
 */
function qrOf(reservation: ReservationDetail): string | null {
  return (reservation as { pickupToken?: string }).pickupToken ? pickupQrPayload(reservation) : null;
}

/** Pharmacies that have the medicine and are open now, nearest first. */
function openOffers(found: PharmacyAvailability[], coords: Coords, now: number): Offer[] {
  return sortByDistance(found, coords, (line) => line.pharmacy).flatMap(({ pharmacy, qty, updatedAt }) => {
    const { open, known, label } = openStatus(pharmacy.hours, new Date(now));
    if (qty <= 0 || (known && !open)) return [];
    return [{ pharmacyId: pharmacy.id, name: pharmacy.name, km: distanceKm(coords, pharmacy), hours: label, qty, seenAt: updatedAt }];
  });
}

function ReservationTicket({ id, patient }: { id: string; patient: User }) {
  const now = useNow(15_000);
  const { coords, source } = useLocation();
  const saved = useSavedMedicines();
  const query = useQuery(() => getReservation(id), [id]);
  const r = query.data?.patientId === patient.id ? query.data : null;
  const state = r ? ticketState(r, now) : undefined;
  // The other pharmacies matter only once this one can't give it.
  const lost = state === 'refused' || state === 'unanswered' || state === 'expired';
  const medId = r?.medId;
  const others = useQuery(async () => (lost && medId ? pharmaciesWithMedicine(medId) : undefined), [lost, medId]);

  const running = useRef(false);
  const [busy, setBusy] = useState<string>();
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string }>();
  const [refreshing, setRefreshing] = useState(false);

  const ready = state === 'ready' || state === 'last';
  const celebrated = useRef(false);
  useEffect(() => {
    if (!ready || celebrated.current) return;
    celebrated.current = true;
    haptic.success();
  }, [ready]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([query.refresh(), others.refresh()]);
    } finally {
      setRefreshing(false);
    }
  };

  /** One tap at a time. `work` returns the sentence to show when it did not go through. */
  const run = async (key: string, failed: string, work: () => Promise<string | void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(key);
    setMessage(undefined);
    try {
      const problem = await work();
      if (problem) setMessage({ tone: 'error', text: problem });
    } catch (error) {
      haptic.error();
      // Limits and closed pharmacies come with their own sentence from the data layer.
      const known = error instanceof DataError && error.code !== 'unknown';
      setMessage({ tone: 'error', text: known ? error.message : failed });
    } finally {
      running.current = false;
      setBusy(undefined);
    }
  };

  if (!r || !state) {
    return (
      <TicketFrame onClose={close} refreshing={refreshing} onRefresh={refresh}>
        {query.data !== undefined ? (
          <EmptyState title="Rezervimi nuk u gjet" text="Mund të kërkosh një bar dhe të bësh një rezervim të ri." actionLabel="Kërko një bar" onAction={home} />
        ) : query.error ? <ErrorState onRetry={refresh} busy={refreshing} /> : <LoadingRows leading="thumb" />}
      </TicketFrame>
    );
  }

  const { medicine, pharmacy } = r;
  const km = distanceKm(coords, pharmacy);
  const offers = others.data ? openOffers(others.data, coords, now) : others.error ? [] : undefined;
  const here = offers?.find((offer) => offer.pharmacyId === pharmacy.id);

  const reserveAt = (pharmacyId: string) => run(pharmacyId, 'Rezervimi nuk u dërgua. Provo përsëri.', async () => {
    const next = await reserve({ medId: r.medId, pharmacyId, patientId: patient.id, patientName: shortName(patient.name), forWhom: r.forWhom });
    haptic.success();
    router.replace({ pathname: '/patient/reservation/[id]', params: { id: next.id } });
  });

  const cancel = () => run('cancel', 'Rezervimi nuk u anulua. Provo përsëri.', async () => {
    haptic.warning();
    if (await cancelReservation(r.id) !== 'ok') return 'Rezervimi nuk u anulua. Provo përsëri.';
    await query.refresh();
  });

  const save = () => run('save', 'Bari nuk u ruajt. Provo përsëri.', async () => {
    await toggleSaved(true, r.medId, false);
    haptic.success();
  });

  const shareCode = async () => {
    const until = r.expiresAt == null ? '' : `, deri në ${hhmm(r.expiresAt)}`;
    const text = `Kodi i marrjes për ${medicine.name}: ${r.code} (${pharmacy.name}, ${pharmacy.address})${until}`;
    if (Platform.OS !== 'web') {
      share(text);
      return;
    }
    setMessage(undefined);
    try {
      if (navigator.share && navigator.canShare?.({ text })) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setMessage({ tone: 'info', text: 'Kodi u kopjua. Mund ta ngjitësh në një mesazh.' });
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setMessage({ tone: 'error', text: 'Kodi nuk u nda. Provo përsëri.' });
    }
  };

  return (
    <TicketScreen
      state={state}
      now={now}
      medicine={medicine}
      pharmacy={{
        name: pharmacy.name,
        km,
        // Measured from the city centre it would be a guess, and beyond 3 km nobody walks.
        walkMinutes: source === 'device' && km < 3 ? Math.max(1, Math.round(km * WALK_MINUTES_PER_KM)) : undefined,
      }}
      code={r.code}
      qr={qrOf(r)}
      createdAt={r.createdAt}
      answerBy={r.createdAt + ANSWER_MS}
      confirmedAt={r.confirmedAt}
      expiresAt={r.expiresAt}
      closedAt={r.closedAt}
      offers={offers?.filter((offer) => offer !== here)}
      again={state === 'expired' ? here : undefined}
      saved={saved.ids.has(r.medId) || !saved.loaded}
      busy={busy}
      message={message}
      onClose={close}
      onShare={() => void shareCode()}
      onDirections={() => directions(pharmacy.name, pharmacy.address)}
      onCall={() => call(pharmacy.phone)}
      onCancel={() => void cancel()}
      onReserve={(pharmacyId) => void reserveAt(pharmacyId)}
      onSeeAll={() => router.replace({ pathname: '/patient/medicine/[id]', params: { id: r.medId } })}
      onSave={() => void save()}
      refreshing={refreshing}
      onRefresh={() => void refresh()}
    />
  );
}
