// Where a pharmacy or doctor account stands: waiting, refused or suspended. While it waits and no licence has reached
// the server yet (registration with an email to confirm, or a failed upload), this is where it is added.
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { LicenseButtons } from '@/auth/LicenseButtons';
import type { PickedLicense } from '@/auth/license';
import { Body, Meta, Notice, StatusText } from '@/components/ui';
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

  if (!status || status === 'verified') return null;

  const profile = who === 'pharmacy' ? 'Barnatorja' : 'Profili yt';
  const suspended = status === 'suspended';
  const refused = status === 'rejected' || suspended;

  if (beforeRegistration) {
    return <Meta>Pas regjistrimit, administratori kontrollon licencën.</Meta>;
  }

  const send = async (picked: PickedLicense) => {
    const result = await upload.run(picked);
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
        {refused
          ? `${profile} nuk shfaqet te pacientët. Kontakto administratorin për hapat e radhës.`
          : missing
            ? 'Ngarko licencën (foto ose PDF) që të fillojë verifikimi.'
            : `Administratori po kontrollon licencën. ${profile} shfaqet te pacientët sapo të miratohet.`}
      </Meta>
      {missing ? <LicenseButtons busy={upload.pending} onPicked={(picked) => void send(picked)} /> : null}
      {upload.pending ? <Meta>Duke ngarkuar…</Meta> : null}
      {upload.failure ? <Notice tone="error" text={upload.failure.message} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space[8] },
});
