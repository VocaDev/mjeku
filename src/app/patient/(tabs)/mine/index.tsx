// "Të miat": what needs doing first, then what waits, then what is kept: medicines, reminders, pharmacies. The past is a
// screen of its own.
import { router } from 'expo-router';
import { View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { cancelledText, isAhead, visitorLine } from '@/components/doctors/day';
import { NotificationsButton } from '@/components/NotificationsButton';
import { TopTitle } from '@/components/nav';
import { findFocus, FocusBlock, openMedicinePage, openReservations, openTicket } from '@/components/patient/focus';
import { Offline } from '@/components/patient/parts';
import { pharmacyLine } from '@/components/patient/words';
import { SavedMedicinesSection } from '@/components/SavedMedicines';
import { AppointmentStatusText, ReservationStatusText } from '@/components/status';
import {
  Button, CountRow, EmptyState, ErrorState, FormIcon, Group, LoadingRows, Notice, Row, Screen, Section, StatusText,
} from '@/components/ui';
import {
  isOpenReservation, listPatientAppointments, listPatientRequests, listPatientReservations,
  type AppointmentDetail, type PatientRequest, type Pharmacy, type ReservationDetail,
} from '@/data/api';
import { useFavoritePharmacies } from '@/lib/favorites';
import { dayLabel, hhmm, timeAgo } from '@/lib/format';
import { sortByDistance } from '@/lib/location';
import { call } from '@/lib/native';
import { reminderLabel, SILENT, type Reminder } from '@/lib/reminders';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { putRemindersOnPhone, useReminders, useSilentReason } from '@/lib/useReminders';
import { space } from '@/theme';

export default function Mine() {
  const patient = usePatient();
  return patient ? <MineList key={patient.id} patientId={patient.id} /> : <LoginRequired reason="mine" />;
}

function MineList({ patientId }: { patientId: string }) {
  const now = useNow(15_000);
  const { coords } = useLocation();
  const saved = useSavedMedicines();
  const reminders = useReminders();
  const favorites = useFavoritePharmacies();
  const { data, failure, refresh } = useQuery(async () => {
    const [reservations, requests, visits] = await Promise.all([
      listPatientReservations(patientId), listPatientRequests(patientId), listPatientAppointments(patientId),
    ]);
    return { reservations, requests, visits };
  }, [patientId]);
  const { refreshing, onRefresh } = useRefresh(() => Promise.all([refresh(), saved.refresh()]));

  const title = <TopTitle title="Të miat" right={<NotificationsButton />} />;
  if (!data) {
    return (
      <Screen large refreshing={refreshing} onRefresh={onRefresh}>
        {title}
        {failure ? <ErrorState text={failure.message} onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="thumb" />}
      </Screen>
    );
  }

  const open = openReservations(data.reservations, now);
  const focus = findFocus(open, data.requests, data.visits, now);
  const visits = data.visits.filter((visit) => isAhead(visit, now));
  const past = data.reservations.filter((r) => !isOpenReservation(r)).length
    + data.visits.filter((visit) => !visits.includes(visit) && !(focus?.kind === 'visit' && focus.visit.id === visit.id)).length;
  // The block already shows it.
  const reservations = open.filter((r) => focus?.kind !== 'ready' || r.id !== focus.reservation.id);
  const requests = data.requests.filter((r) => focus?.kind !== 'reply' || r.id !== focus.request.id);
  const nothing = saved.loaded && (favorites.loaded || !!favorites.failure) && !focus && !open.length && !requests.length && !visits.length
    && !saved.items.length && !reminders.length && !favorites.pharmacies.length;

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      {title}
      <Offline failed={!!failure || !!saved.failure} onRetry={onRefresh} />
      {focus ? <FocusBlock focus={focus} coords={coords} now={now} /> : null}
      {nothing ? (
        <EmptyState title={past ? 'Asgjë për momentin' : "Ende s'ke asgjë këtu"} text="Kur rezervon një bar, cakton një termin ose ruan një bar, e gjen këtu."
          actionLabel="Kërko një bar" onAction={() => router.navigate('/patient')} secondaryLabel="Gjej mjek" onSecondary={() => router.navigate('/patient/doctors')} />
      ) : null}
      <Reservations items={reservations} />
      <Questions items={requests} />
      <Visits items={visits} />
      <SavedMedicinesSection items={saved.items} />
      <Reminders patientId={patientId} items={reminders} canAdd={saved.items.length > 0} />
      <Pharmacies items={favorites.pharmacies} now={now} />
      {past ? (
        <Section title="Më herët">
          <Group><CountRow label="Të kaluarat" count={past} onPress={() => router.push('/patient/history')} /></Group>
        </Section>
      ) : null}
    </Screen>
  );
}

function Reservations({ items }: { items: ReservationDetail[] }) {
  if (!items.length) return null;
  return (
    <Section title="Rezervimet">
      <Group>
        {items.map((r) => (
          <Row key={r.id} leading={<FormIcon form={r.medicine.form} />} title={`${r.medicine.name} ${r.medicine.strength}`}
            meta={r.expiresAt ? `${r.pharmacy.name}, deri në ${hhmm(r.expiresAt)}` : r.pharmacy.name}
            status={<ReservationStatusText status={r.status} />} chevron onPress={() => openTicket(r.id)} />
        ))}
      </Group>
    </Section>
  );
}

function Questions({ items }: { items: PatientRequest[] }) {
  if (!items.length) return null;
  return (
    <Section title="Pyetjet te barnatoret">
      <Group>
        {items.map(({ id, medicine, haveIt, answers, createdAt }) => (
          <Row key={id} leading={<FormIcon form={medicine.form} />} title={`${medicine.name} ${medicine.strength}`} meta={`Pyetur ${timeAgo(createdAt)}`}
            status={haveIt.length ? <StatusText tone="ok" label={haveIt.length === 1 ? `${haveIt[0].name} e ka` : `${haveIt.length} barnatore e kanë`} />
              : <StatusText tone="low" icon={{ ios: 'clock.fill', md: 'schedule' }} label={Object.keys(answers).length ? "Deri tani askush s'e ka" : 'Pret përgjigje'} />}
            chevron onPress={() => openMedicinePage(medicine.id)} />
        ))}
      </Group>
    </Section>
  );
}

function Visits({ items }: { items: AppointmentDetail[] }) {
  if (!items.length) return null;
  return (
    <Section title="Terminet">
      <Group>
        {items.map(({ id, start, doctor, status, ...visit }) => (
          <Row key={id} quiet={status === 'cancelled'} title={`${dayLabel(start)}, ${hhmm(start)}`}
            meta={[visitorLine(visit), `${doctor.name}, ${doctor.specialty.toLowerCase()}`, status === 'cancelled' ? cancelledText(visit) : doctor.clinic]}
            status={<AppointmentStatusText status={status} cancelledBy={visit.cancelledBy} />}
            chevron onPress={() => router.push({ pathname: '/patient/visit/[id]', params: { id } })} />
        ))}
      </Group>
    </Section>
  );
}

function Reminders({ patientId, items, canAdd }: { patientId: string; items: Reminder[]; canAdd: boolean }) {
  const silentReason = useSilentReason();
  if (!items.length && !canAdd) return null;
  return (
    <Section title="Kujtesat">
      <Group>
        {items.map((r) => ({ r, silent: silentReason(r) })).map(({ r, silent }) => (
          <Row key={r.id} title={r.medicine} meta={[reminderLabel(r), r.note]} quiet={r.paused}
            status={r.paused ? <StatusText tone="neutral" label="E pauzuar" /> : silent ? <StatusText tone="low" label={SILENT[silent]} /> : undefined} chevron
            onPress={() => router.push({ pathname: '/patient/reminder', params: { id: r.id, medId: r.medId } })} />
        ))}
        {canAdd ? <Row title="Shto një kujtesë" meta={items.length ? undefined : 'Telefoni të kujton kur ta marrësh barin'} chevron
          onPress={() => router.push('/patient/reminder')} /> : null}
      </Group>
      {items.some((r) => silentReason(r) === 'failed') ? (
        <View style={{ marginTop: space[12] }}>
          <Notice tone="error" text="Telefoni nuk i pranoi të gjitha kujtesat." actionLabel="Provo përsëri" onAction={() => void putRemindersOnPhone(patientId)} />
        </View>
      ) : null}
    </Section>
  );
}

function Pharmacies({ items, now }: { items: Pharmacy[]; now: number }) {
  const { coords } = useLocation();
  if (!items.length) return null;
  return (
    <Section title="Barnatoret e mia">
      <Group>
        {sortByDistance(items, coords, (pharmacy) => pharmacy).map((pharmacy) => (
          <Row key={pharmacy.id} title={pharmacy.name} meta={pharmacyLine(pharmacy, coords, now)}
            onPress={() => router.push({ pathname: '/patient/pharmacy/[id]', params: { id: pharmacy.id } })}
            action={<Button label="Telefono" variant="soft" size="small" icon={{ ios: 'phone', md: 'call' }}
              accessibilityLabel={`Telefono ${pharmacy.name}`} onPress={() => call(pharmacy.phone)} />} />
        ))}
      </Group>
    </Section>
  );
}
