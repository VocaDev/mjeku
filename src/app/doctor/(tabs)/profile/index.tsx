import { useUser } from '@/auth/AuthContext';
import { ProfileScreen } from '@/components/ProfileScreen';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Card, Empty, ErrorState, Muted, SectionTitle, Skeleton } from '@/components/ui';
import { getDoctor, getWorkingHours } from '@/data/api';
import { useQuery } from '@/lib/useApi';

export default function DoctorProfile() {
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const { data, error, refresh } = useQuery(() => Promise.all([getDoctor(docId), getWorkingHours(docId)]), [docId]);
  const [doctor, hours] = data ?? [];

  return (
    <ProfileScreen>
      {!data ? (
        error ? <ErrorState actionVariant="blue" text="Të dhënat e praktikës nuk u ngarkuan." onRetry={() => void refresh()} />
          : <Skeleton lines={3} />
      ) : doctor ? (
        <>
          <VerificationBanner status={doctor.verification} note={doctor.license?.note} who="doctor" />
          <SectionTitle>Praktika</SectionTitle>
          <Card>
            <Muted>{doctor.specialty} · {doctor.clinic}</Muted>
            <Muted>{doctor.address}</Muted>
            <Muted>
              Vizita {doctor.price} €{doctor.rating ? ' · Vlerësimi ' + doctor.rating.toFixed(1).replace('.', ',') : ''}
            </Muted>
            {hours ? <Muted>{hours.days.filter(Boolean).length} ditë pune në javë · termine {hours.slotMinutes} min</Muted> : null}
          </Card>
        </>
      ) : (
        <Empty actionVariant="blue" title="Praktika nuk u gjet" text="Rifresko për të kontrolluar nëse të dhënat janë shtuar."
          actionLabel="Rifresko" onAction={() => void refresh()} />
      )}
    </ProfileScreen>
  );
}
