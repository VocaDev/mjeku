import { router, Stack, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Button, Card, Empty, ErrorState, Icon, Muted, Notice, Pill, Screen, SectionTitle, Skeleton } from '@/components/ui';
import {
  listNotifications, markAllNotificationsRead, markNotificationRead, recipientOf, startOfDay,
  type AppNotification, type User,
} from '@/data/api';
import { timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { makeStyles, space, sys, type, useColors } from '@/theme';

const destinations = {
  patient: { home: '/patient', label: 'Kërko një bar', text: 'Njoftimet për barnat që kërkon, rezervimet dhe terminet shfaqen këtu.' },
  pharmacy: { home: '/pharmacy', label: 'Shiko kërkesat', text: 'Kërkesat e reja dhe ndryshimet në rezervime shfaqen këtu.' },
  doctor: { home: '/doctor', label: 'Shiko terminet', text: 'Kur caktohet ose anulohet një termin, e shikon këtu.' },
  admin: { home: '/admin', label: 'Shiko verifikimet', text: 'Kur ka një kërkesë për verifikim, e shikon këtu.' },
} as const;

export function NotificationsHeader({ role }: { role: User['role'] }) {
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace(destinations[role].home);
  };
  return <Stack.Screen options={{
    headerTitle: 'Njoftimet',
    headerBackVisible: false,
    headerLeft: () => <Button label="Kthehu" small variant="link" onPress={back}
      icon={<Icon ios="arrow.left" md="arrow_back" size={20} />} />,
  }} />;
}

export default function NotificationsScreen() {
  const user = useUser();
  return <NotificationsList key={recipientOf(user)} user={user} />;
}

function NotificationsList({ user }: { user: User }) {
  const c = useColors();
  const st = useStyles();
  const who = recipientOf(user);
  const { data, error, refresh } = useQuery(() => listNotifications(who), [who]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const inFlight = useRef(false);
  const [marking, setMarking] = useState(false);
  const [failed, setFailed] = useState(false);

  const list = data ?? [];
  const unread = list.some((n) => !n.read);
  const today = startOfDay();
  const todays = list.filter((n) => n.at >= today);
  const earlier = list.filter((n) => n.at < today);
  const destination = destinations[user.role];

  const mark = async (notification?: AppNotification) => {
    if (inFlight.current) return;
    haptic.tick();
    if (notification?.read) {
      if (notification.route) router.push(notification.route as Href);
      return;
    }
    inFlight.current = true;
    setMarking(true);
    setFailed(false);
    try {
      if (notification) {
        if (await markNotificationRead(notification.id) !== 'ok') {
          setFailed(true);
          return;
        }
        if (notification.route) router.push(notification.route as Href);
      } else {
        await markAllNotificationsRead(who);
      }
      await refresh();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setMarking(false);
    }
  };

  const row = (n: AppNotification) => (
    <Card key={n.id} onPress={!n.read || n.route ? () => void mark(n) : undefined}
      accessibilityLabel={`${n.read ? '' : 'E re. '}${n.title}. ${n.body}`}>
      <View style={st.titleRow}>
        <Text style={st.title} maxFontSizeMultiplier={1.4}>{n.title}</Text>
        {!n.read ? (
          <View style={st.unread}>
            <View aria-hidden style={st.dot} />
            <Pill label="E re" color={c.greenText} bg={c.greenSoft} />
          </View>
        ) : null}
      </View>
      <Text style={st.body}>{n.body}</Text>
      <Muted>{timeAgo(n.at)}</Muted>
    </Card>
  );

  return (
    <>
      <NotificationsHeader role={user.role} />
      <Screen refreshing={refreshing} onRefresh={onRefresh}>
        {!data ? (
          error ? <ErrorState onRetry={onRefresh} /> : <><Skeleton lines={2} /><Skeleton lines={2} /></>
        ) : null}

        {failed ? <Notice tone="error" text="Njoftimet nuk u shënuan si të lexuara. Provo përsëri." /> : null}

        {unread ? (
          <Button label="Shëno të gjitha si të lexuara" small variant="ghost"
            disabled={marking} onPress={() => void mark()} />
        ) : null}

        {data && !list.length ? (
          <Empty title="Asnjë njoftim" text={destination.text} actionLabel={destination.label}
            onAction={() => router.navigate(user.role === 'admin' ? '/admin/verify' : destination.home)} />
        ) : null}

        {todays.length ? <SectionTitle>Sot</SectionTitle> : null}
        {todays.map(row)}
        {earlier.length ? <SectionTitle>Më herët</SectionTitle> : null}
        {earlier.map(row)}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[8] },
  title: { ...type.body, ...sys.bold, color: c.ink, flexShrink: 1 },
  unread: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  dot: { width: 8, height: 8, borderRadius: 4, borderCurve: 'continuous', backgroundColor: c.green },
  body: { ...type.body, color: c.ink },
}));
