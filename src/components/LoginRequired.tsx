import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openLogin, openRegister, type GateReason } from '@/auth/gate';
import { Body, Button, Icon, SheetBody, Title } from '@/components/ui';
import { f, makeStyles, space, touch, type, useColors } from '@/theme';

const COPY: Record<GateReason, { title: string; text: string }> = {
  reserve: {
    title: 'Hyr për ta rezervuar',
    text: "Barnatorja duhet të dijë kujt t'ia mbajë barin. Pas hyrjes të kthejmë këtu.",
  },
  book: {
    title: 'Hyr për të caktuar terminin',
    text: 'Mjeku duhet të dijë kush vjen. Pas hyrjes të kthejmë këtu.',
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
};

/** Reserve and book supply their own sheet presentation and grabber. */
export function LoginRequired({ reason, sheet }: { reason: GateReason; sheet?: boolean }) {
  const c = useColors();
  const st = useStyles();
  const { bottom } = useSafeAreaInsets();
  const { title, text } = COPY[reason];
  const dismiss = () => {
    if (reason === 'mine') router.navigate('/patient');
    else if (router.canGoBack()) router.back();
    else router.replace('/patient');
  };
  const content = (
    <>
      <View style={st.lock}>
        <Icon ios="lock.open" md="lock_open" size={34} color={c.greenText} />
      </View>
      <Title style={st.title}>{title}</Title>
      <Body style={st.copy}>{text}</Body>
      <View style={st.actions}>
        <Button label="Hyr me email" variant="green" onPress={() => openLogin(reason)} />
        <Button label="Krijo llogari" variant="ghost" onPress={openRegister} />
        <Pressable accessibilityRole="button" onPress={dismiss}
          style={({ pressed }) => [st.dismiss, pressed && { opacity: 0.75 }]}>
          <Text style={st.dismissLabel} maxFontSizeMultiplier={1.4}>Jo tani</Text>
        </Pressable>
      </View>
    </>
  );

  if (sheet) return <SheetBody>{content}</SheetBody>;
  return (
    <ScrollView style={st.screen} contentContainerStyle={st.screenContent}
      contentInsetAdjustmentBehavior="automatic">
      <View style={[st.surface, { paddingBottom: bottom + space[16] }]}>
        {content}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.paper },
  screenContent: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: space[20] },
  surface: {
    backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: space[20], gap: space[12],
  },
  lock: { width: 64, height: 64, borderRadius: 20, backgroundColor: c.greenSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, lineHeight: 30 },
  copy: { color: c.muted },
  actions: { gap: space[12], marginTop: space[8] },
  dismiss: { minHeight: touch.min, minWidth: touch.min, alignItems: 'center', justifyContent: 'center', padding: space[8] },
  dismissLabel: { ...type.body, fontFamily: f.bodyBold, color: c.muted, textAlign: 'center' },
}));
