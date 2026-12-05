import { router, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { showToast, usePendingKeys } from '@/components/Toast';
import { Button, Card, Empty, ErrorState, Muted, Pill, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { listNotifications, markAllNotificationsRead, markNotificationRead, recipientOf, startOfDay, type AppNotification } from '@/data/api';
import { timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, type, useColors } from '@/theme';

const readKey = (id: string) => 'doctor:notification:' + id;
const READ_ERROR = 'Njoftimet nuk u përditësuan. Provo përsëri.';

export default function DoctorNotifications() {
  const c = useColors();
  const st = useStyles();
  const who = recipientOf(useUser());
  const today = startOfDay(useNow());
  const pending = usePendingKeys();
  const { data, error, refresh } = useQuery(() => listNotifications(who), [who]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const list = (data ?? []).map((n) => pending.has(readKey(n.id)) ? { ...n, read: true } : n);
  const unread = list.filter((n) => !n.read);
  const todays = list.filter((n) => n.at >= today);
  const earlier = list.filter((n) => n.at < today);

  function open(n: AppNotification) {
    haptic.tick();
    if (!n.read) showToast({
      message: 'Njoftimi u shënua si i lexuar',
      pendingKeys: [readKey(n.id)],
      commit: async () => {
        try {
          const result = await markNotificationRead(n.id);
          if (result !== 'ok') return READ_ERROR;
        } catch {
          return READ_ERROR;
        }
      },
    });
    if (n.route) router.push(n.route as Href);
  }

  function readAll() {
    haptic.light();
    showToast({
      message: 'Njoftimet u shënuan si të lexuara',
      pendingKeys: unread.map((n) => readKey(n.id)),
      commit: async () => {
        try {
          await markAllNotificationsRead(who);
        } catch {
          return READ_ERROR;
        }
      },
    });
  }

  function row(n: AppNotification) {
    return (
      <Card key={n.id} onPress={n.route || !n.read ? () => open(n) : undefined}
        accessibilityLabel={n.title + '. ' + n.body + (n.read ? '' : ' I palexuar.')} style={st.card}>
        <View style={st.heading}>
          <Text style={st.title}>{n.title}</Text>
          {n.read ? null : <Pill label="I palexuar" color={c.blueText} bg={c.blueSoft} />}
        </View>
        <Text style={st.body}>{n.body}</Text>
        <Muted>{timeAgo(n.at)}</Muted>
      </Card>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      {!data ? (
        error ? <ErrorState actionVariant="blue" text="Njoftimet nuk u ngarkuan." onRetry={() => void onRefresh()} />
          : <><Skeleton lines={2} /><Skeleton lines={2} /></>
      ) : !list.length ? (
        <Empty actionVariant="blue" title="Asnjë njoftim" text="Këtu shfaqen përditësimet për terminet dhe profilin."
          actionLabel="Rifresko" onAction={() => void onRefresh()} />
      ) : (
        <>
          {unread.length ? <Button label="Shëno të gjitha si të lexuara" variant="ghost" onPress={readAll} /> : null}
          {todays.length ? <SectionTitle>Sot</SectionTitle> : null}
          {todays.map(row)}
          {earlier.length ? <SectionTitle>Më herët</SectionTitle> : null}
          {earlier.map(row)}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  card: { gap: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  title: { ...type.body, color: c.ink, fontFamily: f.bodyBold, flexShrink: 1 },
  body: { ...type.body, color: c.ink },
}));
