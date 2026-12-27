import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { useAccountScreen } from '@/auth/gate';
import { MedicinePack } from '@/components/MedicinePack';
import { SaveButton } from '@/components/SaveButton';
import { SheetFrame } from '@/components/SheetFrame';
import { Button, Divider, Empty, ErrorState, formLabel, Icon, Muted, Pill, SheetBody, Skeleton, StockPill, Title } from '@/components/ui';
import { getMedicine, pharmaciesWithMedicine, rxStatus, setSavedMedicine, type Medicine } from '@/data/api';
import { km } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { makeStyles, sys, touch, type, useColors } from '@/theme';

const RX_PILL = { yes: 'Me recetë', no: 'Pa recetë', unknown: 'Pyet farmacistin' };

export const DISCLAIMER = 'Informacion i përgjithshëm. Lexo fletëudhëzuesin dhe pyet mjekun ose farmacistin.';

/** The sheet with everything we know about one medicine. `from=medicine` means it was opened from that medicine's own page. */
export default function MedicineInfoSheet() {
  const { id, from, save } = useLocalSearchParams<{ id: string; from?: string; save?: string }>();
  const body = <InfoBody key={id} id={id} fromPage={from === 'medicine'} saveOnOpen={save === '1'} />;
  return <SheetFrame>{Platform.OS === 'web' ? body : <ScrollView>{body}</ScrollView>}</SheetFrame>;
}

function dismiss() {
  if (router.canGoBack()) router.back();
  else router.replace('/patient');
}

const hostOf = (url: string) => /^https?:\/\/([^/]+)/i.exec(url)?.[1]?.replace(/^www\./, '') ?? url;

const MONTHS = ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'];

/** The official list says when it was published in its own address: ".../uploads/2026/12/...". */
function sourceName(url: string) {
  const listed = /^https:\/\/msh\.rks-gov\.net\/wp-content\/uploads\/(\d{4})\/(\d{2})\//.exec(url);
  return listed ? `Ministria e Shëndetësisë, lista zyrtare, ${MONTHS[Number(listed[2]) - 1]} ${listed[1]}` : hostOf(url);
}

function InfoBody({ id, fromPage, saveOnOpen }: { id: string; fromPage: boolean; saveOnOpen: boolean }) {
  const c = useColors();
  const st = useStyles();
  const patient = usePatient();
  const saved = useSavedMedicines();
  // A guest who tapped Ruaj signs in and lands back here with `save=1`: the medicine is saved once, now.
  const pendingSave = useRef(saveOnOpen);
  const alreadySaved = saved.ids.has(id);
  useEffect(() => {
    if (!pendingSave.current || !patient || !saved.loaded) return;
    pendingSave.current = false;
    router.setParams({ save: undefined });
    if (!alreadySaved) void setSavedMedicine(id, true).catch(() => {});
  }, [patient, saved.loaded, alreadySaved, id]);
  const { coords } = useLocation();
  const openAccountScreen = useAccountScreen();
  const query = useQuery(async () => {
    const [medicine, found] = await Promise.all([getMedicine(id), pharmaciesWithMedicine(id)]);
    return { medicine, found };
  }, [id]);
  const med = query.data?.medicine;
  const nearby = sortByDistance(query.data?.found ?? [], coords, (item) => item.pharmacy);

  const reserve = (pharmacyId: string) =>
    openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: id, pharmacyId } });
  const openPage = () => {
    if (fromPage) dismiss();
    else router.replace({ pathname: '/patient/medicine/[id]', params: { id } });
  };

  return (
    <SheetBody>
      {query.error && !query.data ? (
        <ErrorState onRetry={query.refresh} />
      ) : !query.data ? (
        <Skeleton />
      ) : !med ? (
        <Empty title="Bari nuk u gjet" text="Kthehu te kërkimi për të gjetur një bar." />
      ) : (
        <>
          <View style={st.hero}>
            <MedicinePack name={med.name} strength={med.strength} form={med.form} rx={rxStatus(med) === 'yes'}
              imageUrl={med.imageUrl} />
          </View>
          <View style={st.heading}>
            <Title style={st.title}>{med.name} {med.strength}</Title>
            <View style={st.pills}>
              <Pill label={RX_PILL[rxStatus(med)]}
                color={rxStatus(med) === 'yes' ? c.amberText : c.muted}
                bg={rxStatus(med) === 'yes' ? c.amberSoft : c.card2} />
            </View>
          </View>

          <Facts med={med} />
          {med.purpose ? <Section title="Për çfarë shërben" text={med.purpose} /> : null}
          {med.storage ? <Section title="Si ruhet" text={med.storage} /> : null}
          {!med.purpose && !med.manufacturer && !med.storage && !med.substances ? (
            <Muted>Të dhënat zyrtare për këtë bar nuk janë shtuar ende. Lexo fletëudhëzuesin në kuti.</Muted>
          ) : null}
          {med.leafletUrl ? (
            <LinkRow label="Fletëudhëzuesi zyrtar" url={med.leafletUrl} />
          ) : null}
          {med.sourceUrl ? (
            <Muted>Burimi: {sourceName(med.sourceUrl)}. Paketa që merr mund të vijë nga prodhues tjetër: shiko kutinë.</Muted>
          ) : null}

          <Divider />
          <View style={st.whereRow}>
            <Text style={st.sectionTitle} maxFontSizeMultiplier={1.4}>Ku ta gjej</Text>
            <Pressable accessibilityRole="button" onPress={openPage} style={st.more}>
              <Text style={st.moreText} maxFontSizeMultiplier={1.4}>Hap faqen e barit</Text>
            </Pressable>
          </View>
          {nearby.length ? (
            nearby.slice(0, 3).map((item) => (
              <View key={item.pharmacy.id} style={st.pharmacy}>
                <View style={st.pharmacyText}>
                  <Text style={st.pharmacyName} maxFontSizeMultiplier={1.4}>{item.pharmacy.name}</Text>
                  <Muted>{km(distanceKm(coords, item.pharmacy))}</Muted>
                </View>
                <StockPill qty={item.qty} />
              </View>
            ))
          ) : (
            <Muted>Asnjë barnatore afër nuk e ka në sistem. Mund t&apos;i pyesësh nga faqja e barit.</Muted>
          )}

          <View style={st.buttons}>
            <Button label={nearby.length ? `Rezervo te ${nearby[0].pharmacy.name}` : 'Pyet barnatoret afër'} variant="green"
              onPress={nearby.length ? () => reserve(nearby[0].pharmacy.id) : openPage} />
            <SaveButton medId={id} name={med.name} saved={alreadySaved} variant="button" />
          </View>
          <Muted style={st.disclaimer}>{DISCLAIMER}</Muted>
        </>
      )}
      <Button label="Mbyll" variant="link" small onPress={dismiss} />
    </SheetBody>
  );
}

function Facts({ med }: { med: Medicine }) {
  const st = useStyles();
  const rows: [string, string | undefined][] = [
    ['Lënda vepruese', med.substances?.join(' + ')],
    ['Forma dhe paketimi', formLabel(med.form)],
    ['Prodhuesi', med.manufacturer],
    ['Vendi', med.country],
    ['Recetë', { yes: 'Vetëm me recetë', no: 'Pa recetë', unknown: 'Pyet farmacistin' }[rxStatus(med)]],
  ];
  const shown = rows.filter((row): row is [string, string] => !!row[1]);
  return (
    <View style={st.facts}>
      {shown.map(([label, value], index) => (
        <View key={label} style={[st.fact, index > 0 && st.factLine]}>
          <Text style={st.factLabel} maxFontSizeMultiplier={1.4}>{label}</Text>
          <Text style={st.factValue} maxFontSizeMultiplier={1.4}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function Section({ title, text }: { title: string; text: string }) {
  const st = useStyles();
  return (
    <View style={st.section}>
      <Text style={st.sectionTitle} maxFontSizeMultiplier={1.4}>{title}</Text>
      <Text style={st.sectionText} maxFontSizeMultiplier={1.4}>{text}</Text>
    </View>
  );
}

function LinkRow({ label, url }: { label: string; url: string }) {
  const c = useColors();
  const st = useStyles();
  const [failed, setFailed] = useState(false);
  return (
    <View>
      <Pressable accessibilityRole="link" onPress={() => {
        setFailed(false);
        WebBrowser.openBrowserAsync(url).catch(() => setFailed(true));
      }} style={st.link}>
        <Icon ios="doc.text" md="description" color={c.greenText} size={20} />
        <Text style={st.linkText} maxFontSizeMultiplier={1.4}>{label}</Text>
      </Pressable>
      {failed ? <Muted>Lidhja nuk u hap. Provo përsëri.</Muted> : null}
    </View>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 4 },
  heading: { gap: 8 },
  title: { fontSize: 24, lineHeight: 30 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  facts: { backgroundColor: c.card2, borderColor: c.line, borderWidth: 1, borderRadius: 16, borderCurve: 'continuous', paddingHorizontal: 14 },
  fact: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, paddingVertical: 10 },
  factLine: { borderTopWidth: 1, borderTopColor: c.line },
  factLabel: { ...type.meta, color: c.muted },
  factValue: { ...type.meta, ...sys.bold, color: c.ink, flexShrink: 1, textAlign: 'right' },
  section: { gap: 4 },
  sectionTitle: { ...type.body, ...sys.bold, color: c.ink },
  sectionText: { ...type.body, color: c.ink },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touch.min },
  linkText: { ...type.body, ...sys.bold, color: c.greenText, textDecorationLine: 'underline' },
  whereRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  more: { minHeight: touch.min, justifyContent: 'center' },
  moreText: { ...type.meta, ...sys.bold, color: c.greenText },
  pharmacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pharmacyText: { flexShrink: 1 },
  pharmacyName: { ...type.body, ...sys.bold, color: c.ink },
  buttons: { gap: 10, marginTop: 4 },
  disclaimer: { textAlign: 'center' },
}));
