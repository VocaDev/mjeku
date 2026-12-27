import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';

import { TopTitle } from '@/components/nav';
import { useAuth, useUser } from '@/auth/AuthContext';
import { flushToasts } from '@/components/Toast';
import { Avatar, Group, Notice, Row, Screen, Section } from '@/components/ui';
import { ROLE_LABEL } from '@/data/api';

export function ProfileScreen({ children }: { children?: ReactNode }) {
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

  return (
    <Screen large>
      <TopTitle title="Profili" />
      <Group>
        <Row leading={<Avatar name={user.name} />} title={user.name} meta={[user.email, ROLE_LABEL[user.role]]} />
      </Group>

      {children}

      <Section footnote="Të dhënat janë demo dhe rikthehen kur rihapet aplikacioni.">
        <Group>
          <Row title="Dil nga llogaria" destructive busy={busy} onPress={() => void leave()} />
          {user.role !== 'admin' ? (
            <Row title="Fshije llogarinë" destructive disabled={busy} onPress={() => router.push('/delete-account')} />
          ) : null}
        </Group>
        {failed ? <Notice tone="error" text="Nuk u bë dalja nga llogaria. Provo përsëri." /> : null}
      </Section>
    </Screen>
  );
}
