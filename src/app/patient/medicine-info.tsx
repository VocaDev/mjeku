import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { MedicinePack } from '@/components/MedicinePack';
import { SaveButton } from '@/components/SaveButton';
import { SheetFrame } from '@/components/SheetFrame';
import {
  Body, Button, EmptyState, ErrorState, Footnote, formLabel, Group, LoadingRows, Meta, Notice, Row, rxLabel, Section, SheetBody,
  StatusText, Title, ValueRow,
} from '@/components/ui';
import { getMedicine, rxStatus, setSavedMedicine, type Medicine } from '@/data/api';
import { useSavedMedicines } from '@/lib/saved';
import { useQuery } from '@/lib/useApi';
import { space } from '@/theme';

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
  const patient = usePatient();
  const saved = useSavedMedicines();
  // A guest who tapped Ruaj signs in and lands back here with `save=1`: the medicine is saved once, now.
  const pendingSave = useRef(saveOnOpen);
  const alreadySaved = saved.ids.has(id);
  useEffect(() => {
    if (!pendingSave.current || !patient || !saved.loaded) return;
    pendingSave.current = false;
    if (!alreadySaved) void setSavedMedicine(id, true).catch(() => {});
  }, [patient, saved.loaded, alreadySaved, id]);
  const { data: medicine, failure, retry } = useQuery(() => getMedicine(id), [id]);

  const close = <Button label="Mbyll" variant="text" tone="neutral" onPress={dismiss} />;
  if (!medicine) {
    return (
      <SheetBody>
        {medicine === null ? <EmptyState title="Bari nuk u gjet" text="Mund të jetë hequr nga lista. Kërkoje me emër." />
          : failure ? <ErrorState text={failure.message} onRetry={() => void retry()} /> : <LoadingRows />}
        {close}
      </SheetBody>
    );
  }
  const { purpose, storage, leafletUrl, sourceUrl, substances, manufacturer } = medicine;
  return (
    <SheetBody>
      <View style={styles.head}>
        <View style={styles.words}>
          <Title>{medicine.name}</Title>
          <Body>{[medicine.strength, formLabel(medicine.form).toLowerCase()].filter(Boolean).join(', ')}</Body>
          <Meta>{rxStatus(medicine) === 'yes' ? 'Vetëm me recetë' : rxLabel(medicine)}</Meta>
        </View>
        <MedicinePack name={medicine.name} strength={medicine.strength} form={medicine.form} imageUrl={medicine.imageUrl} width={104} />
      </View>
      {saveOnOpen && alreadySaved ? <StatusText tone="ok" label="U ruajt. E gjen te “Të miat”." /> : null}

      {purpose ? <Section title="Për çfarë shërben"><Body>{purpose}</Body></Section> : null}
      {storage ? <Section title="Si ruhet"><Body>{storage}</Body></Section> : null}
      <Facts medicine={medicine} />
      {!purpose && !manufacturer && !storage && !substances ? (
        <Meta>Të dhënat zyrtare për këtë bar nuk janë shtuar ende. Lexo fletëudhëzuesin në kuti.</Meta>
      ) : null}
      {leafletUrl ? <Leaflet url={leafletUrl} /> : null}
      <Footnote>
        {sourceUrl ? `Burimi: ${sourceName(sourceUrl)}. Paketa që merr mund të vijë nga prodhues tjetër: shiko kutinë. ` : ''}{DISCLAIMER}
      </Footnote>

      <View style={styles.actions}>
        {fromPage ? null : (
          <Button label="Ku e gjej" variant="green" onPress={() => router.replace({ pathname: '/patient/medicine/[id]', params: { id } })} />
        )}
        {fromPage || saveOnOpen || !saved.loaded ? null : <SaveButton medId={id} name={medicine.name} saved={alreadySaved} />}
        {close}
      </View>
    </SheetBody>
  );
}

function Facts({ medicine }: { medicine: Medicine }) {
  const facts: [string, string | undefined][] = [
    ['Lënda vepruese', medicine.substances?.join(' + ')],
    ['Prodhuesi', medicine.manufacturer],
    ['Vendi', medicine.country],
  ];
  return <Group>{facts.map(([label, value]) => (value ? <ValueRow key={label} label={label} value={value} /> : null))}</Group>;
}

function Leaflet({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <Group>
        <Row title="Fletëudhëzuesi zyrtar" meta={hostOf(url)} chevron accessibilityRole="link" onPress={() => {
          setFailed(false);
          WebBrowser.openBrowserAsync(url).catch(() => setFailed(true));
        }} />
      </Group>
      {failed ? <Notice tone="error" text="Fletëudhëzuesi nuk u hap. Provo përsëri." /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  words: { flex: 1 },
  actions: { gap: space[8], marginTop: space[8] },
});
