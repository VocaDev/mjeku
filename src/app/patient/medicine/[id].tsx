import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin, useAccountScreen } from '@/auth/gate';
import { LocationNote } from '@/components/LocationNote';
import { PharmacyActions } from '@/components/PharmacyActions';
import { Button, Card, Empty, Icon, MedLabel, Muted, Pill, Screen, SectionTitle, Skeleton, Stamp } from '@/components/ui';
import { broadcastRequest, getMedicine, listPatientRequests, pharmaciesWithMedicine } from '@/data/api';
import { km, shortName, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm, sortByDistance } from '@/lib/location';
import { call, directions, showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, fixed, makeStyles, useColors } from '@/theme';

export default function MedicineScreen() {
  const c = useColors();
  const st = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const patient = usePatient();
  const openAccountScreen = useAccountScreen();

  const { data: med } = useQuery(() => getMedicine(id), [id]);
  const { data: found } = useQuery(() => pharmaciesWithMedicine(id), [id]);
  const { coords } = useLocation();
  const { data: requests } = useQuery(async () => (patient ? listPatientRequests(patient.id) : []), [patient?.id]);
  if (med === undefined || !found) {
    return (
      <Screen>
        <Skeleton />
        <Skeleton lines={2} />
      </Screen>
    );
  }
  if (!med) {
    return (
      <Screen>
        <Empty title="Bari nuk u gjet" />
      </Screen>
    );
  }

  const list = sortByDistance(found, coords, (a) => a.pharmacy);
  const openRequest = requests?.find((r) => r.medId === med.id);
  const reserve = (pharmacyId: string) =>
    openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: med.id, pharmacyId } });
  // A guest comes back to this page after signing in, and sends the request from here.
  const askPharmacies = () => {
    if (!patient) {
      openLogin('request');
      return;
    }
    haptic.success();
    void broadcastRequest({ medId: med.id, patientId: patient.id, patientName: shortName(patient.name) });
  };

  return (
    <>
      <Stack.Screen options={{ title: med.name }} />
      <Screen>
        <MedLabel
          name={med.name}
          strength={med.strength}
          form={med.form}
          rx={med.rx}
          stripe={list.length ? c.green : c.amber}
          right={list.length ? <Stamp label={`E kanë ${list.length}`} /> : null}
        />

        {list.length ? (
          <>
            <LocationNote />
            <SectionTitle
              right={
                <Button
                  label="Harta"
                  small
                  variant="ghost"
                  icon={<Icon ios="map.fill" md="map" color={c.ink} size={18} />}
                  onPress={() => router.push({ pathname: '/patient/medicine/map', params: { medId: med.id } })}
                />
              }>
              {list.length === 1 ? '1 barnatore e ka' : `${list.length} barnatore e kanë`}
            </SectionTitle>
            {list.map(({ pharmacy: p, qty }) => (
              <Card
                key={p.id}
                onPress={() => reserve(p.id)}
                onLongPress={() =>
                  showActions(p.name, [
                    { label: 'Rezervo', onPress: () => reserve(p.id) },
                    { label: 'Telefono', onPress: () => call(p.phone) },
                    { label: 'Udhëzime', onPress: () => directions(p.name, p.address) },
                  ])
                }
                accessibilityLabel={`${p.name}, ${km(distanceKm(coords, p))}, rezervo`}
                footer={
                  <>
                    <View style={st.rowBetween}>
                      {qty <= 2 ? (
                        <Pill label={`PAK: ${qty}`} color={c.ink} bg={c.amberSoft} />
                      ) : (
                        <Pill label={`NË STOK: ${qty}`} color={c.green} bg={c.greenSoft} />
                      )}
                      <Button label="Rezervo" small variant="green" onPress={() => reserve(p.id)} />
                    </View>
                    <PharmacyActions pharmacy={p} />
                  </>
                }>
                <View style={st.rowBetween}>
                  <Text style={st.phName}>{p.name}</Text>
                  <Text style={st.km}>{km(distanceKm(coords, p))}</Text>
                </View>
                <Muted>
                  {p.address} · {p.hours}
                </Muted>
              </Card>
            ))}
          </>
        ) : (
          <Card style={st.none}>
            <Text style={st.noneTitle}>Asnjë barnatore afër nuk e ka në sistem</Text>
            {openRequest ? (
              <>
                <Pill label="KËRKESA U DËRGUA" color={fixed.onAmber} bg={c.amber} />
                <Muted>
                  Dërguar {timeAgo(openRequest.createdAt)}. Të njoftojmë sapo një barnatore thotë “E kemi”.
                </Muted>
                <Button label="Shih përgjigjet" variant="ghost" onPress={() => router.navigate('/patient/mine')} />
              </>
            ) : (
              <>
                <Muted>
                  Dërgo kërkesë te të gjitha barnatoret brenda 5 km. Shumë barnatore e kanë barin, por nuk e kanë
                  futur në sistem.
                </Muted>
                <Button
                  label="Po kërkoj këtë bar"
                  variant="amber"
                  icon={<Icon ios="megaphone.fill" md="campaign" color={fixed.onAmber} size={20} />}
                  onPress={askPharmacies}
                />
              </>
            )}
          </Card>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    phName: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink, flex: 1 },
    km: { fontFamily: f.bodyBold, fontSize: 15, color: c.muted },
    none: { backgroundColor: c.amberSoft, borderColor: c.amber, gap: 10 },
    noneTitle: { fontFamily: f.display, fontSize: 22, lineHeight: 26, color: c.ink, textTransform: 'uppercase' },
  }),
);
