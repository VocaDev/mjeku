// Registration. A patient has one short form; a pharmacy or a doctor goes through four steps, one question group at a
// time. What was typed is kept (auth/drafts.ts), errors stand next to their field, and the licence goes up once the
// account exists.
import * as Location from 'expo-location';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import {
  EMPTY_REGISTRATION, clearDrafts, keepRegistration, registrationDraft, rememberEmail,
  type RegisterKind,
} from '@/auth/drafts';
import { useFinishSignIn } from '@/auth/gate';
import { LicenseButtons } from '@/auth/LicenseButtons';
import type { PickedLicense } from '@/auth/license';
import { AccountScreen, EMAIL_ERROR, Field, backToPatient } from '@/components/Field';
import { showToast } from '@/components/Toast';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Body, Button, Footnote, Group, Meta, Notice, Row, Segmented, Title } from '@/components/ui';
import {
  DataError, MIN_PASSWORD_LENGTH, looksLikeEmail, uploadLicense, validPhone,
  type RegisterProviderResult,
} from '@/data/api';
import { checkCoords, parsePair } from '@/lib/coords';
import { toFailure } from '@/lib/errors';
import { haptic } from '@/lib/haptics';

type Values = typeof EMPTY_REGISTRATION;
type FieldKey = keyof Values | 'license';
type FieldErrors = Partial<Record<FieldKey, string>>;

const PASSWORD_ERROR = `Fjalëkalimi duhet të ketë të paktën ${MIN_PASSWORD_LENGTH} shenja.`;
const STEP_TITLES = {
  pharmacy: ['Llogaria jote', 'Barnatorja', 'Vendndodhja', 'Licenca'],
  doctor: ['Llogaria jote', 'Ordinanca', 'Vendndodhja', 'Licenca'],
};
/** The order fields appear on screen: the first one with a problem gets the focus. */
const FIELD_ORDER: FieldKey[] = [
  'name', 'email', 'password', 'specialty', 'place', 'address', 'phone', 'price', 'latitude', 'longitude',
  'licenseNumber', 'license',
];

/** The licence goes up after the account exists. If it fails, the profile asks for it again. */
async function sendLicense(file: PickedLicense) {
  try {
    if ((await uploadLicense(file)) === 'ok') return;
  } catch {
    // Said below.
  }
  showToast({ message: 'Licenca nuk u ngarkua. Ngarkoje përsëri te Profili.' });
}

export default function Register() {
  const { register, registerPharmacy, registerDoctor } = useAuth();
  const finishSignIn = useFinishSignIn();
  const { role } = useLocalSearchParams<{ role?: string }>();
  const [start] = useState(() => {
    const draft = registrationDraft();
    const asked: RegisterKind = role === 'pharmacy' || role === 'doctor' ? role : 'patient';
    // Pharmacy and doctor share this form: what was started comes back as it was left, whichever link opened it.
    const kind = asked !== 'patient' && draft && draft.kind !== 'patient' ? draft.kind : asked;
    return {
      kind,
      step: draft?.kind === kind ? draft.step : 0,
      values: draft?.values ?? EMPTY_REGISTRATION,
      license: draft?.license,
    };
  });
  const [kind, setKind] = useState<RegisterKind>(start.kind);
  const [step, setStep] = useState(start.step);
  const [v, setV] = useState<Values>(start.values);
  const [license, setLicense] = useState(start.license);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string>();
  /** The address a confirmation link was sent to, when the server asks for one. */
  const [confirmEmail, setConfirmEmail] = useState<string>();
  const submitting = useRef(false);
  const [focus, setFocus] = useState<{ key: FieldKey; at: number }>();

  const provider = kind !== 'patient';
  const lastStep = provider ? 3 : 0;

  useEffect(() => {
    if (!confirmEmail) keepRegistration({ kind, step, values: v, license });
  }, [kind, step, v, license, confirmEmail]);

  // Android's back button goes to the previous step, not out of the registration.
  useFocusEffect(
    useCallback(() => {
      if (!step || confirmEmail) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setStep(step - 1);
        return true;
      });
      return () => subscription.remove();
    }, [step, confirmEmail]),
  );

  const clearError = (key: FieldKey) => {
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setError(undefined);
  };
  const set = (patch: Partial<Values>) => setV((previous) => ({ ...previous, ...patch }));
  const field = (key: keyof Values) => ({
    focusRequest: focus?.key === key ? focus.at : undefined,
    value: v[key],
    error: errors[key],
    onChangeText: (text: string) => {
      set({ [key]: text });
      clearError(key);
    },
  });

  const showProblems = (problems: FieldErrors) => {
    setErrors(problems);
    haptic.error();
    const first = FIELD_ORDER.find((key) => problems[key]);
    if (first) setFocus({ key: first, at: (focus?.at ?? 0) + 1 });
  };

  const problemsOf = (at: number): FieldErrors => {
    const problems: FieldErrors = {};
    if (at === 0) {
      if (!v.name.trim()) problems.name = 'Shkruaj emrin dhe mbiemrin.';
      if (!looksLikeEmail(v.email)) problems.email = EMAIL_ERROR;
      if (v.password.length < MIN_PASSWORD_LENGTH) problems.password = PASSWORD_ERROR;
    } else if (at === 1) {
      if (kind === 'doctor' && !v.specialty.trim()) problems.specialty = 'Shkruaj specializimin.';
      if (!v.place.trim()) {
        problems.place = kind === 'pharmacy' ? 'Shkruaj emrin e barnatores.' : 'Shkruaj emrin e klinikës ose ordinancës.';
      }
      if (!v.address.trim()) problems.address = 'Shkruaj adresën.';
      if (!validPhone(v.phone)) problems.phone = 'Shkruaj një numër si 044 000 000, ose lëre bosh.';
      if (v.price.trim() && !(Number(v.price.replace(',', '.')) > 0)) problems.price = 'Shkruaj çmimin me numra, p.sh. 20.';
    } else if (at === 2) {
      const check = checkCoords(v.latitude, v.longitude);
      if (!check.ok) Object.assign(problems, { latitude: check.latitude, longitude: check.longitude });
    } else {
      if (!v.licenseNumber.trim()) problems.licenseNumber = 'Shkruaj numrin e licencës.';
      if (!license) problems.license = 'Shto licencën, foto ose PDF.';
    }
    return problems;
  };

  const goBack = () => {
    setError(undefined);
    if (step > 0) setStep(step - 1);
    else backToPatient();
  };

  const locate = async () => {
    if (locating) return;
    setLocating(true);
    setLocationNote(undefined);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocationNote('Vendndodhja nuk u lejua. Shkruaj koordinatat, ose lëre bosh.');
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const comma = (value: number) => value.toFixed(5).replace('.', ',');
      const latitude = comma(coords.latitude);
      const longitude = comma(coords.longitude);
      set({ latitude, longitude });
      const check = checkCoords(latitude, longitude);
      setErrors(check.ok ? {} : { latitude: check.latitude, longitude: check.longitude });
      haptic.success();
    } catch {
      setLocationNote('Vendndodhja nuk u gjet. Provo përsëri, ose shkruaj koordinatat.');
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    if (submitting.current) return;
    setError(undefined);
    const problems = problemsOf(step);
    if (Object.keys(problems).length) return showProblems(problems);
    setErrors({});
    if (step < lastStep) {
      haptic.tick();
      Keyboard.dismiss();
      setStep(step + 1);
      return;
    }
    // A step can be reopened from a kept draft, so every one of them is checked again.
    for (let at = 0; at <= lastStep; at++) {
      const found = problemsOf(at);
      if (Object.keys(found).length) {
        setStep(at);
        return showProblems(found);
      }
    }

    submitting.current = true;
    setBusy(true);
    try {
      const account = { email: v.email.trim(), password: v.password };
      const check = checkCoords(v.latitude, v.longitude);
      const details = {
        address: v.address, phone: v.phone, licenseNumber: v.licenseNumber, licenseFile: license?.name ?? '',
        ...(check.ok ? check.coords : undefined),
      };
      let res: RegisterProviderResult;
      if (kind === 'patient') {
        res = await register({ ...account, name: v.name });
      } else if (kind === 'pharmacy') {
        res = await registerPharmacy({ ...account, ...details, responsible: v.name, pharmacyName: v.place });
      } else {
        res = await registerDoctor({
          ...account, ...details, name: v.name, specialty: v.specialty, clinic: v.place,
          price: Number(v.price.replace(',', '.')) || undefined,
        });
      }

      if (res.ok) {
        const file = provider ? license : undefined;
        Keyboard.dismiss();
        haptic.success();
        clearDrafts();
        finishSignIn(res.user);
        if (file) await sendLicense(file);
        return;
      }

      const serverProblems: Record<typeof res.reason, { at: number; errors: FieldErrors }> = {
        'missing-name': { at: 0, errors: { name: 'Shkruaj emrin dhe mbiemrin.' } },
        'invalid-email': { at: 0, errors: { email: EMAIL_ERROR } },
        'weak-password': { at: 0, errors: { password: PASSWORD_ERROR } },
        'email-taken': { at: 0, errors: { email: 'Ky email ka tashmë një llogari. Hyr, ose përdor një email tjetër.' } },
        'missing-details': { at: 1, errors: { place: 'Kontrollo emrin dhe adresën.' } },
        'missing-license': { at: 3, errors: { licenseNumber: 'Kontrollo numrin dhe skedarin e licencës.' } },
      };
      const found = serverProblems[res.reason];
      setStep(found.at);
      showProblems(found.errors);
    } catch (failure) {
      if (failure instanceof DataError && failure.code === 'confirm-email') {
        rememberEmail(v.email.trim());
        setConfirmEmail(v.email.trim());
      } else {
        haptic.error();
        setError(toFailure(failure).message);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (confirmEmail) {
    return (
      <AccountScreen back={backToPatient}>
        <Title>Kontrollo emailin</Title>
        <Body>Dërguam një lidhje te {confirmEmail}. Hape atë, pastaj hyr këtu.</Body>
        {provider ? <Body>Pas hyrjes, ngarko licencën te Profili që të fillojë verifikimi.</Body> : null}
        <Footnote>Nuk e sheh mesazhin? Kontrollo edhe dosjen Spam.</Footnote>
        <Button label="Hyr" variant="green" onPress={() => router.replace('/login')} />
      </AccountScreen>
    );
  }

  const nextLabel = step < lastStep ? 'Vazhdo' : provider ? 'Dërgo për verifikim' : 'Krijo llogari';

  return (
    <AccountScreen back={goBack}>
      {/* Swiping back would leave the whole registration: from step 2 on, only "Kthehu" goes one step back. */}
      <Stack.Screen options={{ gestureEnabled: step === 0 }} />
      {provider ? <Meta>Hapi {step + 1} nga 4</Meta> : null}
      <Title>{provider ? STEP_TITLES[kind][step] : 'Krijo llogari'}</Title>

      {step === 0 ? (
        <>
          {provider ? (
            <>
              <Segmented
                accessibilityLabel="Lloji i llogarisë"
                values={['Barnatore', 'Mjek']}
                index={kind === 'pharmacy' ? 0 : 1}
                onChange={(index) => {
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
            returnKeyType={provider ? 'next' : 'go'}
            onSubmitEditing={() => void submit()}
          />
        </>
      ) : null}

      {provider && step === 1 ? (
        <>
          {kind === 'doctor' ? <Field label="Specializimi" {...field('specialty')} placeholder="Pediatër" /> : null}
          <Field
            label={kind === 'pharmacy' ? 'Emri i barnatores' : 'Klinika ose ordinanca'}
            {...field('place')}
            placeholder={kind === 'pharmacy' ? 'Barnatorja Ura' : 'Klinika Shëndeti'}
          />
          <Field label="Adresa" {...field('address')} placeholder="Rr. Mbretëresha Teutë 12, Mitrovicë"
            textContentType="fullStreetAddress" autoComplete="street-address" />
          <Field label="Telefoni (opsional)" {...field('phone')} placeholder="044 000 000" keyboardType="phone-pad"
            textContentType="telephoneNumber" autoComplete="tel" />
          {kind === 'doctor' ? (
            <Field label="Çmimi i vizitës në euro (opsional)" {...field('price')} placeholder="20" keyboardType="decimal-pad" />
          ) : null}
        </>
      ) : null}

      {provider && step === 2 ? (
        <>
          <Body>
            Pacientët e shohin {kind === 'pharmacy' ? 'barnatoren' : 'ordinancën'} sipas largësisë. Nëse je aty tani,
            prek butonin.
          </Body>
          <Button label={locating ? 'Duke gjetur vendin…' : 'Jam këtu tani'} variant="tonal" busy={locating}
            icon={{ ios: 'location', md: 'my_location' }} onPress={() => void locate()} />
          {locationNote ? <Notice tone="warn" text={locationNote} /> : null}
          <Field
            label="Gjerësia (opsionale)"
            {...field('latitude')}
            onChangeText={(text) => {
              const pair = parsePair(text);
              if (pair) set({ latitude: pair[0], longitude: pair[1] });
              else set({ latitude: text });
              setErrors({});
            }}
            placeholder="p.sh. 42,8914"
            keyboardType="decimal-pad"
            autoCorrect={false}
          />
          <Field label="Gjatësia (opsionale)" {...field('longitude')} placeholder="p.sh. 20,8660" keyboardType="decimal-pad"
            autoCorrect={false} />
          <Footnote>
            Nëse nuk je aty, lëre bosh: vendndodhja shënohet para se të miratohet profili.
          </Footnote>
        </>
      ) : null}

      {provider && step === 3 ? (
        <>
          <Field
            label={kind === 'pharmacy' ? 'Numri i licencës' : 'Numri i licencës (Oda e Mjekëve)'}
            {...field('licenseNumber')}
            placeholder={kind === 'pharmacy' ? 'BL-0000-2026' : 'OMK-00000'}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {license ? (
            <Group>
              <Row
                title={license.name}
                meta="Licenca u zgjodh"
                action={
                  <Button label="Hiqe" variant="text" size="small" disabled={busy}
                    accessibilityLabel="Hiqe skedarin e licencës" onPress={() => setLicense(undefined)} />
                }
              />
            </Group>
          ) : (
            <>
              <Meta>Licenca, si foto ose PDF, deri në 5 MB.</Meta>
              <LicenseButtons disabled={busy} onPicked={(file) => {
                setLicense(file);
                clearError('license');
              }} />
              {errors.license ? <Notice tone="error" text={errors.license} /> : null}
            </>
          )}
          <Footnote>Pacientët e shohin profilin pasi administratori ta kontrollojë licencën.</Footnote>
        </>
      ) : null}

      {error ? <Notice tone="error" text={error} /> : null}
      <Button label={busy ? 'Duke dërguar…' : nextLabel} variant="green" disabled={busy} onPress={() => void submit()} />

      {step === lastStep ? (
        <Button label="Privatësia dhe kushtet" variant="text" tone="neutral" size="small"
          onPress={() => router.push('/legal')} />
      ) : null}
      {!provider ? (
        <Button label="Je barnatore apo mjek? Regjistrohu këtu" variant="text" size="small"
          onPress={() => setKind('pharmacy')} />
      ) : null}
    </AccountScreen>
  );
}
