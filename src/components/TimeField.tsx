// One time of day, chosen with the phone's own picker: the small wheel on iOS, the clock dialog on Android. On the web it
// is the browser's time input (TimeField.web.tsx).
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform } from 'react-native';

import { Button } from '@/components/ui';
import { hhmm } from '@/lib/format';
import { useColors, useIsDark } from '@/theme';

import type { TimeFieldProps } from './TimeField.types';

function dateOf(time: string) {
  const date = new Date();
  date.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0);
  return date;
}

export function TimeField({ value, onChange, label }: TimeFieldProps) {
  const c = useColors();
  const dark = useIsDark();
  const [open, setOpen] = useState(false);
  const picker = (
    <DateTimePicker mode="time" is24Hour locale="sq_AL" value={dateOf(value)} accentColor={c.green} themeVariant={dark ? 'dark' : 'light'}
      display={Platform.OS === 'ios' ? 'compact' : 'default'} positiveButton={{ label: 'Ruaje' }} negativeButton={{ label: 'Anulo' }}
      onDismiss={() => setOpen(false)}
      onValueChange={(_event, date) => {
        setOpen(false);
        onChange(hhmm(date.getTime()));
      }} />
  );
  if (Platform.OS === 'ios') return picker;
  return (
    <>
      <Button label={value} variant="tonal" size="small" accessibilityLabel={`${label}, ${value}`} accessibilityHint="Ndrysho orën" onPress={() => setOpen(true)} />
      {open ? picker : null}
    </>
  );
}
