import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { usePatient } from '@/auth/AuthContext';
import { Button, Icon } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { toggleSaved } from '@/lib/saved';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

/**
 * The Ruaj action of a medicine. `icon`: a bookmark for a card (48 pt target). `button`: a labelled button for the info
 * sheet and the medicine page. A guest is sent to the login screen first.
 */
export function SaveButton({ medId, name, saved, variant = 'icon', onFailed }: {
  medId: string;
  name: string;
  saved: boolean;
  variant?: 'icon' | 'button';
  onFailed?: () => void;
}) {
  const c = useColors();
  const st = useStyles();
  const signedIn = !!usePatient();
  const busy = useRef(false);
  const [failed, setFailed] = useState(false);

  const press = async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      const result = await toggleSaved(signedIn, medId, saved);
      if (result !== 'login') haptic.light();
    } catch {
      setFailed(true);
      onFailed?.();
    } finally {
      busy.current = false;
    }
  };

  const ios = saved ? 'bookmark.fill' : 'bookmark';
  const md = saved ? 'bookmark_added' : 'bookmark';
  if (variant === 'button') {
    return (
      <Button label={failed ? 'Provo përsëri' : saved ? 'Ruajtur' : 'Ruaj'} variant="ghost"
        onPress={() => void press()}
        icon={<Icon ios={ios} md={md} size={20} color={saved ? c.greenText : c.ink} />} />
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: saved }}
      accessibilityLabel={saved ? `Hiq ${name} nga të ruajturat` : `Ruaj ${name}`}
      onPress={() => void press()}
      style={({ pressed }) => [st.icon, pressed && { backgroundColor: c.line }]}>
      <Icon ios={ios} md={md} size={24} color={saved ? c.greenText : c.muted} />
      {failed ? <Text style={st.failed} maxFontSizeMultiplier={1.4}>!</Text> : null}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  icon: { minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center', borderRadius: radius.button, borderCurve: 'continuous' },
  failed: { ...type.pill, ...sys.bold, color: c.red, position: 'absolute', top: 4, right: 8 },
}));
