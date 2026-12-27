// Add a medicine to the catalogue, or change / remove one (MVP 15).
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Field } from '@/components/Field';
import { showToast } from '@/components/Toast';
import { Body, Button, Card, Empty, ErrorState, Icon, Muted, Notice, Screen, Skeleton, Title } from '@/components/ui';
import { addMedicine, getMedicine, removeMedicine, rxStatus, updateMedicine, type Medicine } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, sys, touch, type, useColors } from '@/theme';

// react-native-web colours the thumb of a switch that is on with `activeThumbColor` (native ignores the prop).
const WEB_THUMB = { activeThumbColor: '#FFFFFF' } as object;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/admin/catalogue'));

export default function MedicineScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: medicine, error, refresh } = useQuery(async () => (id ? ((await getMedicine(id)) ?? null) : undefined), [id]);

  if (id && medicine === undefined) {
    return (
      <Screen header={false}>
        <BackToCatalogue />
        {error ? <ErrorState onRetry={() => void refresh()} /> : <Skeleton lines={4} />}
      </Screen>
    );
  }
  if (id && !medicine) {
    return (
      <Screen header={false}>
        <BackToCatalogue />
        <Empty title="Bari nuk u gjet" text="Mund të jetë hequr tashmë." actionLabel="Kthehu te katalogu" onAction={leave} />
      </Screen>
    );
  }
  return <MedicineForm key={id ?? 'new'} medicine={medicine ?? undefined} />;
}

function BackToCatalogue() {
  const st = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={leave} style={st.back}>
      <Icon ios="arrow.left" md="arrow_back" size={22} />
      <Text style={st.backText} maxFontSizeMultiplier={1.4}>Katalogu</Text>
    </Pressable>
  );
}

function MedicineForm({ medicine }: { medicine?: Medicine }) {
  const c = useColors();
  const st = useStyles();
  const editing = !!medicine;

  const [name, setName] = useState(medicine?.name ?? '');
  const [strength, setStrength] = useState(medicine?.strength ?? '');
  const [form, setForm] = useState(medicine?.form ?? '');
  const [aliases, setAliases] = useState(medicine?.aliases.join(', ') ?? '');
  const [rx, setRx] = useState(medicine?.rx ?? false);
  // Whether the admin has said it here, for a medicine whose status is unknown.
  const [rxStated, setRxStated] = useState(false);
  const rxUnknown = !!medicine && rxStatus(medicine) === 'unknown';
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  const save = async () => {
    if (working.current) return;
    const input = {
      name: name.trim(),
      strength: strength.trim(),
      form: form.trim(),
      rx,
      aliases: aliases
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      ...(rxUnknown && rxStated ? { rxKnown: true as const } : {}),
    };
    working.current = true;
    setBusy(true);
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
          ? 'Ky bar ekziston tashmë te katalogu (e njëjta dozë). Ndrysho emrin ose dozën.'
          : res.reason === 'missing-name'
            ? 'Shkruaj emrin e barit.'
            : 'Bari nuk u gjet. Kthehu te katalogu dhe provo përsëri.',
      );
    } catch {
      haptic.error();
      setError('Bari nuk u ruajt. Provo përsëri.');
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!medicine || working.current) return;
    working.current = true;
    setBusy(true);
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
    } catch {
      haptic.error();
      setError('Bari nuk u hoq. Provo përsëri.');
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen header={false}>
      <BackToCatalogue />
      <Title>{editing ? 'Ndrysho barin' : 'Bar i ri në katalog'}</Title>
      <Field
        label="Emri tregtar"
        value={name}
        onChangeText={(t) => {
          setName(t);
          setError(null);
        }}
        placeholder="p.sh. Augmentin"
        invalid={!!error && !name.trim()}
      />
      <View style={st.two}>
        <View style={st.half}>
          <Field label="Doza" value={strength} onChangeText={setStrength} placeholder="1 g" />
        </View>
        <View style={st.half}>
          <Field label="Forma" value={form} onChangeText={setForm} placeholder="14 tableta" />
        </View>
      </View>
      <Field
        label="Emra të tjerë (me presje)"
        value={aliases}
        onChangeText={setAliases}
        placeholder="amoksiklav, antibiotik"
        autoCapitalize="none"
      />
      {/* The whole row is the target: the switch itself is only 40 px wide on web. */}
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Me recetë"
        accessibilityState={{ checked: rx }}
        onPress={() => {
          setRx(!rx);
          setRxStated(true);
        }}
        style={st.rxRow}>
        <Text style={st.rxText} maxFontSizeMultiplier={1.4}>Me recetë</Text>
        <View pointerEvents="none" aria-hidden>
          <Switch value={rx} thumbColor="#FFFFFF" {...WEB_THUMB} trackColor={{ true: c.green, false: c.line }} ios_backgroundColor={c.line} />
        </View>
      </Pressable>

      {rxUnknown && !rxStated ? (
        <>
          <Notice tone="warn" text="Statusi i recetës nuk dihet: pacientët shohin “Pyet farmacistin”. Konfirmoje këtu, ose fike çelësin nëse jepet pa recetë, dhe ruaje." />
          <Button label="Konfirmo: jepet me recetë" variant="ghost" small onPress={() => setRxStated(true)} />
        </>
      ) : null}

      {error ? <Notice tone="error" text={error} /> : null}
      <Button
        label={busy ? 'Duke ruajtur…' : editing ? 'Ruaj' : 'Shto në katalog'}
        variant="green"
        disabled={!name.trim() || busy}
        onPress={() => void save()}
      />

      {editing ? (
        confirmRemove ? (
          <Card style={st.confirm}>
            <Body style={{ ...sys.bold }}>Ta heqim nga katalogu?</Body>
            <Muted>{name} hiqet për të gjithë barnatoret.</Muted>
            <View style={st.two}>
              <Button label="Po, hiqe" variant="danger" small disabled={busy} style={st.half} onPress={() => void remove()} />
              <Button label="Jo" variant="ghost" small disabled={busy} style={st.half} onPress={() => setConfirmRemove(false)} />
            </View>
          </Card>
        ) : (
          <Button label="Hiq nga katalogu" variant="danger" onPress={() => setConfirmRemove(true)} style={st.remove} />
        )
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: touch.min, minWidth: touch.min },
    backText: { ...type.body, ...sys.bold, color: c.ink, flexShrink: 1 },
    two: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    rxRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touch.primary },
    rxText: { ...type.body, ...sys.bold, color: c.ink },
    remove: { marginTop: 14 },
    confirm: { gap: 8, marginTop: 14 },
  }),
);
