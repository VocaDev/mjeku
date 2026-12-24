import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { openLogin } from '@/auth/gate';
import { Icon } from '@/components/ui';
import { getUnreadCount, recipientOf } from '@/data/api';
import { useQuery } from '@/lib/useApi';
import { touch, useColors } from '@/theme';

/**
 * The bell in a header: opens the person's notifications, with a dot when some are unread.
 * For a guest it asks to sign in first.
 */
export function NotificationsButton() {
  const c = useColors();
  const { user } = useAuth();
  const who = user ? recipientOf(user) : null;
  const { data } = useQuery(async () => ({ who, count: who ? await getUnreadCount(who) : 0 }), [who]);
  const unread = data?.who === who ? data.count : 0;
  return (
    <Pressable
      onPress={() => {
        if (user) router.push(`/${user.role}/notifications`);
        else openLogin('notifications', '/patient/notifications');
      }}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Njoftimet, ${unread} të palexuara` : 'Njoftimet'}
      style={({ pressed }) => ({
        minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center',
        opacity: pressed ? 0.75 : 1,
      })}>
      <Icon ios={unread ? 'bell.badge.fill' : 'bell'} md="notifications" size={24} color={c.ink} />
      {unread ? (
        <View
          style={{
            position: 'absolute',
            top: 9,
            right: 9,
            width: 10,
            height: 10,
            borderRadius: 5, borderCurve: 'continuous',
            backgroundColor: c.red,
            borderWidth: 1.5,
            borderColor: c.paper,
          }}
        />
      ) : null}
    </Pressable>
  );
}
