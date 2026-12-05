// Explains the location permission before the system asks, and says so when the list uses the city centre instead.
// Put it at the top of any screen that shows distances. It renders nothing once the real position is known.
import { StyleSheet, Text } from 'react-native';

import { Button, Card, Icon, Muted } from '@/components/ui';
import { openLocationSettings, requestLocation, useLocation } from '@/lib/useLocation';
import { f, makeStyles, useColors } from '@/theme';

export function LocationNote() {
  const c = useColors();
  const st = useStyles();
  const { status, canAskAgain } = useLocation();

  if (status === 'checking' || status === 'granted') return null;

  if (status === 'undetermined') {
    return (
      <Card style={st.card}>
        <Icon ios="location.fill" md="location_on" color={c.blue} size={26} />
        <Text style={st.title}>Gjej çfarë ke afër</Text>
        <Muted>
          Mjeku e përdor vendndodhjen tënde vetëm kur e ke hapur aplikacionin, që të të tregojë sa larg është çdo
          barnatore dhe mjek, dhe t’i rendisë nga më të afërtit. Përdoret vetëm për distancat.
        </Muted>
        <Button label="Lejo vendndodhjen" variant="blue" onPress={() => void requestLocation()} />
      </Card>
    );
  }

  // denied or unavailable: lists still work, measured from the centre of Mitrovica.
  const denied = status === 'denied';
  return (
    <Card style={st.card}>
      <Icon ios="location.slash.fill" md="location_off" color={c.amber} size={26} />
      <Text style={st.title}>Po përdorim qendrën e Mitrovicës</Text>
      <Muted>
        {denied
          ? 'Vendndodhja është e fikur për aplikacionin Mjeku, ndaj distancat maten nga qendra e qytetit.'
          : 'Telefoni nuk na dha pozitën tënde (ndoshta vendndodhja është e fikur), ndaj distancat maten nga qendra e qytetit.'}
      </Muted>
      {denied && !canAskAgain ? (
        <Button label="Hap Cilësimet" variant="ghost" small onPress={openLocationSettings} />
      ) : (
        <Button label="Provo prapë" variant="ghost" small onPress={() => void requestLocation()} />
      )}
    </Card>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { gap: 8, backgroundColor: c.card },
    title: { fontFamily: f.display, fontSize: 20, lineHeight: 24, color: c.ink, textTransform: 'uppercase' },
  }),
);
