import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Meta } from '@/components/ui';
import { openLocationSettings, requestLocation, useLocation } from '@/lib/useLocation';
import { space } from '@/theme';

/**
 * Under a list of distances: from where they are measured, and the way to use the phone's own position. It says why before
 * the system asks. Nothing once the position is known.
 */
export function LocationNote() {
  const { status, canAskAgain } = useLocation();
  const [open, setOpen] = useState(false);
  if (status === 'checking' || status === 'granted') return null;

  const web = Platform.OS === 'web';
  const blocked = status === 'denied' && !canAskAgain;
  const why = status === 'undetermined'
    ? 'Aplikacioni e përdor vendndodhjen vetëm kur e ke hapur, për të treguar sa larg është çdo barnatore dhe mjek.'
    : blocked
    ? `Vendndodhja është e fikur për aplikacionin. ${web ? 'Lejoje te cilësimet e shfletuesit.' : 'Lejoje te Cilësimet.'}`
    : "Telefoni s'na dha vendndodhjen.";
  return (
    <View style={styles.note}>
      <Meta>Distancat maten nga qendra e Mitrovicës.</Meta>
      {open ? <Meta>{why}</Meta> : null}
      <View style={styles.actions}>
        {!open ? <Button label="Mati nga vendi im" variant="text" size="small" onPress={() => setOpen(true)} /> : (
          <>
            {blocked && web ? null : (
              <Button label={blocked ? 'Hap Cilësimet' : status === 'undetermined' ? 'Lejo vendndodhjen' : 'Provo përsëri'} variant="soft" size="small"
                onPress={blocked ? openLocationSettings : () => void requestLocation()} />
            )}
            <Button label="Jo tani" variant="text" tone="neutral" size="small" onPress={() => setOpen(false)} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { gap: space[4], marginTop: space[8] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[16] },
});
