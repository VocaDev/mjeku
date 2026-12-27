// The one place where the QR is drawn.
import { View } from 'react-native';
import QR from 'react-native-qrcode-svg';

import { useColors } from '@/theme';

/** A screen that mentions the QR asks this first. */
export const CAN_DRAW_QR: boolean = true;

/**
 * Shows nothing without a value. Never a made-up code. Put it on `<Ground on="panel">`, which is white in the dark too: a
 * scanner needs dark on light and an empty edge around it.
 */
export function QrCode({ value, size = 188 }: {
  /** `pickupQrPayload(reservation)`, or null when there is none. */
  value: string | null;
  size?: number;
}) {
  const c = useColors();
  if (!value || !CAN_DRAW_QR) return null;
  return (
    <View style={{ alignSelf: 'center', marginVertical: 8 }} accessible role="img" accessibilityLabel="Kodi QR i marrjes">
      <QR value={value} size={size} ecl="M" color={c.ink} backgroundColor={c.page} />
    </View>
  );
}
