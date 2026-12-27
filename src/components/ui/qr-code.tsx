// The one place where the QR is drawn. `react-native-qrcode-svg` comes with PR #17. Once it is in package.json, change this
// file only (the ticket already leaves the right place for it):
//
//   import QR from 'react-native-qrcode-svg';
//   export const CAN_DRAW_QR = true;
//   … return value ? <View …><QR value={value} size={size} ecl="M" color={QR_INK} backgroundColor="#FFFFFF" /></View> : null;

/** False until the library is here. A screen that mentions the QR asks this first. */
export const CAN_DRAW_QR: boolean = false;

/** Shows nothing without a value, and nothing while it can't be drawn. Never a made-up code. */
export function QrCode({ value }: {
  /** `pickupQrPayload(reservation)`, or null when this person may not show it. */
  value: string | null;
  size?: number;
}) {
  if (!value || !CAN_DRAW_QR) return null;
  return null;
}
