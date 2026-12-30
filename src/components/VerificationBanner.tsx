// Where a pharmacy or doctor account stands: waiting, refused or suspended, and the way on. The licence is added here
// while none has reached the server yet (registration with an email to confirm, or a failed upload), and sent again, with
// its number, after a refusal. After a suspension only the administrator can help.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { LicenseButtons } from '@/auth/LicenseButtons';
import type { PickedLicense } from '@/auth/license';
import { Field } from '@/components/Field';
import { Body, Button, Meta, Notice, StatusText } from '@/components/ui';
import { ADMIN_EMAIL, DEMO_CONTACT } from '@/config/contact';
import { getLicenseFile, resubmitLicense, uploadLicense, validLicenseNumber, type License, type VerificationStatus } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useMutation, useQuery } from '@/lib/useApi';
import { space } from '@/theme';

export function VerificationBanner({
  status,
  license,
  refresh,
  who,
  beforeRegistration,
}: {
  status: VerificationStatus | undefined;
  license?: License;
  /** Loads the profile again. */
  refresh?: () => Promise<unknown>;
  who: 'pharmacy' | 'doctor';
  beforeRegistration?: boolean;
}) {
  const { user } = useAuth();
  const id = status === 'pending' && !beforeRegistration ? user?.linkedId : undefined;
  const { data: file } = useQuery(async () => (id ? getLicenseFile(who, id) : undefined), [who, id]);

  if (!status || status === 'verified') return null;

  const profile = who === 'pharmacy' ? 'Barnatorja' : 'Profili yt';
  const suspended = status === 'suspended';
  const rejected = status === 'rejected';
  const refused = rejected || suspended;

  if (beforeRegistration) {
    return <Meta>Pas regjistrimit, administratori kontrollon licencën.</Meta>;
  }

  // `undefined` while it loads or when nothing is asked; `null` once the server says there is no file.
  const missing = !!id && file === null;

  return (
    <View style={styles.box}>
      <View style={styles.box} role="alert">
        <StatusText
          tone={refused ? 'out' : 'low'}
          label={suspended ? 'Profili u pezullua' : refused ? 'Verifikimi u refuzua' : missing ? 'Mungon licenca' : 'Në verifikim'}
        />
        {refused && license?.note ? <Body>{license.note}</Body> : null}
        <Meta>
          {suspended
            ? `${profile} nuk shfaqet te pacientët. Vetëm administratori mund ta kthejë.`
            : rejected
            ? `${profile} nuk shfaqet te pacientët. Kontrollo numrin, pastaj zgjidh licencën (foto ose PDF). Ajo dërgohet menjëherë dhe administratori e kontrollon përsëri.`
            : missing
              ? 'Ngarko licencën (foto ose PDF) që të fillojë verifikimi.'
              : `Administratori po kontrollon licencën. ${profile} shfaqet te pacientët sapo të miratohet.`}
        </Meta>
      </View>
      {missing || rejected ? <SendLicense key={status} refused={rejected ? license : undefined} again={rejected} refresh={refresh} /> : null}
      {refused ? <AdminContact who={who} required={suspended} /> : null}
    </View>
  );
}

/** The licence file, and after a refusal its number too: a wrong number is one of the reasons to be refused. */
function SendLicense({ again, refused, refresh }: { again: boolean; refused?: License; refresh?: () => Promise<unknown> }) {
  const [number, setNumber] = useState(refused?.number ?? '');
  const [unsent, setUnsent] = useState(false);
  const upload = useMutation((picked: PickedLicense) => (again ? resubmitLicense(number, picked) : uploadLicense(picked)));
  const numberMissing = again && !validLicenseNumber(number);

  const send = async (picked: PickedLicense) => {
    setUnsent(false);
    const result = await upload.run(picked);
    if (result.ok && result.value === 'ok') return haptic.success();
    if (!result.ok) haptic.error();
    // "Not allowed" also comes when an earlier try went through and only its answer was lost. The profile then says
    // that it waits, and this form is gone.
    await refresh?.();
    setUnsent(result.ok);
  };

  return (
    <>
      {again ? (
        <Field label="Numri i licencës" value={number} maxLength={100} autoCapitalize="characters" autoCorrect={false} editable={!upload.pending}
          error={numberMissing ? 'Shkruaj numrin e licencës.' : undefined} onChangeText={setNumber} />
      ) : null}
      <LicenseButtons busy={upload.pending} disabled={numberMissing} onPicked={(picked) => void send(picked)} />
      {upload.pending ? <Meta>Duke ngarkuar…</Meta> : null}
      {upload.failure ? <Notice tone="error" text={upload.failure.message} />
        : unsent ? <Notice tone="error" text="Licenca nuk u dërgua. Zgjidh një skedar tjetër." /> : null}
    </>
  );
}

/** Writes to the administrator. `required`: there is no other way on, so without a contact it says what happens next. */
function AdminContact({ who, required }: { who: 'pharmacy' | 'doctor'; required: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!ADMIN_EMAIL) {
    if (!required) return null;
    return (
      <Meta>
        {DEMO_CONTACT ? `Administratori: ${DEMO_CONTACT} (kontakt i sajuar, vetëm për demo).`
          : 'Kur administratori ta kthejë profilin, të vjen një njoftim këtu.'}
      </Meta>
    );
  }
  const subject = encodeURIComponent(who === 'pharmacy' ? 'Mjeku: profili i barnatores' : 'Mjeku: profili i mjekut');
  return (
    <>
      <Button label="Shkruaji administratorit" variant="tonal" icon={{ ios: 'envelope', md: 'mail' }}
        onPress={() => { Linking.openURL(`mailto:${ADMIN_EMAIL}?subject=${subject}`).catch(() => setFailed(true)); }} />
      {failed ? <Meta>{`Asnjë aplikacion emaili nuk u hap. Shkruaj te ${ADMIN_EMAIL}.`}</Meta> : null}
    </>
  );
}

const styles = StyleSheet.create({
  box: { gap: space[8] },
});
