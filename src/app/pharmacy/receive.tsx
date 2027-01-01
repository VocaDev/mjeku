import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { QuantityPad } from '@/components/pharmacy/quantity';
import { boxes, medicineTitle, PharmacyMedicine, usePharmacyWork, useStockLine, type StockUnsure } from '@/components/PharmacyActions';
import { Scanner } from '@/components/Scanner';
import {
  Body, Button, EmptyState, ErrorState, FormIcon, formLabel, Group, LoadingRows, Notice, Row, Screen, SearchField, Section, StatusText, Title,
} from '@/components/ui';
import { getStock, type Medicine } from '@/data/api';
import { useQuery } from '@/lib/useApi';

/** Browsers get no camera here: the scanner shows a field for the number instead, so it doesn't open by itself. */
const CAMERA = Platform.OS !== 'web';

type Received = { id: number; medicine: Medicine; amount: number; total: number };
type Step =
  | { kind: 'start' }
  /** The barcode is not in the catalogue: the pharmacist says which medicine it is. */
  | { kind: 'which'; barcode: string }
  /** `barcode` is what was scanned, `isNew` when the catalogue doesn't have it. */
  | { kind: 'amount'; medicine: Medicine; barcode?: string; isNew?: boolean };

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
  const justAdded = useRef<{ barcode: string; at: number }>(undefined);

  const onScan = async (barcode: string) => {
    // The pack that was just counted is often still in front of the camera.
    if (justAdded.current?.barcode === barcode && Date.now() - justAdded.current.at < 2500) return 'Kjo paketë sapo u shtua. Skano tjetrën.';
    const medicine = await findBarcode(barcode);
    setStep(medicine ? { kind: 'amount', medicine, barcode } : { kind: 'which', barcode });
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
        <AmountForm key={step.medicine.id} medicine={step.medicine} newBarcode={step.isNew ? step.barcode : undefined} onCancel={restart}
          onSaved={(entry) => {
            setReceived((rows) => [{ ...entry, id: ++nextId.current }, ...rows]);
            restart();
            if (!step.barcode || !CAMERA) return;
            justAdded.current = { barcode: step.barcode, at: Date.now() };
            setScanning(true);
          }} />
      ) : step.kind === 'which' ? (
        <>
          <Title>Cili bar është ky?</Title>
          <Body>{`Barkodi ${step.barcode} nuk është në katalog. Gjeje barin me emër.`}</Body>
          <MedicineSearch autoFocus onPick={(medicine) => setStep({ kind: 'amount', medicine, barcode: step.barcode, isNew: true })} />
          <Button label="Anulo" variant="tonal" onPress={restart} />
        </>
      ) : (
        <>
          <Button label={CAMERA ? 'Skano barkodin' : 'Shkruaj barkodin'} variant="green" icon={{ ios: 'barcode.viewfinder', md: 'barcode_scanner' }}
            onPress={() => setScanning(true)} />
          <MedicineSearch onPick={(medicine) => setStep({ kind: 'amount', medicine })} />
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

function AmountForm({ medicine, newBarcode, onSaved, onCancel }: {
  medicine: Medicine; newBarcode?: string; onSaved: (entry: Omit<Received, 'id'>) => void; onCancel: () => void;
}) {
  const { receiveStock, checkStock, learnBarcode } = usePharmacyWork();
  const line = useStockLine(medicine);
  const [typed, setTyped] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [unsure, setUnsure] = useState<StockUnsure>();
  const amount = typed ?? 0;
  const unread = !!unsure && unsure.qty === undefined;
  /** The stock grew by exactly this much, so going on is the likely answer and adding again the wrong one. */
  const isIn = unsure?.qty !== undefined && unsure.before !== undefined && unsure.qty === unsure.before + amount;

  const done = (total: number) => {
    if (newBarcode) learnBarcode(medicine, newBarcode);
    onSaved({ medicine, amount, total });
  };

  const save = async () => {
    if (saving || !amount) return;
    setSaving(true);
    setFailure(undefined);
    const result = await (unread ? checkStock(medicine) : receiveStock(medicine, amount));
    if (!result.ok) {
      setSaving(false);
      setFailure(result.message);
      setUnsure(result.unsure);
      return;
    }
    done(result.qty);
  };

  return (
    <>
      <PharmacyMedicine medicine={medicine} note={`Tani ${boxes(line?.qty ?? 0)}`} />
      {newBarcode ? <Body>{`Barkodi ${newBarcode} njihet në këtë telefon derisa ta mbyllësh aplikacionin. Në katalog e shton admini.`}</Body> : null}
      <View style={{ flexGrow: 1 }} />
      <QuantityPad typed={typed} quick disabled={saving} onChange={(next) => {
        setTyped(next);
        if (unread) return;
        setFailure(undefined);
        setUnsure(undefined);
      }} />
      {failure ? <Notice tone="error" text={failure} /> : null}
      {unsure?.qty !== undefined ? (
        <Button label="Janë shtuar, vazhdo" variant={isIn ? 'green' : 'tonal'} disabled={saving} onPress={() => done(unsure.qty ?? 0)} />
      ) : null}
      <Button label={unread ? 'Kontrollo stokun' : !amount ? 'Shkruaj sa kuti erdhën' : `Shto ${unsure ? 'përsëri ' : ''}${boxes(amount)}`}
        variant={isIn ? 'tonal' : 'green'} busy={saving} disabled={!amount} onPress={() => void save()} />
      <Button label="Anulo" variant="tonal" disabled={saving} onPress={onCancel} />
    </>
  );
}

function ReceivedRow({ entry: { medicine, amount, total }, onUndone }: { entry: Received; onUndone: () => void }) {
  const { receiveStock, checkStock } = usePharmacyWork();
  // What the shelf holds now: the same medicine can be received twice, or taken back.
  const line = useStockLine(medicine);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [unsure, setUnsure] = useState<StockUnsure>();
  const unread = !!unsure && unsure.qty === undefined;
  const undo = async () => {
    setBusy(true);
    setFailure(undefined);
    const result = await (unread ? checkStock(medicine) : receiveStock(medicine, -amount));
    if (result.ok) return onUndone();
    setBusy(false);
    setFailure(result.message);
    setUnsure(result.unsure);
  };
  return (
    <Row leading={<FormIcon form={medicine.form} />} title={medicineTitle(medicine)}
      meta={`Tani ${boxes(line?.qty ?? total)}`}
      status={<StatusText tone="ok" label={`+${boxes(amount)}`} icon={null} />}
      action={<Button label={unread ? 'Kontrollo' : 'Hiqe'} accessibilityLabel={`${unread ? 'Kontrollo stokun e' : 'Hiqe pranimin e'} ${medicineTitle(medicine)}`} variant="soft" tone="neutral" size="small" busy={busy} onPress={() => void undo()} />}
      footer={failure ? (
        <Notice tone="error" text={failure} {...(unsure?.qty !== undefined ? { actionLabel: 'Janë hequr, mbylle', onAction: onUndone } : {})} />
      ) : undefined} />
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
      <SearchField value={query} onChangeText={setQuery} label={autoFocus ? 'Emri i barit' : 'Ose kërko me emër'} shortLabel="Emri i barit" autoFocus={autoFocus} autoCapitalize="none" />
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
