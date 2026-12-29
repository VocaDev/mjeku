// The notifications list of every role: by day, the unread ones marked by a dot and the words "E re" (never by colour
// alone), and a tap opens the screen the notification is about.
import { router, Stack, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import {
  Button, EmptyState, ErrorState, Group, HeaderAction, LoadingRows, Notice, OfflineNote, Row, Screen, Section, StatusText,
} from '@/components/ui';
import {
  listNotifications, markAllNotificationsRead, markNotificationRead, recipientOf, startOfDay,
  type AppNotification, type User,
} from '@/data/api';
import { dayLabel, hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { useColors } from '@/theme';

const EMPTY_TEXT = {
  patient: 'Njoftimet për rezervimet, kërkesat dhe terminet shfaqen këtu.',
  pharmacy: 'Kërkesat e reja dhe ndryshimet në rezervime shfaqen këtu.',
  doctor: 'Terminet e reja dhe të anuluara shfaqen këtu.',
  admin: 'Kërkesat e reja për verifikim shfaqen këtu.',
};

export function NotificationsHeader({ role }: { role: User['role'] }) {
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/${role}`);
  };
  return <Stack.Screen options={{
    headerShown: true,
    title: 'Njoftimet',
    headerBackVisible: false,
    headerLeft: () => <HeaderAction icon={{ ios: 'chevron.left', md: 'arrow_back' }} accessibilityLabel="Kthehu" onPress={back} />,
  }} />;
}

export default function NotificationsScreen() {
  const user = useUser();
  return <NotificationsList key={recipientOf(user)} user={user} />;
}

/** "Sot", "Dje", then the day itself. */
function dayTitle(day: number, today: number) {
  const ago = Math.round((today - day) / 86_400_000);
  return ago === 0 ? 'Sot' : ago === 1 ? 'Dje' : dayLabel(day);
}

function byDay(list: AppNotification[], today: number) {
  const days: { day: number; title: string; rows: AppNotification[] }[] = [];
  for (const n of [...list].sort((a, b) => b.at - a.at)) {
    const day = startOfDay(n.at);
    const last = days[days.length - 1];
    if (last?.day === day) last.rows.push(n);
    else days.push({ day, title: dayTitle(day, today), rows: [n] });
  }
  return days;
}

function NotificationsList({ user }: { user: User }) {
  const c = useColors();
  const who = recipientOf(user);
  const today = startOfDay(useNow());
  const { data, error, refresh } = useQuery(() => listNotifications(who), [who]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const marking = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // A notification only opens the person's own area.
  const routeOf = (n: AppNotification) =>
    n.route?.split(/[/?#]/)[1] === user.role ? (n.route as Href) : undefined;

  const write = async (work: () => Promise<unknown>) => {
    setFailed(false);
    try {
      const result = await work();
      if (typeof result === 'string' && result !== 'ok') setFailed(true);
    } catch {
      setFailed(true);
    }
  };

  const open = (n: AppNotification) => {
    haptic.tick();
    if (!n.read) void write(() => markNotificationRead(n.id));
    const route = routeOf(n);
    if (route) router.push(route);
  };

  const readAll = async () => {
    if (marking.current) return;
    marking.current = true;
    setBusy(true);
    haptic.light();
    await write(() => markAllNotificationsRead(who));
    await refresh();
    marking.current = false;
    setBusy(false);
  };

  const unread = data?.some((n) => !n.read);

  return (
    <>
      <NotificationsHeader role={user.role} />
      <Screen refreshing={refreshing} onRefresh={onRefresh}>
        {data && error ? <OfflineNote onRetry={onRefresh} /> : null}
        {!data ? (error ? <ErrorState text="Njoftimet nuk u ngarkuan." onRetry={onRefresh} /> : <LoadingRows count={5} />) : null}
        {data && !data.length ? <EmptyState title="Asnjë njoftim" text={EMPTY_TEXT[user.role]} /> : null}

        {failed ? <Notice tone="error" text="Nuk u shënua si i lexuar. Provo përsëri." /> : null}
        {unread ? (
          <Button label="Shëno të gjitha si të lexuara" variant="text" size="small" busy={busy} style={styles.readAll}
            onPress={() => void readAll()} />
        ) : null}

        {byDay(data ?? [], today).map(({ day, title, rows }) => (
          <Section key={day} title={title}>
            <Group>
              {rows.map((n) => (
                <Row
                  key={n.id}
                  align="top"
                  quiet={n.read}
                  leading={<View aria-hidden style={[styles.dot, !n.read && { backgroundColor: c.green }]} />}
                  title={n.title}
                  meta={[n.body, hhmm(n.at)]}
                  status={n.read ? undefined : <StatusText tone="ok" icon={null} label="E re" />}
                  chevron={!!routeOf(n)}
                  onPress={routeOf(n) || !n.read ? () => open(n) : undefined}
                  accessibilityLabel={`${n.read ? '' : 'E re. '}${n.title}. ${n.body} ${title}, ora ${hhmm(n.at)}.`}
                />
              ))}
            </Group>
          </Section>
        ))}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  readAll: { alignSelf: 'flex-start' },
  // Level with the title's first line.
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 7 },
});
