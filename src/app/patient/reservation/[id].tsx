import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import { PharmacyActions } from '@/components/PharmacyActions';
import { ReservationPill } from '@/components/status';
import { Button, Card, Empty, Eyebrow, Icon, MedLabel, Muted, Screen, Skeleton } from '@/components/ui';
import { cancelReservation, getReservation, isOpenReservation, type Reservation } from '@/data/api';
import { hhmm, km, timeLeft } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { share } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { f, makeStyles, useColors } from '@/theme';

/** Title and text for a reservation that is over. */
function closedCopy(r: Reservation, pharmacy: string) {
  switch (r.status) {
    case 'picked':
      return { title: 'Bari u mor', text: 'Shëndet!' };
    case 'rejected':
      return { title: 'Nuk e kanë më', text: `${pharmacy} nuk mundi ta konfirmojë. Kërkoje në një barnatore tjetër afër.` };
    case 'expired':
      return { title: 'Rezervimi skadoi', text: 'Bari nuk u mor brenda 2 orëve, prandaj u lirua për të tjerët.' };
    default:
      return { title: 'E anulove', text: `Rezervimi u anulua në ${hhmm(r.closedAt ?? r.createdAt)}.` };
  }
}

export default function ReservationScreen() {
  return usePatient() ? <ReservationDetails /> : <LoginRequired reason="reservation" />;
}

function ReservationDetails() {
  const c = useColors();
  const st = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { coords } = useLocation();
  const now = useNow(30_000);
  const { data: r } = useQuery(() => getReservation(id), [id]);

  if (r === undefined) {
    return (
      <Screen>
        <Skeleton />
        <Skeleton lines={2} />
      </Screen>
    );
  }
  if (!r) {
    return (
      <Screen>
        <Empty title="Rezervimi nuk u gjet" />
      </Screen>
    );
  }
  const med = r.medicine;
  const ph = r.pharmacy;

  const findAgain = () => router.replace({ pathname: '/patient/medicine/[id]', params: { id: med.id } });
  const expiresAt = r.expiresAt ?? now;
  const closed = closedCopy(r, ph.name);

  return (
    <Screen>
      {r.status === 'pending' ? (
        <Card style={[st.hero, { borderColor: c.amber }]}>
          <Icon ios="clock.fill" md="schedule" color={c.amber} size={36} />
          <Text style={st.heroTitle}>Pret konfirmimin</Text>
          <View>
            <ReservationPill status="pending" />
          </View>
          <Muted style={st.center}>
            Dërguar në {hhmm(r.createdAt)}. Kur {ph.name} ta konfirmojë, këtu shfaqet kodi i marrjes.
          </Muted>
        </Card>
      ) : r.status === 'confirmed' ? (
        <Card style={[st.hero, { borderColor: c.ink }]}>
          <Eyebrow>Kodi i marrjes</Eyebrow>
          <Text style={st.code} maxFontSizeMultiplier={1.2} accessibilityLabel={`Kodi ${r.code.split('').join(' ')}`}>
            {r.code}
          </Text>
          <View>
            <ReservationPill status="confirmed" />
          </View>
          <Muted style={st.center}>
            Tregoja kodin farmacistit. Merre deri në {hhmm(expiresAt)}, edhe {timeLeft(expiresAt - now)}.
          </Muted>
        </Card>
      ) : (
        <Card style={st.hero}>
          <View>
            <ReservationPill status={r.status} />
          </View>
          <Text style={st.heroTitle}>{closed.title}</Text>
          <Muted style={st.center}>{closed.text}</Muted>
        </Card>
      )}

      <MedLabel name={med.name} strength={med.strength} form={med.form} rx={med.rx} stripe={c.green} />

      <Card style={{ gap: 4 }}>
        <Text style={st.phName}>{ph.name}</Text>
        <Muted>
          {ph.address} · {km(distanceKm(coords, ph))}
        </Muted>
        <Muted>Orari: {ph.hours}</Muted>
        <Muted>
          Rezervuar në {hhmm(r.createdAt)} · {r.forWhom === 'self' ? 'për mua' : 'për dikë tjetër'}
        </Muted>
        <PharmacyActions pharmacy={ph} />
      </Card>

      {r.status === 'confirmed' ? (
        <Button
          label="Ndaje kodin"
          variant="ghost"
          onPress={() =>
            share(`Kodi i marrjes për ${med.name}: ${r.code} (${ph.name}, ${ph.address}), deri në ${hhmm(expiresAt)}`)
          }
        />
      ) : null}
      {isOpenReservation(r) ? (
        <Button
          label="Anulo rezervimin"
          variant="danger"
          onPress={() => {
            haptic.warning();
            void cancelReservation(r.id);
          }}
        />
      ) : null}
      {r.status === 'rejected' || r.status === 'expired' ? (
        <Button
          label={r.status === 'expired' ? 'Rezervo përsëri' : 'Kërko barnatore tjetër'}
          variant="green"
          onPress={findAgain}
        />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    hero: { alignItems: 'center', paddingVertical: 24, gap: 10, borderWidth: 2 },
    heroTitle: { fontFamily: f.display, fontSize: 28, color: c.ink, textTransform: 'uppercase', textAlign: 'center' },
    code: { fontFamily: f.display, fontSize: 72, lineHeight: 78, letterSpacing: 10, color: c.ink },
    center: { textAlign: 'center' },
    phName: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
  }),
);
