import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { TopTitle } from '@/components/nav';
import { useUser } from '@/auth/AuthContext';
import { SwipeRow } from '@/components/SwipeRow';
import { CancelVisit } from '@/components/doctors/cancel-visit';
import { showToast, usePendingKeys } from '@/components/Toast';
import { VerificationBanner } from '@/components/VerificationBanner';
import { Button, Card, Empty, ErrorState, Icon, Muted, Pill, Screen, Skeleton } from '@/components/ui';
import {
  countWaitlist, getDoctor, getUnreadCount, getWorkingHours, listDoctorAppointments, listFreeSlots, recipientOf,
  setAppointmentStatus, startOfDay, type Appointment,
} from '@/data/api';
import { dayLabel, freeSlotsLabel, hhmm, timeLeft } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { makeStyles, radius, sys, touch, type, useColors, useIsDark } from '@/theme';

const MINUTE = 60_000;
const DAYS = ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'];
const MARKS = { arrived: 'Erdhi', noshow: 'Nuk erdhi', done: 'Vizita përfundoi' } as const;
type Mark = keyof typeof MARKS;
type Gap = { start: number; end: number };

function shiftDay(day: number, offset: number) {
  const date = new Date(day);
  date.setDate(date.getDate() + offset);
  return date.getTime();
}

function mergeSlots(slots: number[], minutes: number): Gap[] {
  const gaps: Gap[] = [];
  for (const start of [...slots].sort((a, b) => a - b)) {
    const end = start + minutes * MINUTE;
    const last = gaps.at(-1);
    if (last && last.end === start) last.end = end;
    else gaps.push({ start, end });
  }
  return gaps;
}

function AppointmentHistory({ appointment }: { appointment: Appointment }) {
  const { data, error, refresh } = useQuery(async () => {
    const from = new Date(appointment.start);
    from.setFullYear(from.getFullYear() - 1);
    const previous = await listDoctorAppointments(appointment.doctorId, from.getTime(), appointment.start);
    return previous.filter((a) => a.patientId === appointment.patientId && a.status === 'done').reverse();
  }, [appointment.doctorId, appointment.patientId, appointment.start]);

  return (
    <View style={styles.history}>
      <Muted>Vizitat e kryera me këtë mjek gjatë vitit të fundit</Muted>
      {data ? (
        data.length ? data.map((a) => (
          <Muted key={a.id}>{dayLabel(a.start)} · {hhmm(a.start)}{a.reason ? ' · ' + a.reason : ''}</Muted>
        )) : <Muted>Asnjë vizitë e mëparshme në këtë periudhë.</Muted>
      ) : error ? <ErrorState actionVariant="blue" text="Vizitat e mëparshme nuk u ngarkuan." onRetry={() => void refresh()} /> : <Skeleton lines={2} />}
    </View>
  );
}

const styles = StyleSheet.create({ history: { gap: 8 } });

export default function DoctorToday() {
  const c = useColors();
  const st = useStyles();
  const dark = useIsDark();
  const reduced = useReducedMotion();
  const user = useUser();
  const now = useNow();
  const today = startOfDay(now);
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const parsed = dayParam ? Number(dayParam) : NaN;
  const day = Number.isFinite(parsed) && startOfDay(parsed) === parsed ? parsed : today;
  const isToday = day === today;
  const weekday = new Date(day).getDay();
  const monday = shiftDay(day, weekday === 0 ? (isToday ? 1 : -6) : 1 - weekday);
  const strip = Array.from({ length: 6 }, (_, i) => shiftDay(monday, i));
  const rangeStart = Math.min(day, monday);
  const nextDayStart = shiftDay(day, 1);
  const rangeEnd = Math.max(nextDayStart, shiftDay(monday, 6));
  const docId = user.linkedId ?? 'd1';
  const who = recipientOf(user);
  const { data: unread = 0, refresh: refreshUnread } = useQuery(() => getUnreadCount(who), [who]);
  const { data: waiting = 0, refresh: refreshWaiting } = useQuery(() => countWaitlist(docId), [docId]);
  const { data: week, error: weekError, refresh: refreshWeek } = useQuery(async () => ({
    docId, from: rangeStart, to: rangeEnd,
    appointments: await listDoctorAppointments(docId, rangeStart, rangeEnd),
  }), [docId, rangeStart, rangeEnd]);
  const { data: availability, error: availabilityError, refresh: refreshAvailability } = useQuery(async () => {
    const [slots, hours, doctor] = await Promise.all([listFreeSlots(docId, day), getWorkingHours(docId), getDoctor(docId)]);
    return { docId, day, slots, slotMinutes: hours?.slotMinutes, doctor };
  }, [docId, day, now]);
  const { refreshing, onRefresh } = useRefresh(async () => {
    await Promise.all([refreshWeek(), refreshAvailability(), refreshUnread(), refreshWaiting()]);
  });
  const [expanded, setExpanded] = useState<string>();
  const pending = usePendingKeys();

  const loadedWeek = week?.docId === docId && week.from <= rangeStart && week.to >= rangeEnd ? week : undefined;
  const loadedSlots = availability?.docId === docId && availability.day === day ? availability : undefined;
  const weekAppointments = loadedWeek?.appointments ?? [];
  const appointments = weekAppointments.filter((a) => a.start >= day && a.start < nextDayStart).map((a) => {
    const optimistic = (Object.keys(MARKS) as Mark[]).find((mark) => pending.has('doctor:' + mark + ':' + a.id));
    return optimistic ? { ...a, status: optimistic } : a;
  });
  const active = appointments.filter((a) => a.status === 'booked' || a.status === 'arrived');
  const next = active.find((a) => a.start > now);
  const current = isToday ? active.findLast((a) => a.start <= now) : undefined;
  const featured = isToday ? current ?? next : undefined;
  const slots = loadedSlots?.slots ?? [];
  const slotMinutes = loadedSlots?.slotMinutes;
  const gaps = slotMinutes ? mergeSlots(slots, slotMinutes) : [];
  const freeMinutes = slotMinutes ? slots.length * slotMinutes : 0;
  const freeTime = freeMinutes
    ? timeLeft(freeMinutes * MINUTE) + (freeMinutes === 60 ? ' e lirë' : ' të lira')
    : freeSlotsLabel(slots.length);

  function mark(a: Appointment, status: Mark) {
    if (status === 'done') haptic.success();
    else if (status === 'noshow') haptic.warning();
    else haptic.tick();
    showToast({
      message: a.patientName + ' · ' + MARKS[status],
      pendingKeys: ['doctor:' + status + ':' + a.id],
      commit: async () => {
        try {
          const result = await setAppointmentStatus(a.id, status);
          await refreshWeek();
          if (result === 'ok') return;
          haptic.error();
          return 'Termini ka ndryshuar. Kontrollo gjendjen para se të provosh përsëri.';
        } catch {
          haptic.error();
          return 'Termini nuk u përditësua. Provo përsëri.';
        }
      },
    });
  }

  function visitCard(a: Appointment, focus = false) {
    const open = expanded === a.id;
    const saving = (Object.keys(MARKS) as Mark[]).some((status) => pending.has('doctor:' + status + ':' + a.id));
    const duration = a.minutes ?? 30;
    const quiet = a.status === 'done' || a.status === 'noshow';
    const reason = a.reason || 'Pa arsye të shënuar';
    const visitStatus = a.status === 'done' ? 'Kryer' : a.status === 'noshow' ? 'Nuk erdhi' : a.status === 'arrived' ? 'Erdhi' : 'I caktuar';
    const actionsAvailable = a.start <= now && (a.status === 'booked' || a.status === 'arrived');
    const shortcut = a.status === 'arrived' ? 'done' : 'arrived';
    const shortcutLabel = shortcut === 'done' ? 'Përfundo vizitën' : 'Erdhi';
    const canUseShortcut = actionsAvailable && !saving && Platform.OS !== 'web';
    const footer = open || actionsAvailable ? (
      <View style={st.footer}>
        {actionsAvailable ? (
          <View style={st.actions}>
            {a.status === 'booked' ? (
              <>
                <Button label="Erdhi" variant="blue" style={st.action} onPress={() => mark(a, 'arrived')} />
                <Button label="Nuk erdhi" variant="ghost" style={st.action} onPress={() => mark(a, 'noshow')} />
              </>
            ) : (
              <Button label="Përfundo vizitën" variant="blue" disabled={saving} onPress={() => mark(a, 'done')} style={st.complete} />
            )}
          </View>
        ) : null}
        {open ? (
          <View style={st.details}>
            <Muted>{dayLabel(a.start)} · {hhmm(a.start)} · {duration} min</Muted>
            <AppointmentHistory key={a.id} appointment={a} />
            {a.status === 'booked' && a.start > now ? (
              <CancelVisit key={'cancel-' + a.id} appointment={a}
                onChanged={async () => { await Promise.all([refreshWeek(), refreshAvailability()]); }} />
            ) : null}
            {a.status === 'noshow' && startOfDay(a.start) === today && !saving ? (
              <Button label="Erdhi me vonesë" variant="blue" small onPress={() => mark(a, 'arrived')} />
            ) : null}
            <Button label="Mbyll detajet" onPress={() => setExpanded(undefined)} small variant="ghost" />
          </View>
        ) : null}
      </View>
    ) : undefined;

    const card = (
      <Card
        style={[st.visit, focus && st.featured, quiet && st.quiet]}
        onPress={() => setExpanded(open ? undefined : a.id)}
        onLongPress={canUseShortcut ? () => showActions(a.patientName + ' · ' + hhmm(a.start), [
          { label: shortcutLabel, onPress: () => mark(a, shortcut) },
          ...(a.status === 'booked' ? [{ label: 'Nuk erdhi', onPress: () => mark(a, 'noshow'), destructive: true }] : []),
        ]) : undefined}
        accessibilityLabel={[a.patientName, hhmm(a.start), reason, visitStatus, open ? 'Mbyll detajet' : 'Hap detajet'].join(', ')}
        footer={footer}>
        {focus ? (
          <View style={st.split}>
            <Pill label={(current ? 'Tani · ' : 'Në radhë · ') + hhmm(a.start)} color={c.blueText} bg={c.blueSoft} />
            <Muted>{duration} min</Muted>
          </View>
        ) : null}
        <View style={st.split}>
          <Text style={[st.name, focus && st.featureName, quiet && st.quietText]}>{a.patientName}</Text>
          {a.status === 'done' ? <Pill label="Kryer" color={c.greenText} bg={c.greenSoft} icon={{ ios: 'checkmark', md: 'check' }} /> : null}
          {a.status === 'noshow' ? <Pill label="Nuk erdhi" color={c.muted} bg={c.line} /> : null}
          {a.status === 'arrived' ? <Pill label="Erdhi" color={c.blueText} bg={c.blueSoft} /> : null}
          {!focus && a.id === next?.id ? <Pill label="Pas" color={c.blueText} bg={c.blueSoft} /> : null}
        </View>
        <Muted>{reason}</Muted>
      </Card>
    );
    if (focus) return card;
    return (
      <View style={st.visitColumn}>
        {canUseShortcut && !reduced && !open ? (
          <SwipeRow label={shortcut === 'done' ? 'Përfundo' : 'Erdhi'} color={dark ? c.blueSoft : c.blue}
            onAction={() => mark(a, shortcut)}>
            {card}
          </SwipeRow>
        ) : card}
      </View>
    );
  }

  const timeline = [
    ...appointments.filter((a) => a.id !== featured?.id).map((a) => ({ start: a.start, kind: 'visit' as const, a })),
    ...gaps.map((gap) => ({ start: gap.start, kind: 'gap' as const, gap })),
    ...(isToday ? [{ start: now, kind: 'now' as const }] : []),
  ].sort((a, b) => a.start - b.start);

  function selectDay(nextDay: number) {
    haptic.tick();
    setExpanded(undefined);
    router.setParams({ day: String(nextDay) });
  }

  return (
    <Screen large avoidKeyboard refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle
        title={user.name}
        right={(
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Njoftimet, ' + unread + ' të palexuara' : 'Njoftimet'}
        onPress={() => router.push('/doctor/notifications')}
        style={({ pressed }) => [st.bell, pressed && { backgroundColor: c.blueSoft }]}>
        <Icon ios={unread ? 'bell.badge.fill' : 'bell'} md="notifications" size={24} />
        {unread ? <View style={st.unread} /> : null}
      </Pressable>
        )}
      />

      <VerificationBanner status={loadedSlots?.doctor?.verification} note={loadedSlots?.doctor?.license?.note} who="doctor" />

      <View style={st.week}>
        {strip.map((date) => {
          const d = new Date(date);
          const count = weekAppointments.filter((a) => a.start >= date && a.start < shiftDay(date, 1)).length;
          const selected = date === day;
          return (
            <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected}
              accessibilityLabel={dayLabel(date) + (loadedWeek ? ', ' + count + (count === 1 ? ' termin' : ' termine') : '')}
              onPress={() => selectDay(date)}
              style={({ pressed }) => [st.day, selected && st.selected, pressed && !selected && { backgroundColor: c.blueSoft }]}>
              <Text style={[st.dayText, selected && st.selectedText]} maxFontSizeMultiplier={1.3}>{DAYS[d.getDay()]}</Text>
              <Text style={[st.dayNumber, selected && st.selectedText]} maxFontSizeMultiplier={1.3}>{d.getDate()}</Text>
              <View style={[st.dot, { backgroundColor: count ? selected ? c.onBlue : c.blue : 'transparent' }]} />
            </Pressable>
          );
        })}
      </View>
      {!strip.includes(day) ? <Muted>{dayLabel(day)}</Muted> : null}

      {!loadedWeek || !loadedSlots ? (
        weekError || availabilityError
          ? <ErrorState actionVariant="blue" text="Dita nuk u ngarkua. Kontrollo lidhjen dhe provo përsëri." onRetry={() => void onRefresh()} />
          : <><Skeleton lines={3} /><Skeleton lines={2} /></>
      ) : (
        <>
          <Text style={st.summary}>
            <Text style={st.total}>{appointments.length}{appointments.length === 1 ? ' termin' : ' termine'}</Text>
            {' · '}{appointments.filter((a) => a.status === 'done').length} të kryera · {freeTime}
          </Text>
          {waiting ? <Muted>{waiting === 1 ? '1 pacient pret' : waiting + ' pacientë presin'} për një orë të lirë.</Muted> : null}
          {featured ? visitCard(featured, true) : null}
          {appointments.length === 0 ? (
            <Empty actionVariant="blue" title="Asnjë termin këtë ditë" text="Shiko orarin për të parë kur mund të rezervojnë pacientët."
              actionLabel="Shiko orarin" onAction={() => router.navigate('/doctor/hours')} />
          ) : null}
          <View style={st.timeline}>
            {timeline.map((entry) => entry.kind === 'now' ? (
              <View key="now" style={st.row} accessible accessibilityLabel={'Tani, ' + hhmm(now)}>
                <Text style={[st.time, st.nowText]}>{hhmm(now)}</Text>
                <View style={st.nowLine}><View style={st.nowDot} /></View>
              </View>
            ) : (
              <View key={entry.kind === 'visit' ? 'visit-' + entry.a.id : 'free-' + entry.start} style={st.row}>
                <Text style={[st.time, entry.kind === 'visit' && entry.a.status === 'done' && st.quietText]}>{hhmm(entry.start)}</Text>
                {entry.kind === 'visit' ? visitCard(entry.a) : (
                  <View style={st.gap}><Muted>E lirë {hhmm(entry.start)}–{hhmm(entry.gap.end)}</Muted></View>
                )}
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    bell: { minHeight: touch.min, minWidth: touch.min, borderRadius: radius.button, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
    unread: { position: 'absolute', width: 7, height: 7, borderRadius: 4, borderCurve: 'continuous', right: 10, top: 10, backgroundColor: c.blue },
    week: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    day: { flexBasis: 48, flexGrow: 1, minWidth: touch.min, minHeight: touch.min, paddingVertical: 8,
      borderWidth: 1, borderColor: c.line, borderRadius: radius.button, borderCurve: 'continuous', backgroundColor: c.card,
      alignItems: 'center', justifyContent: 'center', gap: 3 },
    selected: { backgroundColor: c.blue, borderColor: c.blue },
    dayText: { ...sys.bold, fontSize: 15, color: c.muted },
    dayNumber: { ...sys.heavy, fontSize: 22, color: c.ink },
    selectedText: { color: c.onBlue },
    dot: { width: 6, height: 6, borderRadius: radius.pill, borderCurve: 'continuous' },
    summary: { ...type.meta, color: c.ink, marginTop: -6 },
    total: { ...sys.bold },
    timeline: { gap: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    time: { ...sys.heavy, fontSize: 18, fontVariant: ['tabular-nums'], color: c.ink, width: '18%', minWidth: 48 },
    nowText: { color: c.red, fontSize: 15 },
    nowLine: { flex: 1, justifyContent: 'center', height: 2, backgroundColor: c.red },
    nowDot: { width: 10, height: 10, borderRadius: radius.pill, borderCurve: 'continuous', backgroundColor: c.red },
    visitColumn: { flex: 1, minWidth: 0 },
    visit: { padding: 14, gap: 4 },
    featured: { borderColor: c.blue, borderWidth: 2, padding: 16, gap: 6 },
    quiet: { backgroundColor: c.card2 },
    quietText: { color: c.muted },
    name: { ...type.body, ...sys.bold, color: c.ink, flexShrink: 1 },
    featureName: { ...type.section },
    split: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    footer: { gap: 12, marginTop: 8 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    action: { flexBasis: 104, flexGrow: 1, paddingHorizontal: 8 },
    complete: { width: '100%' },
    details: { gap: 10, paddingTop: 12, borderTopColor: c.line, borderTopWidth: 1 },
    gap: { flex: 1, minHeight: 60, borderWidth: 2, borderColor: c.field, borderStyle: 'dashed',
      borderRadius: radius.card, borderCurve: 'continuous', padding: 12, justifyContent: 'center' },
  }),
);
