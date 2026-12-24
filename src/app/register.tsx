import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useFinishSignIn } from '@/auth/gate';
import { AccountScreen, EMAIL_ERROR, Field, backToPatient } from '@/components/Field';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Button, Card, Icon, Muted, Notice, SectionTitle, Segmented, Title } from '@/components/ui';
import { MIN_PASSWORD_LENGTH, attachLicense, looksLikeEmail, type RegisterProviderResult } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useColors } from '@/theme';

const initialValues = {
  name: '',
  email: '',
  password: '',
  place: '',
  address: '',
  phone: '',
  specialty: '',
  price: '',
  licenseNumber: '',
};

type ProviderKind = 'pharmacy' | 'doctor';
type FieldKey = keyof typeof initialValues | 'licenseFile';
type FieldErrors = Partial<Record<FieldKey, string>>;

export default function Register() {
  const c = useColors();
  const { register, registerPharmacy, registerDoctor } = useAuth();
  const finishSignIn = useFinishSignIn();
  const { role } = useLocalSearchParams<{ role?: string }>();
  const [kind, setKind] = useState<ProviderKind | 'patient'>(
    role === 'pharmacy' || role === 'doctor' ? role : 'patient',
  );
  const [v, setV] = useState(initialValues);
  const [licenses, setLicenses] = useState<Partial<Record<ProviderKind, string>>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const submitting = useRef(false);
  const attaching = useRef(false);

  const provider = kind !== 'patient';
  const licenseFile = provider ? licenses[kind] ?? '' : '';
  const passwordError = `Fjalëkalimi duhet të ketë të paktën ${MIN_PASSWORD_LENGTH} shenja.`;
  const placeError = kind === 'pharmacy' ? 'Shkruaj emrin e barnatores.' : 'Shkruaj emrin e klinikës ose ordinancës.';
  const clearError = (key: FieldKey) => {
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setError(undefined);
  };
  const field = (key: keyof typeof initialValues) => ({
    value: v[key],
    error: errors[key],
    onChangeText: (text: string) => {
      setV((previous) => ({ ...previous, [key]: text }));
      clearError(key);
    },
  });

  const upload = async () => {
    if (!provider || attaching.current || submitting.current) return;
    attaching.current = true;
    setUploading(true);
    haptic.tick();
    clearError('licenseFile');
    try {
      const file = await attachLicense(kind);
      setLicenses((previous) => ({ ...previous, [kind]: file.fileName }));
    } catch {
      haptic.error();
      setErrors((previous) => ({ ...previous, licenseFile: 'Licenca nuk u bashkëngjit. Provo përsëri.' }));
    } finally {
      attaching.current = false;
      setUploading(false);
    }
  };

  const submit = async () => {
    if (submitting.current || attaching.current) return;
    const problems: FieldErrors = {};
    if (!v.name.trim()) problems.name = 'Shkruaj emrin.';
    if (!looksLikeEmail(v.email)) problems.email = EMAIL_ERROR;
    if (v.password.length < MIN_PASSWORD_LENGTH) problems.password = passwordError;
    if (provider) {
      if (!v.place.trim()) problems.place = placeError;
      if (!v.address.trim()) problems.address = 'Shkruaj adresën.';
      if (kind === 'doctor' && !v.specialty.trim()) problems.specialty = 'Shkruaj specializimin.';
      if (!v.licenseNumber.trim()) problems.licenseNumber = 'Shkruaj numrin e licencës.';
      if (!licenseFile) problems.licenseFile = 'Bashkëngjit licencën.';
    }
    setErrors(problems);
    setError(undefined);
    if (Object.keys(problems).length) {
      haptic.error();
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      const account = { email: v.email, password: v.password };
      const details = { address: v.address, phone: v.phone, licenseNumber: v.licenseNumber, licenseFile };
      let res: RegisterProviderResult;
      if (kind === 'patient') {
        res = await register({ ...account, name: v.name });
      } else if (kind === 'pharmacy') {
        res = await registerPharmacy({ ...account, ...details, responsible: v.name, pharmacyName: v.place });
      } else {
        res = await registerDoctor({
          ...account,
          ...details,
          name: v.name,
          specialty: v.specialty,
          clinic: v.place,
          price: Number(v.price.replace(',', '.')) || undefined,
        });
      }

      if (res.ok) {
        Keyboard.dismiss();
        haptic.success();
        finishSignIn(res.user);
        return;
      }

      const serverErrors: Record<typeof res.reason, FieldErrors> = {
        'missing-name': { name: 'Shkruaj emrin.' },
        'invalid-email': { email: EMAIL_ERROR },
        'weak-password': { password: passwordError },
        'email-taken': { email: 'Ky email ka tashmë një llogari. Hyr ose përdor një email tjetër.' },
        'missing-details': kind === 'doctor'
          ? { specialty: 'Kontrollo specializimin.', place: placeError }
          : { place: placeError, address: 'Kontrollo adresën e barnatores.' },
        'missing-license': { licenseNumber: 'Kontrollo numrin e licencës.', licenseFile: 'Kontrollo licencën e bashkëngjitur.' },
      };
      haptic.error();
      setErrors(serverErrors[res.reason]);
    } catch {
      haptic.error();
      setError('Llogaria nuk u krijua. Provo përsëri.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <AccountScreen back={backToPatient}>
      <Title>{provider ? 'Krijo llogari për stafin' : 'Krijo llogari'}</Title>
      {provider ? (
        <>
          <Segmented
            values={['Barnatore', 'Mjek']}
            index={kind === 'pharmacy' ? 0 : 1}
            onChange={(index) => {
              if (submitting.current || attaching.current) return;
              setKind(index === 0 ? 'pharmacy' : 'doctor');
              setErrors({});
              setError(undefined);
            }}
          />
          <VerificationBanner status="pending" who={kind} beforeRegistration />
        </>
      ) : null}

      <Field
        label={kind === 'pharmacy' ? 'Emri dhe mbiemri i farmacistit përgjegjës' : 'Emri dhe mbiemri'}
        {...field('name')}
        placeholder="Arbër Hoxha"
        textContentType="name"
        autoComplete="name"
      />
      <Field
        label="Email"
        {...field('email')}
        placeholder="emri@shembull.com"
        keyboardType="email-address"
        textContentType="username"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field
        label={`Fjalëkalimi (të paktën ${MIN_PASSWORD_LENGTH} shenja)`}
        {...field('password')}
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType={provider ? undefined : 'go'}
        onSubmitEditing={provider ? undefined : () => void submit()}
      />

      {provider ? (
        <>
          {kind === 'doctor' ? <Field label="Specializimi" {...field('specialty')} placeholder="Pediatër" /> : null}
          <Field
            label={kind === 'pharmacy' ? 'Emri i barnatores' : 'Klinika ose ordinanca'}
            {...field('place')}
            placeholder={kind === 'pharmacy' ? 'Barnatorja Ura' : 'Klinika Shëndeti'}
          />
          <Field label="Adresa" {...field('address')} placeholder="Rr. Mbretëresha Teutë 12, Mitrovicë" />
          <Field
            label="Telefoni (opsional)"
            {...field('phone')}
            placeholder="044 000 000"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
          />
          {kind === 'doctor' ? (
            <Field label="Çmimi i vizitës (€, opsional)" {...field('price')} keyboardType="decimal-pad" />
          ) : null}

          <Card>
            <SectionTitle>Licenca</SectionTitle>
            <Field
              label={kind === 'pharmacy' ? 'Numri i licencës' : 'Numri i licencës (Oda e Mjekëve)'}
              {...field('licenseNumber')}
              placeholder={kind === 'pharmacy' ? 'BL-0000-2026' : 'OMK-00000'}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            {licenseFile ? (
              <Muted>Licenca u bashkëngjit · {licenseFile}</Muted>
            ) : (
              <Button
                label={uploading ? 'Duke bashkëngjitur…' : 'Bashkëngjit licencën (foto ose PDF)'}
                variant="ghost"
                disabled={uploading || busy}
                onPress={() => void upload()}
                icon={<Icon ios="arrow.up.doc.fill" md="upload_file" size={20} color={c.ink} />}
              />
            )}
            {errors.licenseFile ? <Notice tone="error" text={errors.licenseFile} /> : null}
            <Muted>Në këtë provë bashkëngjitet një skedar shembull.</Muted>
          </Card>
        </>
      ) : null}

      {error ? <Notice tone="error" text={error} /> : null}
      <Button
        label={busy ? 'Duke dërguar…' : provider ? 'Dërgo për verifikim' : 'Krijo llogari'}
        variant="green"
        disabled={busy || uploading}
        onPress={() => void submit()}
      />
    </AccountScreen>
  );
}
