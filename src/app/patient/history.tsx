// What is over: reservations and appointments, newest first. A medicine opens its page, to reserve it again.
import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { cancelledText, isAhead, visitorLine } from '@/components/doctors/day';
import { openTicket } from '@/components/patient/focus';
import { Offline, PageHeader } from '@/components/patient/parts';
import { AppointmentStatusText, ReservationStatusText } from '@/components/status';
import { EmptyState, ErrorState, FormIcon, Group, LoadingRows, Row, Screen, Section } from '@/components/ui';
import { isOpenReservation, listPatientAppointments, listPatientReservations } from '@/data/api';
import { dayLabel, hhmm } from '@/lib/format';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';

export default function HistoryScreen() {
  const patient = usePatient();
  return patient ? <History key={patient.id} patientId={patient.id} /> : <LoginRequired reason="mine" />;
}

function History({ patientId }: { patientId: string }) {
  const now = useNow();
  const { data, failure, refresh } = useQuery(async () => {
    const [reservations, visits] = await Promise.all([listPatientReservations(patientId), listPatientAppointments(patientId)]);
    return { reservations: reservations.filter((r) => !isOpenReservation(r)), visits };
  }, [patientId]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const visits = (data?.visits ?? []).filter((visit) => !isAhead(visit, now)).reverse();
  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <PageHeader title="Të kaluarat" />
      {!data ? (failure ? <ErrorState text={failure.message} onRetry={onRefresh} busy={refreshing} /> : <LoadingRows leading="thumb" />) : (
        <>
          <Offline failed={!!failure} onRetry={onRefresh} />
          {!data.reservations.length && !visits.length ? <EmptyState title="Ende asgjë këtu" text="Barnat që i merr dhe vizitat e kryera mbeten këtu." /> : null}
          {data.reservations.length ? (
            <Section title="Barnat">
              <Group>
                {data.reservations.map((r) => (
                  <Row key={r.id} leading={<FormIcon form={r.medicine.form} />} title={`${r.medicine.name} ${r.medicine.strength}`}
                    meta={[r.pharmacy.name, dayLabel(r.closedAt ?? r.createdAt)]} status={<ReservationStatusText status={r.status} />}
                    chevron onPress={() => openTicket(r.id)} />
                ))}
              </Group>
            </Section>
          ) : null}
          {visits.length ? (
            <Section title="Vizitat">
              <Group>
                {visits.map((visit) => (
                  <Row key={visit.id} title={`${dayLabel(visit.start)}, ${hhmm(visit.start)}`} meta={[visitorLine(visit), visit.doctor.name, visit.status === 'cancelled' ? cancelledText(visit) : visit.doctor.clinic]}
                    status={<AppointmentStatusText status={visit.status} cancelledBy={visit.cancelledBy} />} />
                ))}
              </Group>
            </Section>
          ) : null}
        </>
      )}
    </Screen>
  );
}
