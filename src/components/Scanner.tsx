// Full-screen camera scanner for one code: the QR of a pickup ticket, or the barcode on a pack.
// Render it only while it is open: `{scanning ? <Scanner mode="barcode" onScan={…} onClose={…} /> : null}`. That is also
// when the camera permission is asked, and when the camera stops.
import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field } from '@/components/Field';
import { Body, Button, ButtonPair, Ground, Notice, StatusText, Title } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { palettes, radius, space, touch, type, useColors } from '@/theme';

type Mode = 'qr' | 'barcode';

/** What to say when a code is of no use here. Nothing, when it was taken: then the parent closes the scanner. */
type ScanAnswer = void | string;

export type ScannerProps = {
  mode: Mode;
  /**
   * Called once per code, also for one typed by hand (4 digits for `qr`, 8 to 14 for `barcode`). While it runs, and after
   * it, nothing else is scanned. Return a sentence to refuse the code: it is shown, and scanning goes on.
   */
  onScan: (text: string) => ScanAnswer | Promise<ScanAnswer>;
  onClose: () => void;
  /** The screen has its own keypad: "Shkruaj kodin" calls this instead of showing the built-in field. */
  onType?: () => void;
  /** What the last scan did, when the scanner opens again for the next one: "U shtuan 20 kuti Paracetamol". */
  done?: string;
};

const TYPES: Record<Mode, BarcodeType[]> = { qr: ['qr'], barcode: ['ean13', 'ean8', 'upc_a'] };

const COPY = {
  qr: {
    title: 'Skano QR-në',
    hint: 'Mbaje brenda kornizës QR-në që tregon pacienti.',
    type: 'Shkruaj kodin',
    label: 'Kodi me 4 shifra',
    submit: 'Kërko rezervimin',
    valid: /^\d{4}$/,
    wrong: 'Kodi ka 4 shifra.',
    max: 4,
  },
  barcode: {
    title: 'Skano barkodin',
    hint: 'Mbaje brenda kornizës barkodin e kutisë.',
    type: 'Shkruaj numrin',
    label: 'Numri nën barkod',
    submit: 'Kërko barin',
    valid: /^\d{8,14}$/,
    wrong: 'Numri ka 8 deri 14 shifra.',
    max: 14,
  },
} as const;

/** The same pack reads as 12 digits on Android and 13 on iOS (UPC-A is an EAN-13 that starts with 0). Always keep 13. */
const normalize = (mode: Mode, text: string) => (mode === 'barcode' && /^\d{12}$/.test(text) ? `0${text}` : text);

/** A refused code is still in front of the camera: it is not read again for this long. */
const REPEAT_MS = 4000;

export function Scanner({ mode, onScan, onClose, onType, done }: ScannerProps) {
  const reduced = useReducedMotion();
  // Browsers mostly can't read codes from a camera, so there the number is typed.
  const [typing, setTyping] = useState(Platform.OS === 'web');
  const [note, setNote] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const refused = useRef<{ text: string; at: number }>(undefined);

  const submit = async (raw: string, typed: boolean) => {
    const text = normalize(mode, raw.trim());
    if (locked.current) return;
    if (!typed && refused.current?.text === text && Date.now() - refused.current.at < REPEAT_MS) return;
    locked.current = true;
    haptic.tick();
    setBusy(true);
    setMessage(undefined);
    let answer: ScanAnswer;
    try {
      answer = await onScan(text);
    } catch {
      answer = 'Kodi nuk u kontrollua. Provo përsëri.';
    }
    setBusy(false);
    if (typeof answer !== 'string') return;
    haptic.error();
    refused.current = { text, at: Date.now() };
    setMessage(answer);
    locked.current = false;
  };

  const startTyping = (why?: string) => {
    setMessage(undefined);
    setNote(why);
    if (onType && !why) onType();
    else setTyping(true);
  };

  return (
    <Modal visible animationType={reduced ? 'none' : 'slide'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {typing ? (
        <Typed mode={mode} note={note} message={message} busy={busy} onClose={onClose} onSubmit={(text) => void submit(text, true)}
          onCamera={Platform.OS === 'web' || note ? undefined : () => { setMessage(undefined); setTyping(false); }} />
      ) : (
        <Camera mode={mode} done={done} message={message} busy={busy} onClose={onClose} onText={(text) => void submit(text, false)}
          onType={startTyping} />
      )}
    </Modal>
  );
}

function Camera({ mode, done, message, busy, onText, onType, onClose }: {
  mode: Mode; done?: string; message?: string; busy: boolean; onText: (text: string) => void; onType: (why?: string) => void; onClose: () => void;
}) {
  const copy = COPY[mode];
  const insets = useSafeAreaInsets();
  const [permission, request, check] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    if (!permission || permission.granted || asked.current || permission.status !== 'undetermined') return;
    asked.current = true;
    void request();
  }, [permission, request]);

  // Back from the phone's Settings, where the permission may have been given.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') void check(); });
    return () => listener.remove();
  }, [check]);

  const denied = permission?.status === 'denied';
  return (
    <Ground on="block" style={{ flex: 1 }}>
      <StatusBar style="light" />
      <View style={[styles.top, { paddingTop: insets.top + space[8] }]}>
        <Button label="Mbyll" variant="text" size="small" icon={{ ios: 'xmark', md: 'close' }} onPress={onClose} />
        {permission?.granted ? (
          <Button label={torch ? 'Fike dritën' : 'Ndize dritën'} variant="text" size="small" onPress={() => setTorch((on) => !on)}
            icon={torch ? { ios: 'flashlight.off.fill', md: 'flashlight_off' } : { ios: 'flashlight.on.fill', md: 'flashlight_on' }} />
        ) : null}
      </View>
      {permission?.granted ? (
        <View style={styles.camera}>
          <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: TYPES[mode] }} onBarcodeScanned={busy ? undefined : ({ data }) => onText(data)}
            onMountError={() => onType('Kamera nuk u hap. Shkruaje me dorë.')} />
          <View pointerEvents="none" aria-hidden style={[styles.frame, mode === 'qr' ? styles.square : styles.wide]} />
        </View>
      ) : (
        <View style={styles.camera}>{denied ? null : <Loading />}</View>
      )}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + space[20] }]}>
        {done && !message ? <StatusText tone="ok" label={done} /> : null}
        <Title>{denied ? 'Kamera është e fikur për Mjekun' : copy.title}</Title>
        {message ? <Notice tone="warn" text={message} /> : (
          <Body>{busy ? 'Po kontrollohet…' : denied ? 'Lejoje kamerën, ose vazhdo pa të.' : copy.hint}</Body>
        )}
        <ButtonPair>
          {denied ? (
            <Button label={permission.canAskAgain ? 'Lejo kamerën' : 'Hap Cilësimet'} variant="green"
              onPress={() => void (permission.canAskAgain ? request() : Linking.openSettings())} />
          ) : null}
          <Button label={copy.type} variant="outline" onPress={() => onType()} />
        </ButtonPair>
      </View>
    </Ground>
  );
}

function Loading() {
  const c = useColors();
  return <ActivityIndicator accessibilityLabel="Po hapet kamera" color={c.ink} />;
}

function Typed({ mode, note, message, busy, onSubmit, onCamera, onClose }: {
  mode: Mode; note?: string; message?: string; busy: boolean; onSubmit: (text: string) => void; onCamera?: () => void; onClose: () => void;
}) {
  const c = useColors();
  const copy = COPY[mode];
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  const send = () => {
    if (copy.valid.test(text)) onSubmit(text);
    else setWrong(true);
  };
  return (
    <ScrollView style={{ backgroundColor: c.page }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={[styles.typed, { paddingTop: insets.top + space[8], paddingBottom: insets.bottom + space[20] }]}>
      <View style={styles.start}>
        <Button label="Mbyll" variant="text" size="small" icon={{ ios: 'xmark', md: 'close' }} onPress={onClose} />
      </View>
      <Title>{copy.type}</Title>
      {note ? <Body style={{ color: c.secondary }}>{note}</Body> : null}
      <Field label={copy.label} value={text} autoFocus inputMode="numeric" keyboardType="number-pad" returnKeyType="search"
        maxLength={copy.max} autoComplete="off" error={wrong ? copy.wrong : undefined} onSubmitEditing={send}
        onChangeText={(next) => { setText(next.replace(/\D/g, '')); setWrong(false); }} style={type.number} />
      {message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[type.body, { color: c.red }]}>{message}</Text> : null}
      <Button label={copy.submit} variant="green" busy={busy} onPress={send} />
      {onCamera ? <Button label="Përdor kamerën" variant="tonal" icon={{ ios: 'camera', md: 'photo_camera' }} onPress={onCamera} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: space[12], minHeight: touch.row, paddingHorizontal: space[20], paddingBottom: space[8] },
  camera: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: space[32] },
  // Always white: it lies on the picture of the camera.
  frame: { width: '100%', borderWidth: 3, borderColor: palettes.light.surface, borderRadius: radius.panel, borderCurve: 'continuous' },
  square: { maxWidth: 260, aspectRatio: 1 },
  wide: { maxWidth: 320, aspectRatio: 1.8 },
  bottom: { paddingHorizontal: space[20], paddingTop: space[20], gap: space[12] },
  start: { alignSelf: 'flex-start' },
  typed: { flexGrow: 1, paddingHorizontal: space[20], gap: space[16] },
});
