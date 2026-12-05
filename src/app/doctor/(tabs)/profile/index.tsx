import { useUser } from '@/auth/AuthContext';
import { ProfileScreen } from '@/components/ProfileScreen';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Card, Eyebrow, Muted } from '@/components/ui';
import { getDoctor, getWorkingHours } from '@/data/api';
import { useQuery } from '@/lib/useApi';

export default function DoctorProfile() {
  const user = useUser();
  const { data } = useQuery(() => Promise.all([getDoctor(user.linkedId ?? 'd1'), getWorkingHours(user.linkedId ?? 'd1')]), [user.linkedId]);
  const [d, hours] = data ?? [];
  return (
    <ProfileScreen>
      <VerificationBanner status={d?.verification} note={d?.license?.note} who="doctor" />
      {d ? (
        <Card style={{ gap: 4 }}>
          <Eyebrow>Praktika</Eyebrow>
          <Muted>
            {d.specialty} · {d.clinic}
          </Muted>
          <Muted>{d.address}</Muted>
          <Muted>
            Vizita {d.price} €{d.rating ? ` · ★ ${d.rating.toFixed(1)}` : ''}
          </Muted>
          {hours ? (
            <Muted>
              Orari: {hours.days.filter(Boolean).length} ditë në javë · termine {hours.slotMinutes} min (ndryshoje te Orari)
            </Muted>
          ) : null}
        </Card>
      ) : null}
    </ProfileScreen>
  );
}
