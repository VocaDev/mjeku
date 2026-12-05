// Registration for the three public roles. A patient needs a name, an email and a password. A pharmacy or a doctor also
// uploads a licence (demo: a file name is attached) and stays "Në verifikim" until the admin approves it (MVP 9).
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useFinishSignIn } from '@/auth/gate';
import { Field } from '@/components/Field';
import { Button, Card, Eyebrow, Icon, Muted, Pill, Screen, Segmented, Title } from '@/components/ui';
import { MIN_PASSWORD_LENGTH, attachLicense, type User } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { f, makeStyles, useColors } from '@/theme';

type Kind = 'patient' | 'pharmacy' | 'doctor';
const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'patient', label: 'Pacient' },
  { kind: 'pharmacy', label: 'Barnatore' },
  { kind: 'doctor', label: 'Mjek' },
];

const REASON: Record<string, string> = {
  'missing-name': 'Shkruaj emrin.',
  'invalid-email': 'Email-i nuk duket i saktë.',
  'weak-password': `Fjalëkalimi duhet të ketë të paktën ${MIN_PASSWORD_LENGTH} shenja.`,
  'email-taken': 'Ky email ka tashmë një llogari. Hyr, ose përdor një tjetër.',
  'missing-license': 'Ngarko licencën dhe shkruaj numrin e saj.',
};

export default function Register() {
  const c = useColors();
  const st = useStyles();
  const { register, registerPharmacy, registerDoctor } = useAuth();
  const finishSignIn = useFinishSignIn();
  const params = useLocalSearchParams<{ role?: string }>();
  const [index, setIndex] = useState(Math.max(0, KINDS.findIndex((k) => k.kind === params.role)));
  const kind = KINDS[index].kind;

  const [v, setV] = useState({
    name: '',
    email: '',
    password: '',
    place: '',
    address: '',
    phone: '',
    specialty: '',
    price: '',
    licenseNumber: '',
  });
  const [licenseFile, setLicenseFile] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof v) => (text: string) => {
    setV((old) => ({ ...old, [key]: text }));
    setError(null);
  };

  const provider = kind !== 'patient';

  const upload = async () => {
    haptic.tick();
    const file = await attachLicense(kind === 'pharmacy' ? 'pharmacy' : 'doctor');
    setLicenseFile(file.fileName);
    setError(null);
  };

  const submit = async () => {
    setBusy(true);
    let reason: string | null = null;
    let signedIn: User | null = null;
    if (kind === 'patient') {
      const res = await register({ name: v.name, email: v.email, password: v.password });
      if (res.ok) signedIn = res.user;
      else reason = res.reason;
    } else if (kind === 'pharmacy') {
      const res = await registerPharmacy({
        responsible: v.name,
        email: v.email,
        password: v.password,
        pharmacyName: v.place,
        address: v.address,
        phone: v.phone,
        licenseNumber: v.licenseNumber,
        licenseFile,
      });
      if (res.ok) signedIn = res.user;
      else reason = res.reason;
    } else {
      const res = await registerDoctor({
        name: v.name,
        email: v.email,
        password: v.password,
        specialty: v.specialty,
        clinic: v.place,
        address: v.address,
        phone: v.phone,
        price: Number(v.price.replace(',', '.')) || undefined,
        licenseNumber: v.licenseNumber,
        licenseFile,
      });
      if (res.ok) signedIn = res.user;
      else reason = res.reason;
    }
    setBusy(false);
    if (reason) {
      haptic.error();
      setError(
        reason === 'missing-details'
          ? kind === 'pharmacy'
            ? 'Shkruaj emrin dhe adresën e barnatores.'
            : 'Shkruaj specializimin dhe klinikën.'
          : (REASON[reason] ?? 'Regjistrimi nuk u krye.'),
      );
      return;
    }
    haptic.success();
    if (signedIn) finishSignIn(signedIn);
  };

  const ready =
    v.name.trim() &&
    v.email.trim() &&
    v.password.length > 0 &&
    (!provider ||
      (v.place.trim() &&
        v.address.trim() &&
        v.licenseNumber.trim() &&
        licenseFile &&
        (kind !== 'doctor' || v.specialty.trim())));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Eyebrow>Llogari e re</Eyebrow>
        <Title>Regjistrohu</Title>
        <Segmented
          values={KINDS.map((k) => k.label)}
          index={index}
          onChange={(i) => {
            setIndex(i);
            setError(null);
          }}
        />

        {provider ? (
          <View style={st.notice}>
            <Icon ios="hourglass" md="hourglass_top" size={22} color={c.ink} />
            <Text style={st.noticeText}>
              Profili yt mbetet &quot;Në verifikim&quot; derisa admini ta miratojë licencën. Deri atëherë nuk shfaqet te pacientët.
            </Text>
          </View>
        ) : null}

        <Field
          label={kind === 'pharmacy' ? 'Farmacisti përgjegjës (emri dhe mbiemri)' : kind === 'doctor' ? 'Emri dhe mbiemri' : 'Emri'}
          value={v.name}
          onChangeText={set('name')}
          placeholder={kind === 'doctor' ? 'Dr. Blerta Krasniqi' : 'Arbër Hoxha'}
          textContentType="name"
          autoComplete="name"
          returnKeyType="next"
        />
        <Field
          label="Email"
          value={v.email}
          onChangeText={set('email')}
          placeholder="emri@shembull.com"
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Field
          label={`Fjalëkalimi (të paktën ${MIN_PASSWORD_LENGTH} shenja)`}
          value={v.password}
          onChangeText={set('password')}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect={false}
        />

        {provider ? (
          <>
            {kind === 'doctor' ? (
              <Field label="Specializimi" value={v.specialty} onChangeText={set('specialty')} placeholder="Pediatër" />
            ) : null}
            <Field
              label={kind === 'pharmacy' ? 'Emri i barnatores' : 'Klinika ose ordinanca'}
              value={v.place}
              onChangeText={set('place')}
              placeholder={kind === 'pharmacy' ? 'Barnatorja Ura' : 'Klinika Shëndeti'}
            />
            <Field label="Adresa" value={v.address} onChangeText={set('address')} placeholder="Rr. Mbretëresha Teutë 12, Mitrovicë" />
            <Field
              label="Telefoni"
              value={v.phone}
              onChangeText={set('phone')}
              placeholder="044 000 000"
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
            />
            {kind === 'doctor' ? (
              <Field
                label="Çmimi i vizitës (€, opsionale)"
                value={v.price}
                onChangeText={set('price')}
                placeholder="20"
                keyboardType="decimal-pad"
              />
            ) : null}

            <Card style={{ gap: 12 }}>
              <Eyebrow>Licenca</Eyebrow>
              <Field
                label={kind === 'pharmacy' ? 'Numri i licencës' : 'Numri i licencës (Oda e Mjekëve)'}
                value={v.licenseNumber}
                onChangeText={set('licenseNumber')}
                placeholder={kind === 'pharmacy' ? 'BL-0000-2026' : 'OMK-00000'}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {licenseFile ? (
                <View style={st.file}>
                  <Icon ios="doc.fill" md="description" size={22} color={c.ink} />
                  <Text style={st.fileName} numberOfLines={1}>
                    {licenseFile}
                  </Text>
                  <Pill label="U NGARKUA" color={c.green} bg={c.greenSoft} />
                </View>
              ) : (
                <Button
                  label="Ngarko licencën (foto ose PDF)"
                  variant="ghost"
                  onPress={() => void upload()}
                  icon={<Icon ios="arrow.up.doc.fill" md="upload_file" size={20} color={c.ink} />}
                />
              )}
              <Muted style={{ fontSize: 13 }}>
                Demo: ngarkimi është i simuluar, aplikacioni bashkëngjit një skedar shembull. Me backend-in skedari ruhet privat dhe e sheh
                vetëm admini.
              </Muted>
            </Card>
          </>
        ) : null}

        {error ? <Text style={st.error}>{error}</Text> : null}
        <Button
          label={provider ? 'Dërgo për verifikim' : 'Regjistrohu'}
          variant="ink"
          disabled={!ready || busy}
          onPress={() => void submit()}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    notice: { flexDirection: 'row', gap: 12, backgroundColor: c.amberSoft, borderRadius: 14, padding: 14, alignItems: 'flex-start' },
    noticeText: { flex: 1, fontFamily: f.body, fontSize: 15, lineHeight: 21, color: c.ink },
    file: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: c.paper,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.line,
      padding: 12,
    },
    fileName: { flex: 1, fontFamily: f.bodyBold, fontSize: 16, color: c.ink },
    error: { fontFamily: f.body, fontSize: 15, color: c.red },
  }),
);
