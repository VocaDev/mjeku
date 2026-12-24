import { ProfileScreen } from '@/components/ProfileScreen';
import { Body, Card, Muted } from '@/components/ui';
import { sys } from '@/theme';

export default function AdminProfile() {
  return (
    <ProfileScreen>
      <Card>
        <Body style={{ ...sys.bold }}>Roli: admin</Body>
        <Muted>
          Admini verifikon licencat e barnatoreve dhe të mjekëve dhe mban katalogun e përbashkët të barnave. Roli nuk zgjidhet nga
          regjistrimi: llogarinë e krijon ekipi.
        </Muted>
      </Card>
    </ProfileScreen>
  );
}
