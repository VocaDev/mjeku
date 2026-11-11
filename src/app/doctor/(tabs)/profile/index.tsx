import { useUser } from '@/auth/AuthContext';
import { ProfileScreen } from '@/components/ProfileScreen';
import { Card, Eyebrow, Muted } from '@/components/ui';
import { byId, useDemo } from '@/data/demo';

export default function DoctorProfile() {
  const user = useUser();
  const s = useDemo();
  const d = byId(s.doctors, user.linkedId ?? 'd1');
  return (
    <ProfileScreen>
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
