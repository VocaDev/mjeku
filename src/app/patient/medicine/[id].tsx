// "Ku e gjej këtë bar?": the nearest open pharmacy that has it in the block, the others as rows. When nobody has it, the
// next step is to ask them all.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { openLogin, useAccountScreen } from '@/auth/gate';
import { LocationNote } from '@/components/LocationNote';
import { MedicinePack } from '@/components/MedicinePack';
import { Offline, PageHeader, stockWords, StockWords } from '@/components/patient/parts';
import { pharmacyLine, pharmacyNow } from '@/components/patient/words';
import { MyMedicine } from '@/components/SavedMedicines';
import {
  Body, Button, ButtonPair, distanceLabel, EmptyState, ErrorState, formLabel, Group, HeaderAction, LoadingRows, Meta, Notice,
  NowBlock, Row, rxLabel, Screen, Section, StatusText, Title, TITLE, useWordFit,
} from '@/components/ui';
import {
  broadcastRequest, closeRequest, getMedicine, getPharmacy, listPatientRequests, pharmaciesWithMedicine, rxStatus,
  type Medicine, type PharmacyAvailability,
} from '@/data/api';
import { shortName, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm, sortByDistance, type Coords } from '@/lib/location';
import { useMutation, useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { space } from '@/theme';

const home = () => router.replace('/patient');
const openPharmacy = (id: string) => router.push({ pathname: '/patient/pharmacy/[id]', params: { id } });

export default function MedicineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MedicinePage key={id} id={id} />;
}

function MedicinePage({ id }: { id: string }) {
  const patientId = usePatient()?.id;
  const openAccountScreen = useAccountScreen();
  const { coords } = useLocation();
  const now = useNow();
  const places = useQuery(async () => {
    const [medicine, found] = await Promise.all([getMedicine(id), pharmaciesWithMedicine(id)]);
    return { medicine, found };
  }, [id]);
  const question = useQuery(() => openQuestion(patientId, id), [patientId, id]);
  const { refreshing, onRefresh } = useRefresh(() => Promise.all([places.refresh(), question.refresh()]));

  const medicine = places.data?.medicine;
  const all = sortByDistance(places.data?.found ?? [], coords, (line) => line.pharmacy);
  const open = all.filter((line) => pharmacyNow(line.pharmacy, now).open);
  const closed = all.filter((line) => !open.includes(line));
  const [nearest, ...others] = open;
  const asked = patientId ? question.data : null;

  const reserve = (pharmacyId: string) => openAccountScreen('reserve', { pathname: '/patient/reserve', params: { medId: id, pharmacyId } });

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <PageHeader right={all.length ? (
        <HeaderAction icon={{ ios: 'map', md: 'map' }} label="Harta" onPress={() => router.push({ pathname: '/patient/medicine/map', params: { medId: id } })} />
      ) : undefined} />
      {!places.data ? (
        places.failure ? <ErrorState text={places.failure.message} onRetry={onRefresh} busy={refreshing} /> : <LoadingRows />
      ) : !medicine ? (
        <EmptyState title="Bari nuk u gjet" text="Mund të jetë hequr nga lista. Kërkoje me emër." actionLabel="Kërko një bar" onAction={home} />
      ) : (
        <>
          <Offline failed={!!places.failure} onRetry={onRefresh} />
          <Heading medicine={medicine} />
          {nearest ? (
            <>
              <Nearest line={nearest} coords={coords} now={now} skipped={all[0] !== nearest} onReserve={() => reserve(nearest.pharmacy.id)} />
              <Group style={styles.underBlock}>
                <Row title="Adresa, orari dhe telefoni" meta={nearest.pharmacy.name} chevron onPress={() => openPharmacy(nearest.pharmacy.id)} />
              </Group>
            </>
          ) : asked === undefined && patientId && !question.failure ? <LoadingRows count={1} /> : asked ? null : (
            <AskBlock medicine={medicine} closed={closed} now={now} />
          )}
          {asked ? <Question asked={asked} alone={!nearest} /> : null}
          {others.length || closed.length ? (
            <Section title={!nearest ? 'E kanë, por janë mbyllur' : `Edhe ${all.length - 1} ${all.length === 2 ? 'tjetër' : 'të tjera'}`}>
              <Group>
                {[...others, ...closed].map((line) => (
                  <PharmacyLine key={line.pharmacy.id} line={line} coords={coords} now={now} onReserve={() => reserve(line.pharmacy.id)} />
                ))}
                {nearest && !asked ? <AskRow medicine={medicine} /> : null}
              </Group>
            </Section>
          ) : nearest && !asked ? <Group style={styles.askAlone}><AskRow medicine={medicine} /></Group> : null}
          {all.length ? <LocationNote /> : null}
          <MyMedicine medicine={medicine} available={open.length > 0} />
        </>
      )}
    </Screen>
  );
}

// ---------- the medicine ----------

const PACK = 104;
const PACK_SMALL = 64;

function Heading({ medicine }: { medicine: Medicine }) {
  const rx = rxStatus(medicine) === 'yes' ? 'Me recetë. Merre me vete.' : rxLabel(medicine);
  // A long name on a narrow phone, or with large text: the picture gives way first, then the letters.
  const pack = useWordFit(medicine.name, TITLE, PACK + space[12]).fits ? PACK : PACK_SMALL;
  return (
    <View style={styles.heading}>
      <View style={styles.words}>
        <Title beside={pack + space[12]}>{medicine.name}</Title>
        <Body>{[medicine.strength, formLabel(medicine.form).toLowerCase()].filter(Boolean).join(', ')}</Body>
        <Meta>{rx}</Meta>
        <Button label="Rreth barit" variant="text" size="small" style={styles.about}
          onPress={() => router.push({ pathname: '/patient/medicine-info', params: { id: medicine.id, from: 'medicine' } })} />
      </View>
      <MedicinePack name={medicine.name} strength={medicine.strength} form={medicine.form} imageUrl={medicine.imageUrl} width={pack} />
    </View>
  );
}

// ---------- the pharmacies ----------

function Nearest({ line: { pharmacy, qty, updatedAt }, coords, now, skipped, onReserve }: {
  line: PharmacyAvailability;
  coords: Coords;
  now: number;
  /** A nearer one has it too, but is closed. */
  skipped: boolean;
  onReserve: () => void;
}) {
  return (
    <NowBlock kicker={skipped ? 'Më e afërta e hapur' : 'Më e afërta që e ka'} title={pharmacy.name}
      lines={[
        pharmacyLine(pharmacy, coords, now),
        `${stockWords(qty)}${updatedAt ? `, përditësuar ${timeAgo(updatedAt)}` : ''}`,
      ]}
      action={{ label: 'Rezervo këtu', accessibilityLabel: `Rezervo te ${pharmacy.name}`, onPress: onReserve }} />
  );
}

function PharmacyLine({ line: { pharmacy, qty, updatedAt }, coords, now, onReserve }: {
  line: PharmacyAvailability;
  coords: Coords;
  now: number;
  onReserve: () => void;
}) {
  const { open, opens } = pharmacyNow(pharmacy, now);
  return (
    <Row title={pharmacy.name} onPress={() => openPharmacy(pharmacy.id)}
      meta={[open ? pharmacyLine(pharmacy, coords, now) : distanceLabel(distanceKm(coords, pharmacy)), updatedAt ? `Përditësuar ${timeAgo(updatedAt)}` : null]}
      status={<StockWords qty={qty} />}
      trailing={open ? undefined : opens}
      action={open ? (
        <Button label="Rezervo" variant="soft" size="small" accessibilityLabel={`Rezervo te ${pharmacy.name}`} onPress={onReserve} />
      ) : undefined} />
  );
}

// ---------- asking them all ----------

type Asked = { id: string; createdAt: number; answers: { name: string; pharmacyId: string; has: boolean }[] };

/** The patient's open question for this medicine, or null. */
async function openQuestion(patientId: string | undefined, medId: string): Promise<Asked | null> {
  const request = patientId && (await listPatientRequests(patientId)).find((item) => item.medId === medId);
  if (!request) return null;
  const answers = await Promise.all(Object.entries(request.answers).map(async ([pharmacyId, answer]) => ({
    pharmacyId, has: answer === 'has', name: (await getPharmacy(pharmacyId))?.name ?? 'Një barnatore',
  })));
  return { id: request.id, createdAt: request.createdAt, answers };
}

function useAsk(medicine: Medicine) {
  const patient = usePatient();
  const { run, pending, failure } = useMutation(broadcastRequest);
  const ask = async () => {
    if (!patient) {
      openLogin('request');
      return;
    }
    const sent = await run({ medId: medicine.id, patientId: patient.id, patientName: shortName(patient.name) });
    if (sent.ok) haptic.success();
    else haptic.error();
  };
  return { ask: () => void ask(), pending, failure };
}

/** Nobody can give it now. */
function AskBlock({ medicine, closed, now }: { medicine: Medicine; closed: PharmacyAvailability[]; now: number }) {
  const { ask, pending, failure } = useAsk(medicine);
  // "Hapet në 08:00" sorts before "Hapet nesër në 08:00" by the hour alone, so today's come first.
  const opens = closed.flatMap(({ pharmacy }) => pharmacyNow(pharmacy, now).opens ?? [])
    .sort((a, b) => Number(a.includes('nesër')) - Number(b.includes('nesër')) || a.slice(-5).localeCompare(b.slice(-5)))[0];
  return (
    <NowBlock title={closed.length ? 'Barnatoret që e kanë janë mbyllur' : "Asnjë barnatore s'e ka tani"}
      lines={closed.length
        ? [opens ? `E para ${opens.charAt(0).toLowerCase()}${opens.slice(1)}.` : null, 'Pyeti edhe të tjerat. Të njoftojmë kur njëra e ka.']
        : ['Shumë e kanë në raft pa e shënuar këtu. Pyeti të gjitha njëherësh. Të njoftojmë kur njëra e ka.']}
      action={{ label: 'Pyet barnatoret', busy: pending, onPress: ask }}>
      {failure ? <Notice tone="error" text={failure.message} /> : null}
    </NowBlock>
  );
}

/** Some have it, but none suits: too far, too few boxes. It explains before it sends anything. */
function AskRow({ medicine }: { medicine: Medicine }) {
  const { ask, pending, failure } = useAsk(medicine);
  const [open, setOpen] = useState(false);
  return (
    <Row title="Asnjëra s'të përshtatet?" meta="Pyeti të gjitha barnatoret afër" chevron={!open} onPress={() => setOpen(!open)}
      footer={open ? (
        <View style={styles.confirm}>
          <Meta>E marrin pyetjen të gjitha njëherësh. Të njoftojmë kur njëra thotë se e ka.</Meta>
          {failure ? <Notice tone="error" text={failure.message} /> : null}
          <ButtonPair>
            <Button label="Dërgo pyetjen" variant="tonal" busy={pending} onPress={ask} />
            <Button label="Jo tani" variant="text" tone="neutral" disabled={pending} onPress={() => setOpen(false)} />
          </ButtonPair>
        </View>
      ) : undefined} />
  );
}

/** The question is out: who has answered, and the way to stop it. */
function Question({ asked, alone }: { asked: Asked; /** No pharmacy has it yet, so this is the main thing on the page. */ alone: boolean }) {
  const { run, pending, failure } = useMutation(closeRequest);
  const yes = asked.answers.some((answer) => answer.has);
  const sent = `Dërguar ${timeAgo(asked.createdAt)}.`;
  return (
    <Section title={yes ? 'Përgjigjet' : alone ? 'Po presim përgjigje' : 'Pyetja jote'}>
      <Meta>{yes ? `${sent} Të njoftojmë edhe për të tjerat.`
        : asked.answers.length ? `${sent} Deri tani askush s'e ka. Të njoftojmë sapo njëra ta ketë.`
        : `${sent} Ende s'ka përgjigje. Mund ta mbyllësh aplikacionin: të njoftojmë sapo njëra e ka.`}</Meta>
      <Group>
        {asked.answers.map((answer) => (
          <Row key={answer.pharmacyId} title={answer.name} onPress={() => openPharmacy(answer.pharmacyId)}
            trailing={answer.has ? <StatusText tone="ok" label="E ka" /> : "S'e ka"} />
        ))}
      </Group>
      {failure ? <Notice tone="error" text={failure.message} /> : null}
      <Button label="Ndalo pyetjen" variant="text" tone="neutral" size="small" busy={pending} style={styles.stop} onPress={() => void run(asked.id)} />
    </Section>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12], marginTop: -space[8] },
  words: { flex: 1 },
  about: { alignSelf: 'flex-start' },
  confirm: { gap: space[12] },
  stop: { alignSelf: 'flex-start' },
  askAlone: { marginTop: -space[8] },
  underBlock: { marginTop: -space[8] },
});
