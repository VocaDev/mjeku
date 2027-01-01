// The uploaded licence, as the admin checks it: a photo on the page (tap for full screen), a PDF opened in the browser.
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorState, LoadingRows, Meta, Notice } from '@/components/ui';
import { Pressable } from '@/components/ui/press';
import type { LicenseFile } from '@/data/api';
import { makeStyles, radius, space, useColors } from '@/theme';

/** `file` is undefined while it loads, and null when the owner has not uploaded it. */
export function LicenseViewer({ file, error, refresh, fileName }: {
  file: LicenseFile | null | undefined; error: unknown; refresh: () => unknown; fileName: string;
}) {
  const c = useColors();
  const st = useStyles();
  const [full, setFull] = useState(false);
  const [broken, setBroken] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);

  if (file === undefined) {
    return error
      ? <ErrorState title="Licenca nuk u hap" onRetry={() => void refresh()} />
      : <LoadingRows count={1} leading="thumb" />;
  }
  if (file === null) {
    return <Notice tone="warn" text="Licenca nuk është ngarkuar ende. Pronari e ngarkon nga llogaria e vet." />;
  }
  if (!file.url) {
    return <Meta>{fileName}. Provë: ky regjistrim nuk ka skedar të vërtetë për ta parë.</Meta>;
  }

  const url = file.url;
  const openPdf = async () => {
    setOpenFailed(false);
    try {
      await WebBrowser.openBrowserAsync(url);
    } catch {
      setOpenFailed(true);
    }
  };

  if (file.mimeType === 'application/pdf') {
    return (
      <>
        <Meta>{fileName}</Meta>
        <Button label="Hape PDF-në" variant="tonal" icon={{ ios: 'doc', md: 'description' }} onPress={() => void openPdf()} />
        {openFailed ? <Notice tone="error" text="PDF-ja nuk u hap në këtë pajisje." /> : null}
      </>
    );
  }

  if (broken) {
    return (
      <Notice tone="error" text="Fotoja nuk u ngarkua." actionLabel="Provo përsëri"
        onAction={() => { setBroken(false); void refresh(); }} />
    );
  }

  return (
    <>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Licenca ${fileName}, hape në ekran të plotë`}
        onPress={() => setFull(true)} style={st.frame}>
        <Image source={{ uri: url }} style={st.photo} contentFit="contain" onError={() => setBroken(true)} />
      </Pressable>
      <Meta>Prek foton për ta parë të madhe.</Meta>
      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)}>
        <SafeAreaView style={[st.full, { backgroundColor: c.page }]}>
          <View style={st.photo}>
            <Image source={{ uri: url }} style={st.photo} contentFit="contain" />
          </View>
          <Button label="Mbyll" variant="tonal" onPress={() => setFull(false)} />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    frame: {
      height: 280, borderWidth: 1, borderColor: c.hairline, borderRadius: radius.control, borderCurve: 'continuous',
      backgroundColor: c.surface, overflow: 'hidden',
    },
    photo: { flex: 1, width: '100%' },
    full: { flex: 1, padding: space[20], gap: space[16] },
  }),
);
