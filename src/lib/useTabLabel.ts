import { Platform, useWindowDimensions } from 'react-native';

import { tabLabelSize } from '@/lib/tabLabel';
import { type } from '@/theme';

/** The text style of the bottom menu's names. On Android the size leaves room for the longest one (see tabLabel.ts). */
export function useTabLabel(names: readonly string[]) {
  const { width, fontScale } = useWindowDimensions();
  const base = type.tabLabel.fontSize;
  return { ...type.tabLabel, fontSize: Platform.OS === 'android' ? tabLabelSize(names, base, width, fontScale) : base };
}
