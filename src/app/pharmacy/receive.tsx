import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { QuantityPad } from '@/components/pharmacy/quantity';
import { boxes, medicineTitle, PharmacyMedicine, usePharmacyWork, useStockLine } from '@/components/PharmacyActions';
import { Scanner } from '@/components/Scanner';
import {
  Body, Button, EmptyState, ErrorState, FormIcon, formLabel, Group, LoadingRows, Notice, Row, Screen, SearchField, Section, StatusText, Title,
} from '@/components/ui';
import { getStock, type Medicine } from '@/data/api';
import { useQuery } from '@/lib/useApi';

/** Browsers get no camera here: the scanner shows a field for the number instead, so it doesn't open by itself. */
const CAMERA = Platform.OS !== 'web';

type Received = { id: number; medicine: Medicine; amount: number; total: number; unsaved?: boolean };
type Step =
  | { kind: 'start' }
  /** The barcode is new: the pharmacist says once which medicine it is. */
  | { kind: 'which'; barcode: string }
  | { kind: 'amount'; medicine: Medicine; scanned: boolean; barcode?: string };

/**
 * "Pranim": scan, type how many, save, and the camera is ready for the next pack. Boxes are added to what the server has,
 * so a colleague who sells or receives at the same time is never overwritten.
 */
export default function Receive() {
  const { findBarcode } = usePharmacyWork();
  const [step, setStep] = useState<Step>({ kind: 'start' });
  const [scanning, setScanning] = useState(CAMERA);
  const [received, setReceived] = useState<Received[]>([]);
  const nextId = useRef(0);
  const last = received[0];

  const onScan = async (barcode: string) => {
    const medicine = await findBarcode(barcode);
    setStep(medicine ? { kind: 'amount', medicine, scanned: true } : { kind: 'which', barcode });
    setScanning(false);
  };
  const restart = () => setStep({ kind: 'start' });

  return (
    <Screen avoidKeyboard>
      {scanning ? (
        <Scanner mode="barcode" onScan={onScan} onClose={() => setScanning(false)}
          done={last ? `U shtuan ${boxes(last.amount)} ${last.medicine.name}` : undefined} />
      ) : null}
      {step.kind === 'amount' ? (
        <AmountForm key={step.medicine.id} medicine={step.medicine} barcode={step.barcode} onCancel={restart}
          onSaved={(entry) => {
            setReceived((rows) => [{ ...entry, id: ++nextId.current }, ...rows]);
            restart();
            if (step.scanned && CAMERA) setScanning(true);
          }} />
      ) : step.kind === 'which' ? (
        <>
          <Title>Cili bar është ky?</Title>
          <Body>{`Barkodi ${step.barcode} është i ri. Gjeje barin një herë, herën tjetër njihet vetë.`}</Body>
          <MedicineSearch autoFocus onPick={(medicine) => setStep({ kind: 'amount', medicine, scanned: true, barcode: step.barcode })} />
          <Button label="Anulo" variant="tonal" onPress={restart} />
        </>
      ) : (
        <>
          <Button label={CAMERA ? 'Skano barkodin' : 'Shkruaj barkodin'} variant="green" icon={{ ios: 'barcode.viewfinder', md: 'barcode_scanner' }}
            onPress={() => setScanning(true)} />
          <MedicineSearch onPick={(medicine) => setStep({ kind: 'amount', medicine, scanned: false })} />
          {received.length ? (
            <Section title="Pranuar tani">
              <Group>
                {received.map((entry) => (
                  <ReceivedRow key={entry.id} entry={entry} onUndone={() => setReceived((rows) => rows.filter((row) => row.id !== entry.id))} />
                ))}
              </Group>
            </Section>
          ) : <Body>Kutitë u shtohen atyre që ke. Pas ruajtjes vazhdon me barin tjetër.</Body>}
        </>
      )}
    </Screen>
  );
}

function AmountForm({ medicine, barcode, onSaved, onCancel }: {
  medicine: Medicine; barcode?: string; onSaved: (entry: Omit<Received, 'id'>) => void; onCancel: () => void;
}) {
  const { receiveStock, learnBarcode } = usePharmacyWork();
  const line = useStockLine(medicine);
  const [typed, setTyped] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();
  const amount = typed ?? 0;

  const save = async () => {
    if (saving || !amount) return;
    setSaving(true);
    setFailure(undefined);
    const result = await receiveStock(medicine, amount);
    if (!result.ok) {
      setSaving(false);
      setFailure(result.message);
      return;
    }
    // The boxes are in. Whether the barcode was kept is only worth a line in the list.
    const kept = !barcode || await learnBarcode(medicine, barcode);
    onSaved({ medicine, amount, total: result.qty, unsaved: !kept });
  };

  return (
    <>
      <PharmacyMedicine medicine={medicine} note={`Tani ${boxes(line?.qty ?? 0)}`} />
      {barcode ? <Body>{`Barkodi ${barcode} do të ruhet për këtë bar.`}</Body> : null}
      <View style={{ flexGrow: 1 }} />
      <QuantityPad typed={typed} quick disabled={saving} onChange={(next) => { setTyped(next); setFailure(undefined); }} />
      {failure ? <Notice tone="error" text={failure} /> : null}
      <Button label={amount ? `Shto ${boxes(amount)}` : 'Shkruaj sa kuti erdhën'} variant="green" busy={saving} disabled={!amount} onPress={() => void save()} />
      <Button label="Anulo" variant="tonal" disabled={saving} onPress={onCancel} />
    </>
  );
}

function ReceivedRow({ entry: { medicine, amount, total, unsaved }, onUndone }: { entry: Received; onUndone: () => void }) {
  const { receiveStock } = usePharmacyWork();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const undo = async () => {
    setBusy(true);
    setFailure(undefined);
    const result = await receiveStock(medicine, -amount);
    if (result.ok) return onUndone();
    setBusy(false);
    setFailure(result.message);
  };
  return (
    <Row leading={<FormIcon form={medicine.form} />} title={medicineTitle(medicine)}
      meta={[`Gjithsej ${boxes(total)}`, unsaved ? 'Barkodin e mban mend vetëm ky telefon' : undefined]}
      status={<StatusText tone="ok" label={`+${boxes(amount)}`} icon={null} />}
      action={<Button label="Hiqe" accessibilityLabel={`Hiqe pranimin e ${medicineTitle(medicine)}`} variant="soft" tone="neutral" size="small" busy={busy} onPress={() => void undo()} />}
      footer={failure ? <Notice tone="error" text={failure} /> : undefined} />
  );
}

/** Any medicine of the catalogue by name, also one this pharmacy never had. */
function MedicineSearch({ autoFocus, onPick }: { autoFocus?: boolean; onPick: (medicine: Medicine) => void }) {
  const { phId } = usePharmacyWork();
  const [query, setQuery] = useState('');
  const term = query.trim();
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const search = useQuery(async () => ({ term: asked, lines: asked ? await getStock(phId, asked) : [] }), [phId, asked]);
  // Results of an earlier word are never shown under the new one.
  const lines = search.data?.term === term ? search.data.lines : undefined;
  return (
    <View style={{ gap: 4 }}>
      <SearchField value={query} onChangeText={setQuery} label={autoFocus ? 'Emri i barit' : 'Ose kërko me emër'} autoFocus={autoFocus} autoCapitalize="none" />
      {!term ? null : lines?.length ? (
        <Group>
          {lines.slice(0, 20).map(({ medicine, qty }) => (
            <Row key={medicine.id} leading={<FormIcon form={medicine.form} />} title={medicineTitle(medicine)} meta={formLabel(medicine.form)}
              trailing={boxes(qty)} onPress={() => onPick(medicine)} />
          ))}
        </Group>
      ) : lines ? <EmptyState title={`"${term}" nuk u gjet`} text="Provo vetëm fillimin e emrit. Barnat që mungojnë në katalog i shton admini." />
        : search.error ? <ErrorState onRetry={() => void search.retry()} /> : <LoadingRows count={3} leading="thumb" />}
    </View>
  );
}
