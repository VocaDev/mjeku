import { router } from 'expo-router';

import { useAuth } from '@/auth/AuthContext';
import { openLogin } from '@/auth/gate';
import { HeaderAction } from '@/components/ui';
import { getUnreadCount, recipientOf } from '@/data/api';
import { useQuery } from '@/lib/useApi';

/**
 * The bell in a header: opens the person's notifications, with a dot when some are unread.
 * For a guest it asks to sign in first.
 */
export function NotificationsButton() {
  const { user } = useAuth();
  const who = user ? recipientOf(user) : null;
  const { data } = useQuery(async () => ({ who, count: who ? await getUnreadCount(who) : 0 }), [who]);
  const unread = data?.who === who ? data.count : 0;
  return (
    <HeaderAction
      icon={{ ios: 'bell', md: 'notifications' }}
      badge={unread > 0}
      accessibilityLabel={unread ? `Njoftimet, ${unread} ${unread === 1 ? 'i palexuar' : 'të palexuara'}` : 'Njoftimet'}
      onPress={() => {
        if (user) router.push(`/${user.role}/notifications`);
        else openLogin('notifications', '/patient/notifications');
      }}
    />
  );
}
