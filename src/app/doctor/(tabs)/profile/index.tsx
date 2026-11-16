import { useUser } from '@/auth/AuthContext';
import { ProfileScreen } from '@/components/ProfileScreen';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Card, Eyebrow, Muted } from '@/components/ui';
import { getDoctor } from '@/data/api';
import { useQuery } from '@/lib/useApi';

export default function DoctorProfile() {
  const user = useUser();
  const { data: d } = useQuery(() => getDoctor(user.linkedId ?? 'd1'), [user.linkedId]);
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
            Vizita {d.price} € · ★ {d.rating.toFixed(1)} · orari 09:00–16:00
          </Muted>
        </Card>
      ) : null}
    </ProfileScreen>
  );
}
