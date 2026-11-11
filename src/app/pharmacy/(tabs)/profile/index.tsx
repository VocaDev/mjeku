import { useUser } from '@/auth/AuthContext';
import { ProfileScreen } from '@/components/ProfileScreen';
import { Card, Eyebrow, Muted } from '@/components/ui';
import { byId, useDemo } from '@/data/demo';

export default function PharmacyProfile() {
  const user = useUser();
  const s = useDemo();
  const ph = byId(s.pharmacies, user.linkedId ?? 'ph1');
  return (
    <ProfileScreen>
      {ph ? (
        <Card style={{ gap: 4 }}>
          <Eyebrow>Barnatorja</Eyebrow>
          <Muted>{ph.name}</Muted>
          <Muted>{ph.address}</Muted>
          <Muted>
            Orari: {ph.hours} · Tel. {ph.phone}
          </Muted>
        </Card>
      ) : null}
    </ProfileScreen>
  );
}
