// The browser's own time input, in the look of a small tonal button. See TimeField.tsx.
import { createElement } from 'react';

import { radius, touch, type, useColors, useIsDark } from '@/theme';

import type { TimeFieldProps } from './TimeField.types';

export function TimeField({ value, onChange, label }: TimeFieldProps) {
  const c = useColors();
  const dark = useIsDark();
  return createElement('input', {
    type: 'time',
    value,
    'aria-label': label,
    // An empty value is a half-typed time.
    onChange: (event: { target: { value: string } }) => event.target.value && onChange(event.target.value),
    style: {
      ...type.buttonSmall, lineHeight: '22px', fontVariantNumeric: 'tabular-nums', color: c.ink, colorScheme: dark ? 'dark' : 'light',
      boxSizing: 'border-box', minHeight: touch.hit, padding: '4px 12px', border: 'none', borderRadius: radius.rowButton, backgroundColor: c.raised,
    },
  });
}
