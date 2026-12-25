import { Image } from 'expo-image';
import { SymbolView, type AndroidSymbol, type SFSymbol, type SymbolViewProps } from 'expo-symbols';
import medium from 'expo-symbols/androidWeights/medium';
import type { ColorValue } from 'react-native';

import { useColors } from '@/theme';

/** The two names of one icon: SF Symbol on iOS, Material Symbol on Android and the web. */
export type IconName = { ios: SFSymbol; md: AndroidSymbol };

const iconWeight = { ios: 'medium', android: medium } satisfies SymbolViewProps['weight'];

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <Image
      source={require('../../../assets/images/logo-mark.svg')}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityLabel=""
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    />
  );
}

/** SF Symbol on iOS, Material Symbol on Android and web. Always hidden from screen readers: the text says it. */
export function Icon({
  ios,
  md,
  size = 22,
  color,
  weight = iconWeight,
}: IconName & {
  size?: number;
  color?: ColorValue;
  weight?: SymbolViewProps['weight'];
}) {
  const c = useColors();
  return <SymbolView name={{ ios, android: md, web: md }} size={size} tintColor={color ?? c.ink} weight={weight} aria-hidden />;
}
