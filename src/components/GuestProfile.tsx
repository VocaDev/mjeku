// The profile tab of a guest: sign in, register, or the entry for pharmacy, doctor and admin accounts.
import { router } from 'expo-router';

import { openLogin, openRegister, openStaffEntry } from '@/auth/gate';
import { TopTitle } from '@/components/nav';
import { Body, Button, Footnote, Group, Row, Screen, Section } from '@/components/ui';
import { DATA_SOURCE } from '@/data/api';

export function GuestProfile() {
  return (
    <Screen large>
      <TopTitle title="Profili" />
      <Body>
        Barnat dhe mjekët mund t&apos;i kërkosh pa llogari. Llogaria duhet kur rezervon një bar ose cakton termin.
      </Body>
      <Button label="Hyr me email" variant="green" onPress={() => openLogin()} />
      <Button label="Krijo llogari" variant="tonal" onPress={openRegister} />

      <Section footnote={DATA_SOURCE === 'demo' ? <Footnote>Provë: të dhënat janë demo dhe fshihen kur rihapet aplikacioni.</Footnote> : null}>
        <Group>
          <Row title="Jam barnatore, mjek ose admin" chevron onPress={openStaffEntry} />
          <Row title="Privatësia dhe kushtet" chevron onPress={() => router.push('/legal')} />
        </Group>
      </Section>
    </Screen>
  );
}
