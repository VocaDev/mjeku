// In-app notifications (MVP 8): a list per person, fed by reservations, requests, appointments and verification.
// One screen for every role; each role has a thin route file that re-exports it.
import { router, type Href } from 'expo-router';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Button, Card, Empty, Icon, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  recipientOf,
  startOfDay,
  type AppNotification,
  type NotificationKind,
} from '@/data/api';
import { timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

const ICON: Record<NotificationKind, { ios: SFSymbol; md: AndroidSymbol }> = {
  reservation: { ios: 'qrcode', md: 'qr_code_2' },
  request: { ios: 'megaphone.fill', md: 'campaign' },
  appointment: { ios: 'calendar', md: 'calendar_month' },
  verification: { ios: 'checkmark.seal.fill', md: 'verified' },
  info: { ios: 'info.circle.fill', md: 'info' },
};

export default function NotificationsScreen() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const who = recipientOf(user);
  const { data, refresh } = useQuery(() => listNotifications(who), [who]);
  const { refreshing, onRefresh } = useRefresh(refresh);

  const list = data ?? [];
  const unread = list.filter((n) => !n.read).length;
  const today = startOfDay();
  const todays = list.filter((n) => n.at >= today);
  const earlier = list.filter((n) => n.at < today);

  const open = (n: AppNotification) => {
    haptic.tick();
    void markNotificationRead(n.id);
    if (n.route) router.push(n.route as Href);
  };

  const row = (n: AppNotification) => {
    const icon = ICON[n.kind];
    return (
      <Card key={n.id} onPress={() => open(n)} accessibilityLabel={`${n.title}. ${n.body}`} style={st.row}>
        <View style={[st.icon, { backgroundColor: n.read ? c.line : c.greenSoft }]}>
          <Icon ios={icon.ios} md={icon.md} size={20} color={n.read ? c.muted : c.green} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={st.titleRow}>
            <Text style={[st.title, n.read && { fontFamily: f.body }]} numberOfLines={1}>
              {n.title}
            </Text>
            {n.read ? null : <View style={[st.dot, { backgroundColor: c.red }]} />}
          </View>
          <Text style={st.body}>{n.body}</Text>
          <Muted style={{ fontSize: 13 }}>{timeAgo(n.at)}</Muted>
        </View>
      </Card>
    );
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      {!data ? (
        <>
          <Skeleton lines={2} />
          <Skeleton lines={2} />
        </>
      ) : null}

      {unread ? (
        <Button
          label="Shëno të gjitha si të lexuara"
          small
          variant="ghost"
          onPress={() => {
            haptic.light();
            void markAllNotificationsRead(who);
          }}
        />
      ) : null}

      {data && !list.length ? (
        <Empty
          title="Asnjë njoftim"
          text="Kur një rezervim, kërkesë ose termin ndryshon, e shikon këtu."
        />
      ) : null}

      {todays.length ? <SectionTitle>Sot</SectionTitle> : null}
      {todays.map(row)}
      {earlier.length ? <SectionTitle>Më herët</SectionTitle> : null}
      {earlier.map(row)}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink, flexShrink: 1 },
    dot: { width: 9, height: 9, borderRadius: 5 },
    body: { fontFamily: f.body, fontSize: 15, lineHeight: 21, color: c.ink },
  }),
);
