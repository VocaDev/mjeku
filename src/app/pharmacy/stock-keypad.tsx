import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { QuantityPad } from '@/components/pharmacy/quantity';
import { boxes, closePharmacyScreen, medicineTitle, PharmacyMedicine, usePharmacyWork, useStockLine } from '@/components/PharmacyActions';
import { SheetFrame } from '@/components/SheetFrame';
import { showToast } from '@/components/Toast';
import { Button, EmptyState, ErrorState, LoadingRows, Notice, SheetBody } from '@/components/ui';
import { getMedicine, type Medicine } from '@/data/api';
import { useQuery } from '@/lib/useApi';

/** The number counted on the shelf, typed instead of tapped. */
export default function StockKeypad() {
  const { medId } = useLocalSearchParams<{ medId?: string }>();
  const { stock } = usePharmacyWork();
  // A medicine the pharmacy has not added yet is not in its stock list: it comes from the catalogue.
  const found = useQuery(() => (medId ? getMedicine(medId) : Promise.resolve(null)), [medId]);
  const own = stock.data?.find(({ medicine }) => medicine.id === medId)?.medicine;
  const medicine = own ?? found.data;
  const close = () => closePharmacyScreen('/pharmacy/stock');
  return (
    <SheetFrame>
      <ScrollView keyboardShouldPersistTaps="handled">
        <SheetBody>
          {medicine && stock.data ? <CountForm key={medicine.id} medicine={medicine} close={close} /> : (
            <>
              {found.data === null ? <EmptyState title="Ky bar nuk u gjet" text="Kërkoje me emër te Stoku." />
                : stock.error || found.error ? <ErrorState onRetry={() => { void stock.retry(); void found.retry(); }} /> : <LoadingRows count={2} leading="thumb" />}
              <Button label="Mbyll" variant="tonal" onPress={close} />
            </>
          )}
        </SheetBody>
      </ScrollView>
    </SheetFrame>
  );
}

function CountForm({ medicine, close }: { medicine: Medicine; close: () => void }) {
  const { countStock } = usePharmacyWork();
  const line = useStockLine(medicine);
  const [typed, setTyped] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();
  const qty = line?.qty ?? 0;
  const held = line?.held ?? 0;
  const amount = typed ?? qty;
  const below = amount < held;

  const save = async () => {
    if (saving || below || amount === qty) return;
    setSaving(true);
    setFailure(undefined);
    const result = await countStock(medicine, amount);
    if (!result.ok) {
      setSaving(false);
      setFailure(result.message);
      return;
    }
    close();
    showToast({ message: `${medicineTitle(medicine)}: tani ${boxes(result.qty)}` });
  };

  return (
    <>
      <PharmacyMedicine medicine={medicine} note={`Në sistem ${boxes(qty)}${held ? `, ${held} ${held === 1 ? 'e mbajtur' : 'të mbajtura'}` : ''}`} />
      <QuantityPad typed={typed} start={qty} disabled={saving} onChange={(next) => { setTyped(next); setFailure(undefined); }} />
      {below ? <Notice tone="warn" text={`${held === 1 ? 'Një rezervim mban' : 'Rezervimet mbajnë'} ${boxes(held)}. Stoku nuk mund të jetë më i vogël.`} /> : null}
      {failure ? <Notice tone="error" text={failure} /> : null}
      <Button label={amount === qty ? 'Ruaj' : `Ruaj ${boxes(amount)}`} variant="green" busy={saving} disabled={below || amount === qty} onPress={() => void save()} />
      <Button label="Mbyll" variant="tonal" disabled={saving} onPress={close} />
    </>
  );
}
