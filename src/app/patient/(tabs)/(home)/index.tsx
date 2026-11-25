import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { LocationNote } from '@/components/LocationNote';
import { PharmacyActions } from '@/components/PharmacyActions';
import {
  Card,
  Chip,
  Empty,
  Eyebrow,
  Icon,
  MedLabel,
  Muted,
  Pill,
  Screen,
  SectionTitle,
  Stamp,
} from '@/components/ui';
import { getPatientSummary, listMedicines, listOnDutyPharmacies, searchMedicines } from '@/data/api';
import { firstName, greeting, km } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { call, directions, showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, fixed, makeStyles, useColors } from '@/theme';

const POPULAR = ['m1', 'm2', 'm8', 'm9', 'm5'];

export default function PatientHome() {
  const c = useColors();
  const st = useStyles();
  const patient = usePatient();
  const [query, setQuery] = useState('');

  const { data: results } = useQuery(() => searchMedicines(query), [query]);
  const { data: onDutyList = [] } = useQuery(listOnDutyPharmacies, []);
  const { coords } = useLocation();
  const onDuty = sortByDistance(onDutyList, coords, (p) => p);
  const { data: medicines = [] } = useQuery(listMedicines, []);
  const { data: summary } = useQuery(async () => (patient ? getPatientSummary(patient.id) : null), [patient?.id]);
  const activeReservations = summary?.activeReservations ?? 0;
  const replies = summary?.replies ?? 0;

  const openMedicine = (id: string) => router.push({ pathname: '/patient/medicine/[id]', params: { id } });

  return (
    <>
      {/* Native search field in the header, under the large title (iOS) / in the toolbar (Android). */}
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Brufen, Ventolin, Euthyrox…',
            hideWhenScrolling: false,
            placement: 'stacked',
            autoCapitalize: 'none',
            onChangeText: (e) => setQuery(e.nativeEvent.text),
            onCancelButtonPress: () => setQuery(''),
          },
        }}
      />
      <Screen>
        <Eyebrow>{patient ? `${greeting()}, ${firstName(patient.name)}` : greeting()}</Eyebrow>

        {Platform.OS === 'web' ? (
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Kërko barin"
            placeholderTextColor={c.grey}
            style={st.webSearch}
          />
        ) : null}

        {query.trim() ? (
          !results ? null : results.length ? (
            results.map((m) => {
              const n = m.pharmacyCount;
              return (
                <MedLabel
                  key={m.id}
                  name={m.name}
                  strength={m.strength}
                  form={m.form}
                  rx={m.rx}
                  stripe={n ? c.green : c.grey}
                  right={n ? <Stamp label={`E kanë ${n}`} /> : <Stamp label="Askush" color={c.grey} />}
                  onPress={() => openMedicine(m.id)}
                />
              );
            })
          ) : (
            <Empty title={`Nuk e gjetëm "${query.trim()}"`} text="Provo emrin gjenerik ose shkruaje ndryshe." />
          )
        ) : (
          <>
            {activeReservations || replies ? (
              <Card onPress={() => router.navigate('/patient/mine')} style={st.alert}>
                <Icon ios="bell.fill" md="notifications" color={fixed.onAmber} />
                <Text style={st.alertText}>
                  {[
                    activeReservations ? `${activeReservations} rezervim aktiv` : null,
                    replies ? `${replies} barnatore të thanë "E kemi"` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Icon ios="chevron.right" md="chevron_right" color={fixed.onAmber} size={18} />
              </Card>
            ) : null}

            <Eyebrow>Të kërkuara shpesh</Eyebrow>
            <View style={st.chips}>
              {POPULAR.map((id) => {
                const m = medicines.find((x) => x.id === id);
                return m ? <Chip key={id} label={m.name} onPress={() => openMedicine(id)} /> : null;
              })}
            </View>

            <View style={st.tiles}>
              <Card onPress={() => router.navigate('/patient/doctors')} style={[st.tile, { backgroundColor: c.blue }]}>
                <Icon ios="stethoscope" md="stethoscope" color={fixed.white} size={28} />
                <Text style={[st.tileTitle, { color: fixed.white }]}>Gjej mjek</Text>
                <Text style={[st.tileText, { color: fixed.white }]}>Cakto termin afër teje</Text>
              </Card>
              <Card onPress={() => router.navigate('/patient/mine')} style={[st.tile, { backgroundColor: c.ink }]}>
                <Icon ios="tray.full.fill" md="inventory_2" color={c.paper} size={28} />
                <Text style={[st.tileTitle, { color: c.paper }]}>Të miat</Text>
                <Text style={[st.tileText, { color: c.paper }]}>Rezervime, kërkesa, termine</Text>
              </Card>
            </View>

            <LocationNote />

            <SectionTitle>Kujdestare tani</SectionTitle>
            {onDuty.map((p) => (
              <Card
                key={p.id}
                style={{ gap: 6 }}
                onLongPress={() =>
                  showActions(p.name, [
                    { label: 'Telefono', onPress: () => call(p.phone) },
                    { label: 'Udhëzime', onPress: () => directions(p.name, p.address) },
                  ])
                }
                accessibilityLabel={`${p.name}, ${km(distanceKm(coords, p))}`}
                footer={<PharmacyActions pharmacy={p} />}>
                <View style={st.rowBetween}>
                  <Text style={st.phName}>{p.name}</Text>
                  <Text style={st.km}>{km(distanceKm(coords, p))}</Text>
                </View>
                <Muted>
                  {p.address} · {p.hours}
                </Muted>
                <Pill label="KUJDESTARE" color={c.green} bg={c.greenSoft} />
              </Card>
            ))}
          </>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    webSearch: {
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderColor: c.ink,
      borderRadius: 14,
      paddingHorizontal: 14,
      minHeight: 52,
      fontFamily: f.body,
      fontSize: 18,
      color: c.ink,
    },
    alert: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.amber, borderColor: c.amber },
    alertText: { flex: 1, fontFamily: f.bodyBold, fontSize: 15, color: fixed.onAmber },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tiles: { flexDirection: 'row', gap: 12, marginTop: 6 },
    tile: { flex: 1, borderWidth: 0, gap: 4, minHeight: 128, justifyContent: 'flex-end' },
    tileTitle: { fontFamily: f.display, fontSize: 22, textTransform: 'uppercase', marginTop: 8 },
    tileText: { fontFamily: f.body, fontSize: 14, opacity: 0.85 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    phName: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink, flex: 1 },
    km: { fontFamily: f.bodyBold, fontSize: 15, color: c.muted },
  }),
);
