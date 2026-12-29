import { usePatient } from '@/auth/AuthContext';
import { Button, Notice } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { toggleSaved } from '@/lib/saved';
import { useMutation } from '@/lib/useApi';

/** "Ruaje barin", for the medicine page and the info sheet. A guest is sent to the login screen first. Nothing once it is saved. */
export function SaveButton({ medId, name, saved }: { medId: string; name: string; saved: boolean }) {
  const signedIn = !!usePatient();
  const { run, pending, failure } = useMutation(toggleSaved);
  if (saved) return null;
  return (
    <>
      {failure ? <Notice tone="error" text="Bari nuk u ruajt. Provo përsëri." /> : null}
      <Button label="Ruaje barin" variant="tonal" busy={pending} accessibilityLabel={`Ruaje barin ${name}`}
        icon={{ ios: 'bookmark', md: 'bookmark' }}
        onPress={() => void run(signedIn, medId, false).then((result) => {
          if (result.ok && result.value === 'saved') haptic.success();
        })} />
    </>
  );
}
