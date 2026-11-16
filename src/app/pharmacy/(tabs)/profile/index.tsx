import { useUser } from '@/auth/AuthContext';
import { ProfileScreen } from '@/components/ProfileScreen';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Card, Eyebrow, Muted } from '@/components/ui';
import { getPharmacy } from '@/data/api';
import { useQuery } from '@/lib/useApi';

export default function PharmacyProfile() {
  const user = useUser();
  const { data: ph } = useQuery(() => getPharmacy(user.linkedId ?? 'ph1'), [user.linkedId]);
  return (
    <ProfileScreen>
      <VerificationBanner status={ph?.verification} note={ph?.license?.note} who="pharmacy" />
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
