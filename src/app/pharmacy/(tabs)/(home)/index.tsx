import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { ReservationPill } from '@/components/status';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Button, Card, Empty, Eyebrow, Muted, Pill, Screen, SectionTitle, Skeleton, Stat } from '@/components/ui';
import {
  answerRequest,
  getPharmacy,
  getPharmacySummary,
  isOpenReservation,
  listPharmacyRequests,
  listPharmacyReservations,
} from '@/data/api';
import { km, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

export default function PharmacyDashboard() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const phId = user.linkedId ?? 'ph1';
  const { data, refresh } = useQuery(
    () =>
      Promise.all([
        getPharmacy(phId),
        listPharmacyRequests(phId),
        listPharmacyReservations(phId),
        getPharmacySummary(phId),
      ]),
    [phId],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [ph, open = [], reservations = [], summary] = data ?? [];

  const fresh = open.filter((r) => !r.myAnswer);
  const answered = open.filter((r) => r.myAnswer);
  const active = reservations.filter(isOpenReservation);
  const toConfirm = active.filter((r) => r.status === 'pending');
  const outOfStock = summary?.outOfStock ?? 0;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Eyebrow color={c.green}>{ph?.name ?? 'Barnatorja'}</Eyebrow>
        {ph?.onDuty ? <Pill label="KUJDESTARE SOT" color={c.green} bg={c.greenSoft} /> : null}
      </View>

      <VerificationBanner status={ph?.verification} note={ph?.license?.note} who="pharmacy" />

      <View style={st.stats}>
        <Stat value={fresh.length} label="Kërkesa të reja" color={c.amber} />
        <Stat value={toConfirm.length} label="Për konfirmim" color={c.green} />
        <Stat value={outOfStock} label="Pa stok" color={c.red} />
      </View>

      <SectionTitle>Po kërkojnë afër jush</SectionTitle>
      {refreshing || !data ? (
        <>
          <Skeleton />
          <Skeleton />
        </>
      ) : fresh.length ? (
        fresh.map((r) => {
          const med = r.medicine;
          const inStock = r.inStock;
          const others = r.othersHave;
          return (
            <Card key={r.id} style={st.request}>
              <View style={st.rowBetween}>
                <Text style={st.medName} maxFontSizeMultiplier={1.4}>
                  {med.name}
                </Text>
                {med.rx ? <Pill label="RECETË" color={c.ink} bg={c.amberSoft} /> : null}
              </View>
              <Muted>
                {med.strength} · {med.form}
              </Muted>
              <Muted>
                {r.patientName} · {km(r.km)} larg · {timeAgo(r.createdAt)}
              </Muted>
              <Text style={st.hint}>
                {inStock ? `Sipas sistemit keni ${inStock} copë.` : 'Sipas sistemit nuk e keni. Kontrolloni raftin.'}
                {others ? ` ${others} barnatore të tjera u përgjigjën.` : ''}
              </Text>
              <View style={st.actions}>
                <Button
                  label="E kemi"
                  variant="green"
                  style={{ flex: 1 }}
                  onPress={() => {
                    haptic.success();
                    void answerRequest(r.id, phId, 'has');
                  }}
                />
                <Button
                  label="Nuk e kemi"
                  variant="ghost"
                  style={{ flex: 1 }}
                  onPress={() => {
                    haptic.tick();
                    void answerRequest(r.id, phId, 'no');
                  }}
                />
              </View>
            </Card>
          );
        })
      ) : (
        <Empty title="Asnjë kërkesë e re" text="Kur një pacient afër kërkon një bar, shfaqet këtu." />
      )}

      {answered.length ? <SectionTitle>U përgjigjët</SectionTitle> : null}
      {answered.map((r) => {
        const has = r.myAnswer === 'has';
        return (
          <Card key={r.id} style={st.compact}>
            <Text style={[st.medNameSmall, { flex: 1 }]}>{r.medicine.name}</Text>
            <Pill label={has ? 'E KEMI' : 'NUK E KEMI'} color={has ? c.green : c.muted} bg={has ? c.greenSoft : c.line} />
          </Card>
        );
      })}

      <SectionTitle
        right={<Button label="Të gjitha" small variant="ghost" onPress={() => router.navigate('/pharmacy/reservations')} />}>
        Rezervimet
      </SectionTitle>
      {active.length ? (
        active.slice(0, 3).map((r) => {
          return (
            <Card key={r.id} style={st.compact}>
              <View style={{ flex: 1 }}>
                <Text style={st.medNameSmall}>{r.medicine.name}</Text>
                <Muted>
                  {r.patientName} · {r.forWhom === 'self' ? 'për vete' : 'për dikë tjetër'}
                </Muted>
              </View>
              <ReservationPill status={r.status} />
            </Card>
          );
        })
      ) : (
        <Muted>Asnjë rezervim aktiv.</Muted>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    stats: { flexDirection: 'row', gap: 10 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    request: { borderLeftWidth: 6, borderLeftColor: c.amber, gap: 4 },
    medName: { fontFamily: f.display, fontSize: 24, color: c.ink, textTransform: 'uppercase', flex: 1 },
    medNameSmall: { fontFamily: f.display, fontSize: 19, color: c.ink, textTransform: 'uppercase' },
    hint: { fontFamily: f.body, fontSize: 14, color: c.muted, marginTop: 2 },
    actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
    compact: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  }),
);
