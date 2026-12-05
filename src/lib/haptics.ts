// Haptics used sparingly, the way iOS apps do: selection ticks, success / error on outcomes.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const on = Platform.OS === 'ios' || Platform.OS === 'android';
const safe = (p: Promise<void>) => p.catch(() => {});

export const haptic = {
  /** Picking a chip, slot, segment or stepper value. */
  tick: () => on && safe(Haptics.selectionAsync()),
  /** Like, small confirmations. */
  light: () => on && safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Reservation made, appointment booked, handover done. */
  success: () => on && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Wrong code, nothing found. */
  error: () => on && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  warning: () => on && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
