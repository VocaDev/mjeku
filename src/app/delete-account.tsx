// Deletes the signed-in account, for patients, doctors and pharmacies. Apple and Google both ask for this.
// It sits outside every role guard in `_layout.tsx`: the session ends here, and the last step still has to be on screen.
import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { openLogin } from '@/auth/gate';
import { flushToasts } from '@/components/Toast';
import { Button, Card, Icon, Muted, Notice, Screen, Title } from '@/components/ui';
import {
  isOpenReservation, listDoctorAppointments, listPatientAppointments, listPatientReservations, listPharmacyReservations,
  type User,
} from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, type, useColors } from '@/theme';

const YEARS_AHEAD = 5 * 366 * 86_400_000;

const isAhead = (a: { start: number; status: string }) =>
  a.start >= Date.now() && (a.status === 'booked' || a.status === 'arrived');

/** What is still open and will be cancelled. */
async function countOpen(user: User): Promise<{ reservations: number; appointments: number }> {
  if (user.role === 'patient') {
    const [reservations, appointments] = await Promise.all([listPatientReservations(user.id), listPatientAppointments(user.id)]);
    return { reservations: reservations.filter(isOpenReservation).length, appointments: appointments.filter(isAhead).length };
  }
  if (user.role === 'pharmacy' && user.linkedId) {
    return { reservations: (await listPharmacyReservations(user.linkedId)).filter(isOpenReservation).length, appointments: 0 };
  }
  if (user.role === 'doctor' && user.linkedId) {
    const now = Date.now();
    const appointments = await listDoctorAppointments(user.linkedId, now, now + YEARS_AHEAD);
    return { reservations: 0, appointments: appointments.filter(isAhead).length };
  }
  return { reservations: 0, appointments: 0 };
}

function openLabel({ reservations, appointments }: { reservations: number; appointments: number }) {
  const parts = [
    reservations ? (reservations === 1 ? '1 rezervim i hapur' : `${reservations} rezervime të hapura`) : '',
    appointments ? (appointments === 1 ? '1 termin i ardhshëm' : `${appointments} termine të ardhshme`) : '',
  ].filter(Boolean);
  if (!parts.length) return null;
  return `${parts.join(' dhe ')} ${reservations + appointments === 1 ? 'do të anulohet' : 'do të anulohen'}.`;
}

// Kept in step with `delete_my_account` in supabase/migrations.
const EFFECTS: Record<'patient' | 'doctor' | 'pharmacy', { gone: string[]; stays: string[] }> = {
  patient: {
    gone: ['Emri, email-i dhe hyrja në llogari.', 'Njoftimet, të ruajturat dhe kërkimet e fundit.'],
    stays: ['Rezervimet dhe vizitat e kaluara mbeten te barnatorja dhe mjeku, pa emrin tënd.'],
  },
  doctor: {
    gone: ['Email-i dhe hyrja në llogari.', 'Profili yt nuk u shfaqet më pacientëve.'],
    stays: ['Emri yt mbetet te vizitat e kaluara të pacientëve.', 'Skedarin e licencës e heq veçmas administratori.',
      'Nëse profili është i pezulluar, numri i licencës, emri i profilit, data dhe arsyeja ruhen 2 vjet për administratorin.'],
  },
  pharmacy: {
    gone: ['Email-i dhe hyrja në llogari.', 'Barnatorja nuk u shfaqet më pacientëve.'],
    stays: ['Emri i barnatores mbetet te rezervimet e kaluara, dhe emri yt te historiku i stokut.',
      'Skedarin e licencës e heq veçmas administratori.',
      'Nëse profili është i pezulluar, numri i licencës, emri i profilit, data dhe arsyeja ruhen 2 vjet për administratorin.'],
  },
};

export default function DeleteAccount() {
  const { user, deleteAccount } = useAuth();
  const [step, setStep] = useState<'read' | 'confirm' | 'deleting' | 'done'>('read');
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);
  const { data: open, error } = useQuery(async () => (user ? countOpen(user) : null), [user?.id]);

  const remove = async () => {
    if (locked.current) return;
    locked.current = true;
    setStep('deleting');
    setFailed(false);
    try {
      // An action still waiting out its "Zhbëj" window is written now, while the person is still signed in.
      flushToasts();
      if ((await deleteAccount()) === 'ok') {
        haptic.success();
        setStep('done');
        return;
      }
    } catch {
      // Told below: nothing says the account is gone unless the server confirmed it.
    }
    locked.current = false;
    haptic.error();
    setFailed(true);
    setStep('confirm');
  };

  if (step === 'done') {
    return (
      <Screen>
        <Stack.Screen options={{ headerBackVisible: false, headerLeft: () => null, gestureEnabled: false }} />
        <Title>Llogaria u fshi</Title>
        <Muted>Ke dalë nga aplikacioni. Mund të kërkosh barna dhe mjekë edhe pa llogari.</Muted>
        <Button label="Vazhdo pa llogari" variant="green" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  if (!user && step !== 'deleting') {
    return (
      <Screen>
        <Title>Fshije llogarinë</Title>
        <Muted>Hyr në llogarinë që do të fshish, pastaj hape &quot;Fshije llogarinë&quot; te Profili.</Muted>
        <Button label="Hyr në llogari" variant="green" onPress={() => openLogin()} />
      </Screen>
    );
  }

  if (user?.role === 'admin') {
    return (
      <Screen>
        <Title>Fshije llogarinë</Title>
        <Muted>Llogaria e administratorit nuk fshihet nga aplikacioni.</Muted>
      </Screen>
    );
  }

  const effects = user ? EFFECTS[user.role as keyof typeof EFFECTS] : null;
  const cancelled = open ? openLabel(open) : null;
  const deleting = step === 'deleting';

  return (
    <Screen>
      <Title>Fshije llogarinë</Title>
      {user ? <Muted>{user.email}</Muted> : null}
      {effects ? (
        <>
          <Lines title="Çfarë fshihet" lines={effects.gone} removed />
          <Lines title="Çfarë mbetet" lines={effects.stays} />
        </>
      ) : null}
      {cancelled ? (
        <Notice tone="warn" text={user?.role === 'patient' ? cancelled : `${cancelled} Pacientët njoftohen.`} />
      ) : error && !open ? (
        <Notice tone="warn" text="Rezervimet dhe terminet e hapura, nëse ke, do të anulohen." />
      ) : null}
      {failed ? <Notice tone="error" text="Llogaria nuk u fshi. Kontrollo lidhjen dhe provo përsëri." /> : null}

      {step === 'read' ? (
        <Button label="Vazhdo te fshirja" variant="danger" disabled={!!user && !open && !error} onPress={() => setStep('confirm')} />
      ) : (
        <Card style={{ gap: 12 }}>
          <View accessibilityLiveRegion="polite">
            <Muted>Fshirja nuk kthehet më. Nëse ndërron mendje, duhet të hapësh llogari të re.</Muted>
          </View>
          {/* The safe choice sits where "Vazhdo te fshirja" was, so a double tap deletes nothing. */}
          <Button label="Mbaje llogarinë" variant="ghost" disabled={deleting} onPress={() => { setFailed(false); setStep('read'); }} />
          <Button label={deleting ? 'Po fshihet…' : 'Fshije përgjithmonë'} variant="danger" disabled={deleting}
            onPress={() => void remove()} />
        </Card>
      )}
    </Screen>
  );
}

function Lines({ title, lines, removed }: { title: string; lines: string[]; removed?: boolean }) {
  const c = useColors();
  const st = useStyles();
  return (
    <Card style={{ gap: 8 }}>
      <Text style={st.heading} accessibilityRole="header">{title}</Text>
      {lines.map((line) => (
        <View key={line} style={st.line}>
          <View aria-hidden style={st.icon}>
            {removed ? <Icon ios="xmark" md="close" size={18} color={c.red} /> : <Icon ios="archivebox" md="inventory_2" size={18} color={c.muted} />}
          </View>
          <Text style={st.text}>{line}</Text>
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    heading: { ...type.body, fontWeight: '700', color: c.ink },
    line: { flexDirection: 'row', gap: 10 },
    icon: { paddingTop: 2 },
    text: { ...type.meta, color: c.ink, flex: 1 },
  }),
);
