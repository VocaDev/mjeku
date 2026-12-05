import { ProfileScreen } from '@/components/ProfileScreen';
import { Card, Eyebrow, Muted } from '@/components/ui';

export default function AdminProfile() {
  return (
    <ProfileScreen>
      <Card style={{ gap: 4 }}>
        <Eyebrow>Roli</Eyebrow>
        <Muted>
          Admini verifikon licencat e barnatoreve dhe të mjekëve dhe mban katalogun e përbashkët të barnave. Roli nuk zgjidhet nga
          regjistrimi: llogarinë e krijon ekipi.
        </Muted>
      </Card>
    </ProfileScreen>
  );
}
