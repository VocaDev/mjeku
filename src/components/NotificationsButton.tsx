import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Icon } from '@/components/ui';
import { getUnreadCount, recipientOf } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { useColors } from '@/theme';

/** The bell in a header: opens the person's notifications, with a dot when some are unread. */
export function NotificationsButton() {
  const c = useColors();
  const user = useUser();
  const who = recipientOf(user);
  const { data: unread = 0 } = useQuery(() => getUnreadCount(who), [who]);
  return (
    <Pressable
      onPress={() => router.push(`/${user.role}/notifications`)}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Njoftimet, ${unread} të palexuara` : 'Njoftimet'}
      style={{ padding: 4 }}>
      <Icon ios={unread ? 'bell.badge.fill' : 'bell'} md="notifications" size={24} color={c.ink} />
      {unread ? (
        <View
          style={{
            position: 'absolute',
            top: 2,
            right: 2,
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: c.red,
            borderWidth: 1.5,
            borderColor: c.paper,
          }}
        />
      ) : null}
    </Pressable>
  );
}
