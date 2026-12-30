// What the patient's way to a doctor shares: the free times, the favourites and the calendar file.
import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { useState } from 'react';
import { Platform } from 'react-native';

import { HeaderAction } from '@/components/ui';
import { listFavorites, listFreeSlots, setFavorite, startOfDay, type Appointment, type Doctor } from '@/data/api';
import { attempt } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { bookingDays, dayPhrase, weekdayName } from './dates';
import { endOf, stillFree } from './day';

export { bookingDays, dayPhrase, longDate as bookingDate } from './dates';

/** The appointment that is being moved, as route parameters: its id and the time it has now. */
export type MoveParams = { move?: string; from?: string };

/** Three free times as close as possible to one that was just taken: on the same day, else on the next day that has any. */
export async function timesLike(doctorId: string, taken: number, today: number) {
  const free = async (day: number) => stillFree(await listFreeSlots(doctorId, day), Date.now()).filter((t) => t !== taken);
  const same = await free(startOfDay(taken));
  if (same.length) return same.sort((a, b) => Math.abs(a - taken) - Math.abs(b - taken)).slice(0, 3).sort((a, b) => a - b);
  for (const day of bookingDays(today)) {
    const slots = await free(day);
    if (slots.length) return slots.slice(0, 3);
  }
  return [];
}

/** The day before a row of times: "Sot", "Nesër", "E martë". */
export const dayWord = (t: number, today: number) => {
  const phrase = dayPhrase(t, today);
  return phrase === 'sot' ? 'Sot' : phrase === 'nesër' ? 'Nesër' : weekdayName(t);
};

/** "Mjeke familjare" → "mjeke familjare", but "ORL" stays. */
export const inSentence = (words: string) => (/^\p{Lu}[\p{Ll} ]/u.test(words) ? words[0].toLowerCase() + words.slice(1) : words);

/** "Vizita 15 €", or nothing when the doctor gave no price. */
export const priceLabel = (doctor: Pick<Doctor, 'price'>) => (doctor.price > 0 ? `Vizita ${doctor.price}\u00a0€` : undefined);

/** The ids of the doctors this person saved. */
export function useFavoriteDoctors() {
  const { data } = useQuery(async () => new Set((await listFavorites()).filter((f) => f.kind === 'doctor').map((f) => f.targetId)), []);
  return data;
}

/** The heart in the header of a doctor: one tap, no message. Saved doctors come first in "Mjekët". */
export function FavoriteDoctor({ doctorId, name }: { doctorId: string; name: string }) {
  const saved = useFavoriteDoctors()?.has(doctorId);
  const [next, setNext] = useState<boolean>();
  if (saved === undefined) return null;
  const on = next ?? saved;
  return (
    <HeaderAction icon={{ ios: on ? 'heart.fill' : 'heart', md: on ? 'heart_check' : 'favorite' }}
      accessibilityLabel={on ? `Hiqe ${name} nga mjekët e tu` : `Ruaje ${name} te mjekët e tu`}
      onPress={() => {
        haptic.tick();
        setNext(!on);
        // When it is not saved the heart goes back by itself.
        void attempt(() => setFavorite('doctor', doctorId, !on)).then(() => setNext(undefined));
      }} />
  );
}

/** Opens the phone's calendar with the appointment filled in. Throws when it cannot be opened. */
export async function addToCalendar(appointment: Appointment, doctor: Doctor) {
  const event = {
    title: `Vizitë: ${doctor.name}${appointment.bookedBy ? `, për ${appointment.patientName}` : ''}`,
    location: `${doctor.clinic}, ${doctor.address}`,
    startDate: new Date(appointment.start),
    endDate: new Date(endOf(appointment)),
    notes: appointment.reason || undefined,
  };
  if (Platform.OS === 'web') downloadCalendar({ id: appointment.id, ...event });
  else await createEventInCalendarAsync(event);
}

/** Web only: there is no calendar app to open, so the appointment is handed over as a calendar file. */
function downloadCalendar(event: { id: string; title: string; startDate: Date; endDate: Date; location: string; notes?: string }) {
  const timestamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/[;,]/g, '\\$&');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mjeku//Terminet//SQ', 'BEGIN:VEVENT',
    `UID:${escape(event.id)}@mjeku`,
    `DTSTAMP:${timestamp(new Date())}`,
    `DTSTART:${timestamp(event.startDate)}`, `DTEND:${timestamp(event.endDate)}`,
    `SUMMARY:${escape(event.title)}`, `LOCATION:${escape(event.location)}`,
    ...(event.notes ? [`DESCRIPTION:${escape(event.notes)}`] : []),
    'END:VEVENT', 'END:VCALENDAR', '',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'termini.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
