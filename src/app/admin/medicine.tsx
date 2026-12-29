// Add a medicine to the catalogue, or change / remove one (MVP 15).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChoiceRow } from '@/components/admin/ChoiceRow';
import { Field } from '@/components/Field';
import { showToast } from '@/components/Toast';
import {
  Body, Button, EmptyState, ErrorState, Footnote, FormIcon, formLabel, Group, HeaderAction, LoadingRows, Meta, Notice,
  Screen, Section, Title,
} from '@/components/ui';
import {
  addMedicine, addMedicineBarcode, barcodeProblem, findMedicineByBarcode, getMedicine, removeMedicine, rxStatus, updateMedicine,
  wholeBarcode, type Medicine,
} from '@/data/api';
import { toFailure } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { space } from '@/theme';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/admin/catalogue'));

export default function MedicineScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return (
    <>
      <Stack.Screen options={{
        headerShown: true,
        title: '',
        headerBackVisible: false,
        headerLeft: () => <HeaderAction icon={{ ios: 'chevron.left', md: 'arrow_back' }} label="Barnat" onPress={leave} />,
      }} />
      <Loaded id={id} />
    </>
  );
}

function Loaded({ id }: { id?: string }) {
  const { data: medicine, error, refresh } = useQuery(async () => (id ? ((await getMedicine(id)) ?? null) : undefined), [id]);

  if (id && medicine === undefined) {
    return <Screen>{error ? <ErrorState onRetry={() => void refresh()} /> : <LoadingRows count={5} />}</Screen>;
  }
  if (id && !medicine) {
    return (
      <Screen>
        <EmptyState title="Bari nuk u gjet" text="Mund të jetë hequr tashmë." actionLabel="Kthehu te katalogu" onAction={leave} />
      </Screen>
    );
  }
  return <MedicineForm key={id ?? 'new'} medicine={medicine ?? undefined} />;
}

function MedicineForm({ medicine }: { medicine?: Medicine }) {
  const editing = !!medicine;
  const status = medicine ? rxStatus(medicine) : 'unknown';

  const [name, setName] = useState(medicine?.name ?? '');
  const [strength, setStrength] = useState(medicine?.strength ?? '');
  const [form, setForm] = useState(medicine?.form ?? '');
  const [aliases, setAliases] = useState(medicine?.aliases.join(', ') ?? '');
  // undefined: nobody has said yet. An unknown medicine stays unknown until the admin chooses.
  const [rx, setRx] = useState(status === 'unknown' ? undefined : status === 'yes');
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  // A new medicine needs an answer: the app must never say "pa recetë" on its own.
  const complete = !!name.trim() && (editing || rx !== undefined);

  const save = async () => {
    if (working.current || !complete) return;
    const input = {
      name: name.trim(),
      strength: strength.trim(),
      form: form.trim(),
      rx: rx ?? medicine?.rx ?? false,
      aliases: aliases
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      ...(medicine && status === 'unknown' && rx !== undefined ? { rxKnown: true as const } : {}),
    };
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = medicine ? await updateMedicine(medicine.id, input) : await addMedicine(input);
      if (res.ok) {
        haptic.success();
        showToast({ message: `${input.name} u ${editing ? 'ruajt' : 'shtua në katalog'}` });
        leave();
        return;
      }
      haptic.error();
      setError(
        res.reason === 'duplicate'
          ? 'Ky bar me këtë dozë është tashmë në katalog. Ndrysho emrin ose dozën.'
          : res.reason === 'missing-name'
            ? 'Shkruaj emrin e barit.'
            : 'Bari nuk u gjet. Kthehu te katalogu dhe provo përsëri.',
      );
    } catch (e) {
      haptic.error();
      setError(`Bari nuk u ruajt. ${toFailure(e).message}`);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!medicine || working.current) return;
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await removeMedicine(medicine.id);
      if (res === 'ok') {
        haptic.warning();
        showToast({ message: `${medicine.name} u hoq nga katalogu` });
        leave();
        return;
      }
      haptic.error();
      setConfirmRemove(false);
      setError(
        res === 'in-use'
          ? 'Nuk hiqet: një rezervim, një kërkesë ose stoku i një barnatoreje e përdor ende këtë bar.'
          : 'Bari nuk u gjet.',
      );
    } catch (e) {
      haptic.error();
      setError(`Bari nuk u hoq. ${toFailure(e).message}`);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen avoidKeyboard>
      {/* The drawing patients will see, chosen from the form as it is typed. */}
      <View style={st.preview}>
        <FormIcon form={form} size={92} />
        <View style={st.words}>
          <Title>{name.trim() || (editing ? 'Ndrysho barin' : 'Bar i ri')}</Title>
          <Meta>{[strength.trim(), formLabel(form)].filter(Boolean).join(', ')}</Meta>
        </View>
      </View>

      <Field
        label="Emri tregtar"
        value={name}
        onChangeText={(t) => {
          setName(t);
          setError(null);
        }}
        placeholder="p.sh. Augmentin"
      />
      <Field label="Doza" value={strength} onChangeText={setStrength} placeholder="p.sh. 1 g" />
      <Field label="Forma dhe sasia" value={form} onChangeText={setForm} placeholder="p.sh. 14 tableta" />
      <Field
        label="Emra të tjerë, me presje"
        value={aliases}
        onChangeText={setAliases}
        placeholder="p.sh. amoksiklav"
        autoCapitalize="none"
      />

      <Section title="Receta">
        {rx === undefined ? (
          <Body>{editing ? 'Nuk dihet. Pacientët shohin “Pyet farmacistin nëse duhet recetë”.' : 'Zgjidh njërën për ta shtuar barin.'}</Body>
        ) : null}
        <Group>
          <ChoiceRow label="Me recetë" chosen={rx === true} onPress={() => setRx(true)} />
          <ChoiceRow label="Pa recetë" chosen={rx === false} onPress={() => setRx(false)} />
        </Group>
      </Section>

      {error ? <Notice tone="error" text={error} /> : null}
      <Button
        label={editing ? 'Ruaj' : 'Shto në katalog'}
        variant="green"
        busy={busy}
        disabled={!complete}
        onPress={() => void save()}
      />

      {medicine ? (
        <>
          <Barcode medicine={medicine} />
          {confirmRemove ? (
            <Section title="Ta heqim nga katalogu?">
              <Body>{medicine.name} hiqet për të gjitha barnatoret.</Body>
              <Button label="Mbaje në katalog" variant="tonal" disabled={busy} onPress={() => setConfirmRemove(false)} />
              <Button label="Po, hiqe" variant="destructive" disabled={busy} onPress={() => void remove()} />
            </Section>
          ) : (
            <Button label="Hiq nga katalogu" variant="destructive" onPress={() => setConfirmRemove(true)} />
          )}
        </>
      ) : null}
    </Screen>
  );
}

/** Links the number under a pack's bars to this medicine, so a pharmacy can find it by scanning. */
function Barcode({ medicine }: { medicine: Medicine }) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const barcode = wholeBarcode(code.replace(/\s+/g, ''));
    const problem = barcodeProblem(barcode);
    if (problem) {
      haptic.error();
      setResult({ ok: false, text: problem });
      return;
    }
    setBusy(true);
    setResult(undefined);
    try {
      // Never moves a barcode from another medicine without the admin seeing it.
      const owner = await findMedicineByBarcode(barcode);
      if (owner && owner.id !== medicine.id) {
        setResult({ ok: false, text: `Ky barkod i përket barit ${owner.name} ${owner.strength}.` });
      } else if (owner) {
        setResult({ ok: true, text: 'Ky barkod është shtuar tashmë.' });
        setCode('');
      } else if ((await addMedicineBarcode(medicine.id, barcode)) === 'ok') {
        haptic.success();
        setResult({ ok: true, text: `Barkodi ${barcode} u shtua.` });
        setCode('');
      } else {
        setResult({ ok: false, text: 'Barkodi nuk u shtua. Provo përsëri.' });
      }
    } catch (e) {
      setResult({ ok: false, text: `Barkodi nuk u shtua. ${toFailure(e).message}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Barkodi" footnote={<Footnote>Shifrat nën vijat e paketës. Një bar mund të ketë disa barkode.</Footnote>}>
      <Field
        label="Numri i barkodit"
        value={code}
        onChangeText={(next) => {
          setCode(next);
          setResult(undefined);
        }}
        placeholder="p.sh. 3870001234561"
        keyboardType="number-pad"
        returnKeyType="done"
        onSubmitEditing={() => void add()}
      />
      {result ? <Notice tone={result.ok ? 'info' : 'error'} text={result.text} /> : null}
      <Button label="Shto barkodin" variant="tonal" busy={busy} disabled={!code.trim()} onPress={() => void add()} />
    </Section>
  );
}

const st = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  words: { flex: 1, minWidth: 0 },
});
