import { router } from 'expo-router';

import { useUser } from '@/auth/AuthContext';
import { ProfileScreen } from '@/components/ProfileScreen';
import { VerificationBanner } from '@/components/VerificationBanner';
import { EmptyState, ErrorState, Group, LoadingRows, OfflineNote, Row, Section, ValueRow } from '@/components/ui';
import { getDoctor, getWorkingHours } from '@/data/api';
import { useQuery } from '@/lib/useApi';

export default function DoctorProfile() {
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const { data, error, refresh } = useQuery(() => Promise.all([getDoctor(docId), getWorkingHours(docId)]), [docId]);
  const [doctor, hours] = data ?? [];
  const days = hours?.days.filter(Boolean).length;

  return (
    <ProfileScreen photo={doctor?.photo} rows={doctor ? (
      <Row title="Fotografia" chevron onPress={() => router.push('/doctor/photo')}
        meta={!doctor.photo ? 'Nuk ke vendosur' : doctor.verification === 'verified' ? 'E shohin pacientët' : 'Nuk shfaqet për momentin'} />
    ) : null}>
      {!data ? (
        error ? <ErrorState text="Të dhënat e praktikës nuk u ngarkuan." onRetry={() => void refresh()} />
          : <LoadingRows count={3} />
      ) : doctor ? (
        <>
          {error ? <OfflineNote onRetry={() => void refresh()} /> : null}
          <VerificationBanner status={doctor.verification} license={doctor.license} refresh={refresh} who="doctor" />
          <Section title="Praktika">
            <Group>
              <ValueRow label="Specializimi" value={doctor.specialty} />
              <ValueRow label="Vendi" value={doctor.clinic} />
              <ValueRow label="Adresa" value={doctor.address} />
              <ValueRow label="Vizita" value={`${doctor.price} €`} />
              {doctor.rating ? <ValueRow label="Vlerësimi" value={doctor.rating.toFixed(1).replace('.', ',')} /> : null}
              {days !== undefined ? <ValueRow label="Ditë pune në javë" value={String(days)} /> : null}
              {hours ? <ValueRow label="Një termin" value={`${hours.slotMinutes} min`} /> : null}
            </Group>
          </Section>
        </>
      ) : (
        <EmptyState tone="blue" title="Praktika nuk u gjet" actionLabel="Provo përsëri" onAction={() => void refresh()} />
      )}
    </ProfileScreen>
  );
}
