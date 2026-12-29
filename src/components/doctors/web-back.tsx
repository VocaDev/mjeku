import { router, type Href } from 'expo-router';
import { Platform } from 'react-native';

import { HeaderAction } from '@/components/ui';

/** Header options: the web has no back button on a page opened by its address. Phones keep their own. */
export const webBack = (home: Href) => (Platform.OS === 'web' ? {
  headerBackVisible: false,
  headerLeft: () => (
    <HeaderAction icon={{ ios: 'arrow.backward', md: 'arrow_back' }} accessibilityLabel="Kthehu"
      onPress={() => (router.canGoBack() ? router.back() : router.replace(home))} />
  ),
} : {});
