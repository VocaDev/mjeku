import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';

import { useAuth, useUser } from '@/auth/AuthContext';
import { TopTitle } from '@/components/nav';
import { PhoneNotifications } from '@/components/NotificationSettings';
import { flushToasts } from '@/components/Toast';
import { Avatar, Footnote, Group, Notice, Row, Screen, Section } from '@/components/ui';
import { DATA_SOURCE, ROLE_LABEL, type DoctorPhoto } from '@/data/api';

/** What arrives on the phone of each staff role. The patient has this inside their own section, the pharmacy its own screen. */
const STAFF_NOTIFICATIONS = {
  doctor: 'Terminet e reja dhe të anuluara',
  pharmacy: undefined,
  admin: 'Kërkesat për verifikim',
};

export function ProfileScreen({ children, photo, rows }: {
  children?: ReactNode;
  photo?: DoctorPhoto;
  /** More about the person, right under "Emri dhe telefoni". */
  rows?: ReactNode;
}) {
  const user = useUser();
  const { signOut } = useAuth();
  const signingOut = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const leave = async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    setBusy(true);
    setFailed(false);
    try {
      // An action still waiting out its "Zhbëj" window is written now, while the person is still signed in.
      flushToasts();
      await signOut();
      if (user.role === 'patient') router.navigate('/patient');
    } catch {
      setFailed(true);
    } finally {
      signingOut.current = false;
      setBusy(false);
    }
  };

  const staff = user.role === 'patient' ? undefined : STAFF_NOTIFICATIONS[user.role];

  return (
    <Screen large>
      <TopTitle title="Profili" />
      <Group>
        <Row
          leading={<Avatar name={user.name} photo={photo} />}
          title={user.name}
          meta={[user.email, user.phone, staff ? ROLE_LABEL[user.role] : null]}
        />
        {user.role !== 'pharmacy' ? (
          <Row title="Emri dhe telefoni" chevron onPress={() => router.push('/edit-profile')} />
        ) : null}
        {rows}
      </Group>

      {children}

      {staff ? (
        <Section title="Njoftimet">
          <PhoneNotifications what={staff} />
        </Section>
      ) : null}

      <Section footnote={DATA_SOURCE === 'demo' ? <Footnote>Provë: të dhënat janë demo dhe fshihen kur rihapet aplikacioni.</Footnote> : null}>
        <Group>
          <Row title="Privatësia dhe kushtet" chevron onPress={() => router.push('/legal')} />
          <Row title="Dil nga llogaria" busy={busy} onPress={() => void leave()} />
          {user.role !== 'admin' ? (
            <Row title="Fshije llogarinë" destructive disabled={busy} onPress={() => router.push('/delete-account')} />
          ) : null}
        </Group>
        {failed ? <Notice tone="error" text="Nuk u bë dalja nga llogaria. Provo përsëri." /> : null}
      </Section>
    </Screen>
  );
}
