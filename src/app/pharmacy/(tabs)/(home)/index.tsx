import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { ReservationPill } from '@/components/status';
import { Button, Card, Empty, Eyebrow, Muted, Pill, Screen, SectionTitle, Skeleton, Stat } from '@/components/ui';
import { answerRequest, byId, isOpenReservation, useDemo } from '@/data/demo';
import { km, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

export default function PharmacyDashboard() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const s = useDemo();
  const { refreshing, onRefresh } = useRefresh();
  const phId = user.linkedId ?? 'ph1';
  const ph = byId(s.pharmacies, phId);

  const open = s.requests.filter((r) => r.status === 'open');
  const fresh = open.filter((r) => !r.answers[phId]);
  const answered = open.filter((r) => r.answers[phId]);
  const active = s.reservations.filter((r) => r.pharmacyId === phId && isOpenReservation(r));
  const toConfirm = active.filter((r) => r.status === 'pending');
  const outOfStock = s.medicines.filter((m) => (s.stock[phId]?.[m.id] ?? 0) === 0).length;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Eyebrow color={c.green}>{ph?.name ?? 'Barnatorja'}</Eyebrow>
        {ph?.onDuty ? <Pill label="KUJDESTARE SOT" color={c.green} bg={c.greenSoft} /> : null}
      </View>

      <View style={st.stats}>
        <Stat value={fresh.length} label="Kërkesa të reja" color={c.amber} />
        <Stat value={toConfirm.length} label="Për konfirmim" color={c.green} />
        <Stat value={outOfStock} label="Pa stok" color={c.red} />
      </View>

      <SectionTitle>Po kërkojnë afër jush</SectionTitle>
      {refreshing ? (
        <>
          <Skeleton />
          <Skeleton />
        </>
      ) : fresh.length ? (
        fresh.map((r) => {
          const med = byId(s.medicines, r.medId);
          if (!med) return null;
          const inStock = s.stock[phId]?.[med.id] ?? 0;
          const others = Object.values(r.answers).filter((a) => a === 'has').length;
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
                    answerRequest(r.id, phId, 'has');
                  }}
                />
                <Button
                  label="Nuk e kemi"
                  variant="ghost"
                  style={{ flex: 1 }}
                  onPress={() => {
                    haptic.tick();
                    answerRequest(r.id, phId, 'no');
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
        const med = byId(s.medicines, r.medId);
        const has = r.answers[phId] === 'has';
        return (
          <Card key={r.id} style={st.compact}>
            <Text style={[st.medNameSmall, { flex: 1 }]}>{med?.name}</Text>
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
          const med = byId(s.medicines, r.medId);
          return (
            <Card key={r.id} style={st.compact}>
              <View style={{ flex: 1 }}>
                <Text style={st.medNameSmall}>{med?.name}</Text>
                <Muted>
                  {r.patientName} · kodi {r.code}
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
