import { Onest_400Regular } from '@expo-google-fonts/onest/400Regular';
import { Onest_500Medium } from '@expo-google-fonts/onest/500Medium';
import { Onest_600SemiBold } from '@expo-google-fonts/onest/600SemiBold';
import { Onest_700Bold } from '@expo-google-fonts/onest/700Bold';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';

import { FONT_NAME } from '@/theme';

/** The font is bundled with the app, so this is only reached when something is wrong. */
const GIVE_UP_MS = 3000;

/**
 * Loads Onest, once, in the root layout. `true` means "draw the app": the font is there, or it failed, or it is taking too
 * long. Without it the phone's own font is used with the same weights, so the app is never blank because of a font.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts([
    {
      fontFamily: FONT_NAME,
      fontDefinitions: [
        { path: Onest_400Regular, weight: 400 },
        { path: Onest_500Medium, weight: 500 },
        { path: Onest_600SemiBold, weight: 600 },
        { path: Onest_700Bold, weight: 700 },
      ],
    },
  ]);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, []);
  return loaded || !!error || late;
}
