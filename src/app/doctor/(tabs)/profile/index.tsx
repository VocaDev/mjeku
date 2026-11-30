import { StyleSheet, Text, View } from 'react-native';

import { useAuth, useUser } from '@/auth/AuthContext';
import { showToast } from '@/components/Toast';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Button, Card, Empty, ErrorState, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { getDoctor, getWorkingHours } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, radius, type } from '@/theme';

export default function DoctorProfile() {
  const st = useStyles();
  const user = useUser();
  const { signOut } = useAuth();
  const docId = user.linkedId ?? 'd1';
  const { data, error, refresh } = useQuery(() => Promise.all([getDoctor(docId), getWorkingHours(docId)]), [docId]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [doctor, hours] = data ?? [];

  async function leave() {
    try {
      await signOut();
    } catch {
      showToast({ message: 'Dalja nga llogaria dështoi. Provo përsëri.' });
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Card style={st.identity}>
        <View style={st.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <Text style={st.initial}>{user.name.replace(/^Dr\.\s*/, '')[0]}</Text>
        </View>
        <View style={st.details}>
          <Text style={st.name}>{user.name}</Text>
          <Muted>{user.email}</Muted>
          <Muted>Mjek</Muted>
        </View>
      </Card>

      {!data ? (
        error ? <ErrorState text="Të dhënat e praktikës nuk u ngarkuan." onRetry={() => void onRefresh()} />
          : <Skeleton lines={3} />
      ) : doctor ? (
        <>
          <VerificationBanner status={doctor.verification} note={doctor.license?.note} who="doctor" />
          <SectionTitle>Praktika</SectionTitle>
          <Card style={st.practice}>
            <Muted>{doctor.specialty} · {doctor.clinic}</Muted>
            <Muted>{doctor.address}</Muted>
            <Muted>Vizita {doctor.price} €{doctor.rating ? ' · Vlerësimi ' + doctor.rating.toFixed(1) : ''}</Muted>
            {hours ? <Muted>{hours.days.filter(Boolean).length} ditë pune në javë · termine {hours.slotMinutes} min</Muted> : null}
          </Card>
        </>
      ) : (
        <Empty title="Praktika nuk u gjet" text="Rifresko për të kontrolluar nëse të dhënat janë shtuar."
          actionLabel="Rifresko" onAction={() => void onRefresh()} />
      )}

      <Button label="Dil nga llogaria" variant="danger" onPress={() => void leave()} />
      <Muted style={st.demo}>Llogari test · të dhënat janë demo dhe rikthehen kur rihapet aplikacioni</Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: radius.label, alignItems: 'center', justifyContent: 'center', backgroundColor: c.blue },
  initial: { fontFamily: f.display, fontSize: 28, color: c.onBlue },
  name: { ...type.section, color: c.ink },
  details: { flex: 1, gap: 2 },
  practice: { gap: 4 },
  demo: { textAlign: 'center' },
}));
