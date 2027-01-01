// Where pharmacy, doctor and admin accounts sign in. In the demo a tap on a role signs in with its test account.
import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { useAuth } from '@/auth/AuthContext';
import { useFinishSignIn } from '@/auth/gate';
import { AccountScreen, backToPatient } from '@/components/Field';
import { Button, Footnote, Group, Notice, Row, Title } from '@/components/ui';
import { DATA_SOURCE, getDemoAccount, type Role } from '@/data/api';
import { haptic } from '@/lib/haptics';

const ROLES: { role: Role; title: string; text: string }[] = [
  { role: 'pharmacy', title: 'Barnatore', text: 'Kërkesat, rezervimet dhe stoku' },
  { role: 'doctor', title: 'Mjek', text: 'Terminet e ditës' },
  { role: 'admin', title: 'Admin', text: 'Licencat dhe katalogu i barnave' },
  { role: 'patient', title: 'Pacient', text: 'Llogaria test e pacientit' },
];

const QUICK_LOGIN = DATA_SOURCE === 'demo' && process.env.EXPO_PUBLIC_QUICK_LOGIN !== 'false';

export default function Staff() {
  const { signIn } = useAuth();
  const finishSignIn = useFinishSignIn();
  const opening = useRef(false);
  const [busyRole, setBusyRole] = useState<Role>();
  const [failedRole, setFailedRole] = useState<Role>();

  const open = async (role: Role) => {
    if (!QUICK_LOGIN) {
      router.push({ pathname: '/login', params: { role } });
      return;
    }
    if (opening.current) return;
    opening.current = true;
    setBusyRole(role);
    setFailedRole(undefined);
    try {
      const account = await getDemoAccount(role);
      const res = await signIn({ email: account.email, password: account.password, role });
      if (!res.ok) {
        haptic.error();
        setFailedRole(role);
        return;
      }
      haptic.success();
      finishSignIn(res.user);
    } catch {
      haptic.error();
      setFailedRole(role);
    } finally {
      opening.current = false;
      setBusyRole(undefined);
    }
  };

  // Without the quick sign-in, the patient signs in on the ordinary screen.
  const roles = QUICK_LOGIN ? ROLES : ROLES.filter((r) => r.role !== 'patient');

  return (
    <AccountScreen back={backToPatient} brand>
      <Title>Hyrja për stafin</Title>
      {failedRole ? (
        <Notice tone="error" text="Hyrja nuk u bë." actionLabel="Provo përsëri" onAction={() => void open(failedRole)} />
      ) : null}

      <Group>
        {roles.map((r) => (
          <Row key={r.role} title={r.title} meta={r.text} chevron busy={busyRole === r.role}
            accessibilityLabel={`Hyr si ${r.title.toLowerCase()}`} onPress={() => void open(r.role)} />
        ))}
      </Group>

      <Button label="Hyr me email" variant="tonal" onPress={() => router.push('/login')} />
      <Button
        label="Regjistro barnatore ose ordinancë"
        variant="text"
        onPress={() => router.push({ pathname: '/register', params: { role: 'pharmacy' } })}
      />

      {QUICK_LOGIN ? <Footnote>Provë: prek një rol për të hyrë me llogarinë test. Të dhënat janë demo.</Footnote> : null}
    </AccountScreen>
  );
}
