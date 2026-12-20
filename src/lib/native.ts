// Hand-offs to the phone: dialer, maps, share sheet, calendar, and the long-press action menu.
import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { ActionSheetIOS, Alert, Linking, Platform, Share } from 'react-native';

import { DATA_SOURCE } from '@/data/api';
import { haptic } from '@/lib/haptics';

export function call(phone: string) {
  Linking.openURL(`tel:${phone.replace(/\s/g, '')}`).catch(() =>
    Alert.alert('Nuk u hap telefoni', `Telefono në ${phone}.`),
  );
}

/** Demo addresses name no city, except the one outside Mitrovica ("Rr. Dardania 3, Vushtrri"). Real ones are used as given. */
const withCity = (address: string) =>
  DATA_SOURCE === 'demo' && !address.includes(',') ? `${address}, Mitrovicë` : address;

/** Opens Apple Maps on iOS, Google Maps (or any maps app) on Android. */
export function directions(name: string, address: string) {
  const q = encodeURIComponent(`${name}, ${withCity(address)}`);
  const url = Platform.select({
    ios: `maps://?q=${q}`,
    android: `geo:0,0?q=${q}`,
    default: `https://www.google.com/maps/search/?api=1&query=${q}`,
  });
  Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`));
}

export function share(message: string) {
  Share.share({ message }).catch(() => {});
}

export async function addToCalendar(event: { title: string; start: number; minutes?: number; location?: string; notes?: string }) {
  try {
    await createEventInCalendarAsync({
      title: event.title,
      startDate: new Date(event.start),
      endDate: new Date(event.start + (event.minutes ?? 30) * 60_000),
      location: event.location,
      notes: event.notes,
    });
  } catch {
    Alert.alert('Kalendari nuk u hap', 'Shtoje terminin me dorë në kalendarin tënd.');
  }
}

export type Action = { label: string; onPress: () => void; destructive?: boolean };

/** Long-press menu: native action sheet on iOS, dialog on Android. Every action also exists as a visible button. */
export function showActions(title: string, actions: Action[]) {
  haptic.light();
  if (Platform.OS === 'ios') {
    const labels = [...actions.map((a) => a.label), 'Anulo'];
    const destructive = actions.findIndex((a) => a.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: labels,
        cancelButtonIndex: labels.length - 1,
        destructiveButtonIndex: destructive >= 0 ? destructive : undefined,
      },
      (i) => actions[i]?.onPress(),
    );
    return;
  }
  Alert.alert(title, undefined, [
    ...actions.slice(0, 2).map((a) => ({
      text: a.label,
      onPress: a.onPress,
      style: a.destructive ? ('destructive' as const) : ('default' as const),
    })),
    { text: 'Anulo', style: 'cancel' as const },
  ]);
}
