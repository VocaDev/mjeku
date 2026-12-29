// Where a pharmacy or doctor account stands: waiting, refused or suspended, and the way on. The licence is added here
// while none has reached the server yet (registration with an email to confirm, or a failed upload), and sent again after
// a refusal. After a suspension only the administrator can help.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { LicenseButtons } from '@/auth/LicenseButtons';
import type { PickedLicense } from '@/auth/license';
import { Body, Button, Meta, Notice, StatusText } from '@/components/ui';
import { ADMIN_EMAIL } from '@/config/contact';
import { getLicenseFile, uploadLicense, type VerificationStatus } from '@/data/api';
import { haptic } from '@/lib/haptics';
import { useMutation, useQuery } from '@/lib/useApi';
import { space } from '@/theme';

export function VerificationBanner({
  status,
  note,
  who,
  beforeRegistration,
}: {
  status: VerificationStatus | undefined;
  note?: string;
  who: 'pharmacy' | 'doctor';
  beforeRegistration?: boolean;
}) {
  const { user } = useAuth();
  const id = status === 'pending' && !beforeRegistration ? user?.linkedId : undefined;
  const { data: file, refresh } = useQuery(async () => (id ? getLicenseFile(who, id) : undefined), [who, id]);
  const upload = useMutation((picked: PickedLicense) => uploadLicense(picked));
  const [unsent, setUnsent] = useState(false);

  if (!status || status === 'verified') return null;

  const profile = who === 'pharmacy' ? 'Barnatorja' : 'Profili yt';
  const suspended = status === 'suspended';
  const rejected = status === 'rejected';
  const refused = rejected || suspended;

  if (beforeRegistration) {
    return <Meta>Pas regjistrimit, administratori kontrollon licencën.</Meta>;
  }

  const send = async (picked: PickedLicense) => {
    setUnsent(false);
    const result = await upload.run(picked);
    setUnsent(result.ok && result.value !== 'ok');
    if (result.ok && result.value === 'ok') {
      haptic.success();
      void refresh();
    } else haptic.error();
  };

  // `undefined` while it loads or when nothing is asked; `null` once the server says there is no file.
  const missing = !!id && file === null;

  return (
    <View style={styles.box} role="alert">
      <StatusText
        tone={refused ? 'out' : 'low'}
        label={suspended ? 'Profili u pezullua' : refused ? 'Verifikimi u refuzua' : missing ? 'Mungon licenca' : 'Në verifikim'}
      />
      {refused && note ? <Body>{note}</Body> : null}
      <Meta>
        {suspended
          ? `${profile} nuk shfaqet te pacientët. Vetëm administratori mund ta kthejë.`
          : rejected
          ? `${profile} nuk shfaqet te pacientët. Dërgo një licencë tjetër (foto ose PDF) dhe administratori e kontrollon përsëri.`
          : missing
            ? 'Ngarko licencën (foto ose PDF) që të fillojë verifikimi.'
            : `Administratori po kontrollon licencën. ${profile} shfaqet te pacientët sapo të miratohet.`}
      </Meta>
      {missing || rejected ? <LicenseButtons busy={upload.pending} onPicked={(picked) => void send(picked)} /> : null}
      {upload.pending ? <Meta>Duke ngarkuar…</Meta> : null}
      {upload.failure ? <Notice tone="error" text={upload.failure.message} />
        : unsent ? <Notice tone="error" text="Licenca nuk u dërgua. Zgjidh një skedar tjetër." /> : null}
      {refused ? <AdminContact who={who} required={suspended} /> : null}
    </View>
  );
}

/** Writes to the administrator. `required`: there is no other way on, so a contact that is not set yet is said, not hidden. */
function AdminContact({ who, required }: { who: 'pharmacy' | 'doctor'; required: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!ADMIN_EMAIL) return required ? <Meta>Kontakti i administratorit nuk është caktuar ende.</Meta> : null;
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
