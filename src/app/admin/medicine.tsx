// Sheet: add a medicine to the catalogue, or change / remove one (MVP 15).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { Field } from '@/components/Field';
import { Button, Eyebrow, SheetBody } from '@/components/ui';
import { addMedicine, getMedicine, removeMedicine, updateMedicine } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { f, makeStyles, useColors } from '@/theme';

export default function MedicineSheet() {
  const c = useColors();
  const st = useStyles();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;

  const [name, setName] = useState('');
  const [strength, setStrength] = useState('');
  const [form, setForm] = useState('');
  const [aliases, setAliases] = useState('');
  const [rx, setRx] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void getMedicine(id).then((m) => {
      if (!m) return;
      setName(m.name);
      setStrength(m.strength);
      setForm(m.form);
      setAliases(m.aliases.join(', '));
      setRx(m.rx);
    });
  }, [id]);

  const save = async () => {
    const input = {
      name: name.trim(),
      strength: strength.trim(),
      form: form.trim(),
      rx,
      aliases: aliases
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
    };
    const res = id ? await updateMedicine(id, input) : await addMedicine(input);
    if (res.ok) {
      haptic.success();
      router.back();
      return;
    }
    haptic.error();
    setError(
      res.reason === 'duplicate'
        ? 'Ky bar ekziston tashmë te katalogu (e njëjta dozë).'
        : res.reason === 'missing-name'
          ? 'Shkruaj emrin e barit.'
          : 'Bari nuk u gjet.',
    );
  };

  const remove = () => {
    if (!id) return;
    Alert.alert('Ta heqim nga katalogu?', `${name} hiqet për të gjithë barnatoret.`, [
      { text: 'Jo', style: 'cancel' },
      {
        text: 'Hiq',
        style: 'destructive',
        onPress: async () => {
          const res = await removeMedicine(id);
          if (res === 'ok') {
            haptic.warning();
            router.back();
          } else if (res === 'in-use') {
            haptic.error();
            Alert.alert('Nuk hiqet', 'Një rezervim, një kërkesë ose stoku i një barnatoreje e përdor ende këtë bar.');
          }
        },
      },
    ]);
  };

  return (
    <SheetBody>
      <Eyebrow color={c.amber}>{editing ? 'Ndrysho barin' : 'Bar i ri në katalog'}</Eyebrow>
      <Field
        label="Emri tregtar"
        value={name}
        onChangeText={(t) => {
          setName(t);
          setError(null);
        }}
        placeholder="p.sh. Augmentin"
        invalid={!!error}
      />
      <View style={st.two}>
        <View style={{ flex: 1 }}>
          <Field label="Doza" value={strength} onChangeText={setStrength} placeholder="1 g" />
        </View>
        <View style={{ flex: 1 }}>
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
      <View style={st.rxRow}>
        <Text style={st.rxText}>Me recetë</Text>
        <Switch value={rx} onValueChange={setRx} trackColor={{ true: c.green }} accessibilityLabel="Me recetë" />
      </View>
      {error ? <Text style={st.error}>{error}</Text> : null}
      <Button label={editing ? 'Ruaj' : 'Shto në katalog'} variant="ink" disabled={!name.trim()} onPress={() => void save()} />
      {editing ? <Button label="Hiq nga katalogu" variant="danger" small onPress={remove} /> : null}
    </SheetBody>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    two: { flexDirection: 'row', gap: 10 },
    rxRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    rxText: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
    error: { fontFamily: f.body, fontSize: 15, color: c.red },
  }),
);
