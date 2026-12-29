import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openLoginForm, openRegister, type GateReason } from '@/auth/gate';
import { Body, Button, SheetBody, Title } from '@/components/ui';
import { makeStyles, radius, space } from '@/theme';

export const GATE_COPY: Record<GateReason, { title: string; text: string }> = {
  reserve: {
    title: 'Hyr për ta rezervuar',
    text: "Barnatorja duhet të dijë kujt t'ia mbajë barin. Pas hyrjes të kthejmë këtu.",
  },
  book: {
    title: 'Hyr për të caktuar terminin',
    text: 'Mjeku duhet të dijë kush vjen. Pas hyrjes të kthejmë këtu.',
  },
  waitlist: {
    title: 'Hyr që të të njoftojmë',
    text: 'Të njoftojmë kur mjeku ka orë të lira. Pas hyrjes të kthejmë këtu.',
  },
  request: {
    title: 'Hyr që të të njoftojmë',
    text: 'Të njoftojmë kur barnatoret përgjigjen. Pas hyrjes të kthejmë këtu.',
  },
  mine: {
    title: 'Hyr për të parë rezervimet dhe terminet',
    text: 'Rezervimet dhe terminet e tua shfaqen këtu pasi të hysh.',
  },
  notifications: {
    title: 'Hyr për të parë njoftimet',
    text: 'Këtu merr lajme për barnat që kërkon, rezervimet dhe terminet e tua.',
  },
  reservation: {
    title: 'Hyr për të parë rezervimin',
    text: 'Pas hyrjes mund të shohësh gjendjen e rezervimit dhe kodin e marrjes kur bari të jetë gati.',
  },
  save: {
    title: 'Hyr për të ruajtur barnat',
    text: 'Barnat që i merr çdo muaj i ruan këtu dhe të tregojmë ku ka në stok. Pas hyrjes të kthejmë këtu.',
  },
  favorite: {
    title: 'Hyr për të ruajtur barnatoren',
    text: 'Barnatoret e tua i gjen gjithmonë te “Të miat”. Pas hyrjes të kthejmë këtu.',
  },
};

/**
 * The gate itself: why an account is needed, and the three ways out. Used by `LoginRequired` (tabs and sheets) and by the
 * login screen, which shows it first when a guest tapped something that needs an account.
 */
export function GateCard({ reason, onEmail, onRegister, onDismiss }: {
  reason: GateReason;
  onEmail: () => void;
  onRegister: () => void;
  onDismiss: () => void;
}) {
  const { title, text } = GATE_COPY[reason];
  return (
    <>
      <Title>{title}</Title>
      <Body>{text}</Body>
      <Button label="Hyr me email" variant="green" onPress={onEmail} />
      <Button label="Krijo llogari" variant="tonal" onPress={onRegister} />
      <Button label="Jo tani" variant="text" tone="neutral" onPress={onDismiss} />
    </>
  );
}

/** A card that sits at the bottom of the screen, like a sheet. */
export function GateScreen({ children }: { children: React.ReactNode }) {
  const st = useStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <ScrollView style={st.screen} contentContainerStyle={st.screenContent}
      contentInsetAdjustmentBehavior="automatic">
      <View style={[st.surface, { paddingBottom: bottom + space[16] }]}>
        {children}
      </View>
    </ScrollView>
  );
}

/** Reserve and book supply their own sheet presentation and grabber. */
export function LoginRequired({ reason, sheet }: { reason: GateReason; sheet?: boolean }) {
  const dismiss = () => {
    if (reason === 'mine') router.navigate('/patient');
    else if (router.canGoBack()) router.back();
    else router.replace('/patient');
  };
  const content = (
    <GateCard reason={reason} onEmail={() => openLoginForm(reason)} onRegister={openRegister} onDismiss={dismiss} />
  );

  if (sheet) return <SheetBody>{content}</SheetBody>;
  return <GateScreen>{content}</GateScreen>;
}

const useStyles = makeStyles((c) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.page },
  screenContent: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: space[20] },
  surface: {
    backgroundColor: c.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    padding: space[20], gap: space[12],
  },
}));
