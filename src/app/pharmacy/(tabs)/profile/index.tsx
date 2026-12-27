import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { TopTitle } from '@/components/nav';
import { useAuth, useUser } from '@/auth/AuthContext';
import { openStatus } from '@/components/hours';
import { PharmacyActions, usePharmacyWork } from '@/components/PharmacyActions';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Body, Button, Card, Empty, ErrorState, Icon, Muted, Notice, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { getPharmacy } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { radius, sys, type, useColors } from '@/theme';

export default function PharmacyProfile() {
  const c = useColors();
  const user = useUser();
  const { signOut } = useAuth();
  const { phId, finishWork } = usePharmacyWork();
  const { data: ph, error, refresh } = useQuery(() => getPharmacy(phId), [phId]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [leaving, setLeaving] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const now = useNow(30_000);
  const hours = ph?.hours ? openStatus(ph.hours, new Date(now), ph.onDuty).label : undefined;

  const leave = async () => {
    setLeaving(true);
    setSignOutError(false);
    try {
      await finishWork();
      await signOut();
    } catch {
      setLeaving(false);
      setSignOutError(true);
    }
  };

  // Handovers and answers still waiting out their undo window are written before the account can go.
  const openDelete = async () => {
    await finishWork().catch(() => {});
    router.push('/delete-account');
  };

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Profili" />
      <VerificationBanner status={ph?.verification} note={ph?.license?.note} who="pharmacy" />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View aria-hidden style={{ minWidth: 56, minHeight: 56, borderRadius: radius.label, borderCurve: 'continuous', alignItems: 'center',
          justifyContent: 'center', backgroundColor: c.greenSoft }}>
          <Text style={[type.bigNumber, { color: c.greenText }]}>{user.name.replace(/^Farm\.\s*/, '').charAt(0)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Body style={{ ...sys.bold }}>{user.name}</Body>
          <Muted>{user.email}</Muted>
          <Muted>Barnatore</Muted>
        </View>
      </Card>
      <SectionTitle>Barnatorja</SectionTitle>
      {ph === undefined ? (error ? <ErrorState onRetry={onRefresh} /> : <Skeleton lines={2} />) : ph ? (
        <Card>
          <Body style={{ ...sys.bold }}>{ph.name}</Body>
          <Muted>{ph.address}</Muted>
          {hours && <Muted>{hours.charAt(0).toUpperCase() + hours.slice(1)}</Muted>}
          <Muted>{ph.phone}</Muted>
          <PharmacyActions pharmacy={ph} />
        </Card>
      ) : <Empty title="Profili i barnatores nuk u gjet" text="Rifresko për ta kërkuar përsëri."
        actionLabel="Rifresko" onAction={onRefresh} />}
      {signOutError && <Notice tone="error" text="Dalja dështoi. Provo përsëri." />}
      <Button label={leaving ? 'Duke dalë…' : 'Dil nga llogaria'} disabled={leaving} variant="danger"
        onPress={() => void leave()} style={{ marginTop: 12 }}
        icon={<Icon ios="rectangle.portrait.and.arrow.right" md="logout" color={c.red} size={20} />} />
      <Button label="Fshije llogarinë" variant="link" small disabled={leaving} style={{ alignSelf: 'center' }}
        onPress={() => void openDelete()} />
      <Muted style={{ textAlign: 'center' }}>Llogari test · të dhënat janë demo dhe rikthehen kur rihapet aplikacioni</Muted>
    </Screen>
  );
}
