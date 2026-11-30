import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button, Icon, LinkText, Muted } from '@/components/ui';
import { openLocationSettings, requestLocation, useLocation } from '@/lib/useLocation';
import { f, makeStyles, useColors } from '@/theme';

export function LocationNote() {
  const c = useColors();
  const st = useStyles();
  const { status, canAskAgain } = useLocation();
  const [expanded, setExpanded] = useState(false);

  if (status === 'checking' || status === 'granted') return null;

  const inBrowser = Platform.OS === 'web';
  const blocked = status === 'denied' && !canAskAgain;
  const firstRequest = status === 'undetermined';
  const explanation = firstRequest
    ? 'Mjeku e përdor vendndodhjen vetëm kur e ke hapur, për të treguar sa larg është çdo barnatore.'
    : blocked
    ? 'Vendndodhja është e fikur për Mjeku. Distancat maten nga qendra.'
    : "Telefoni s'na dha pozitën. Distancat maten nga qendra.";

  return (
    <View>
      <View style={st.row}>
        <Icon ios="mappin" md="location_on" color={c.muted} size={20} />
        <Muted style={st.location}>Afër: <Text style={st.center}>qendra e Mitrovicës</Text></Muted>
        <LinkText label="Ndrysho" onPress={() => setExpanded((open) => !open)} />
      </View>
      {expanded ? (
        <View style={st.explanation}>
          <Muted>
            {explanation}
            {blocked && inBrowser ? ' Lejo vendndodhjen në cilësimet e shfletuesit.' : ''}
          </Muted>
          {!(blocked && inBrowser) ? (
            <Button
              label={blocked ? 'Hap Cilësimet' : firstRequest ? 'Lejo vendndodhjen' : 'Provo përsëri'}
              variant="green"
              onPress={blocked ? openLocationSettings : () => void requestLocation()}
            />
          ) : null}
          <LinkText label="Jo tani" onPress={() => setExpanded(false)} style={st.dismiss} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 8 },
  location: { flex: 1 },
  center: { color: c.ink, fontFamily: f.bodyBold },
  explanation: { gap: 12, paddingBottom: 8 },
  dismiss: { alignSelf: 'flex-start' },
}));
