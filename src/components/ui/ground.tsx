import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { GroundContext, useColors, type GroundName } from '@/theme';

/**
 * A piece of the screen with another colour behind it. Everything inside takes the colours that read on it, so use the
 * normal components. Screens rarely need it: `NowBlock` and `TicketScreen` already are one.
 */
export function Ground({ on, children, style }: { on: GroundName; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <GroundContext value={on}>
      <Fill style={style}>{children}</Fill>
    </GroundContext>
  );
}

function Fill({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: useColors().page }, style]}>{children}</View>;
}
