// "Zgjidh foto" and "Zgjidh PDF": the two ways to hand in a licence, the same wherever it is asked for.
import { useRef, useState } from 'react';

import { Button, ButtonPair, Notice } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { LICENSE_PROBLEMS, pickLicense, type PickedLicense } from './license';

export function LicenseButtons({ onPicked, disabled, busy }: {
  onPicked: (file: PickedLicense) => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const locked = useRef(false);

  const pick = async (from: 'photos' | 'files') => {
    if (locked.current) return;
    locked.current = true;
    setPicking(true);
    setProblem(undefined);
    const result = await pickLicense(from);
    locked.current = false;
    setPicking(false);
    if (!result) return;
    if (!result.ok) {
      haptic.error();
      setProblem(LICENSE_PROBLEMS[result.reason]);
      return;
    }
    haptic.tick();
    onPicked(result.file);
  };

  const off = disabled || picking || busy;
  return (
    <>
      <ButtonPair>
        <Button label="Zgjidh foto" variant="tonal" icon={{ ios: 'photo', md: 'image' }} disabled={off}
          onPress={() => void pick('photos')} />
        <Button label="Zgjidh PDF" variant="tonal" icon={{ ios: 'doc', md: 'description' }} disabled={off}
          onPress={() => void pick('files')} />
      </ButtonPair>
      {problem ? <Notice tone="error" text={problem} /> : null}
    </>
  );
}
