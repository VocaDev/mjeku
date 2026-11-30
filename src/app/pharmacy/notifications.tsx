import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { closePharmacyScreen } from '@/components/PharmacyActions';
import { Body, Button, Card, Empty, ErrorState, Muted, Notice, Pill, Screen, SectionTitle, Skeleton, Title } from '@/components/ui';
import { listNotifications, markAllNotificationsRead, markNotificationRead, recipientOf, startOfDay, type AppNotification } from '@/data/api';
import { timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, useColors } from '@/theme';

export default function PharmacyNotifications() {
  const c = useColors();
  const who = recipientOf(useUser());
  const { data, error, refresh } = useQuery(() => listNotifications(who), [who]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [actionError, setActionError] = useState(false);
  const unread = data?.some((n) => !n.read);
  const today = startOfDay();
  const close = () => closePharmacyScreen('/pharmacy');

  const read = async (notification?: AppNotification) => {
    setActionError(false);
    haptic.tick();
    try {
      if (notification) {
        if (!notification.read && await markNotificationRead(notification.id) !== 'ok') {
          setActionError(true);
          return;
        }
        if (notification.route) router.push(notification.route as Href);
      } else {
        await markAllNotificationsRead(who);
      }
    } catch {
      setActionError(true);
    }
  };

  return (
    <Screen header={false} refreshing={refreshing} onRefresh={onRefresh}>
      <Button label="‹ Sot" variant="link" small onPress={close} style={{ alignSelf: 'flex-start' }} />
      <Title>Njoftimet</Title>
      {actionError && <Notice tone="error" text="Njoftimet nuk u shënuan si të lexuara. Rifresko listën dhe provo përsëri." />}
      {unread && <Button label="Shëno të gjitha si të lexuara" variant="ghost" onPress={() => void read()} />}
      {!data ? (error ? <ErrorState onRetry={onRefresh} /> : <><Skeleton /><Skeleton /></>)
        : !data.length && <Empty title="Asnjë njoftim" text="Ndryshimet e kërkesave dhe rezervimeve shfaqen këtu."
          actionLabel="Hap Sot" onAction={close} />}
      {[{ label: 'Sot', rows: data?.filter((n) => n.at >= today) }, { label: 'Më herët', rows: data?.filter((n) => n.at < today) }]
        .filter(({ rows }) => rows?.length).map(({ label, rows }) => (
          <View key={label} style={{ gap: 10 }}>
            <SectionTitle>{label}</SectionTitle>
            {rows?.map((n) => {
              const content = (
                <>
                  <Body style={n.read ? undefined : { fontFamily: f.bodyBold }}>{n.title}</Body>
                  <Body>{n.body}</Body>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <Muted>{timeAgo(n.at)}</Muted>
                    {!n.read && <Pill label="Pa lexuar" bg={c.greenSoft} color={c.greenText} />}
                  </View>
                </>
              );
              return <Card key={n.id} onPress={n.route || !n.read ? () => void read(n) : undefined}>{content}</Card>;
            })}
          </View>
        ))}
    </Screen>
  );
}
