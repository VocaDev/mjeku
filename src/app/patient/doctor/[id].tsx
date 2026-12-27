import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useAccountScreen } from '@/auth/gate';
import { bookingDate, bookingDays, bookingLabel, moveLabel, ReasonInput, SlotGrid, type MoveParams } from '@/components/doctors/booking';
import { Waitlist } from '@/components/doctors/waitlist';
import { Button, Empty, ErrorState, Icon, Muted, Notice, Screen, Skeleton, Title } from '@/components/ui';
import { getDoctor, listFreeSlots, startOfDay } from '@/data/api';
import { dayLabel, hhmm, km } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { call, directions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const shortDays = ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'];
const goToDoctors = () => router.replace('/patient/doctors');

export default function DoctorPage() {
  const { id, day, reason, move, from } = useLocalSearchParams<{ id: string; day?: string; reason?: string } & MoveParams>();
  return (
    <DoctorBooking key={`${id}:${day ?? ''}:${reason ?? ''}:${move ?? ''}`} id={id} initialDay={Number(day)} initialReason={reason}
      move={move && Number(from) > 0 ? { move, from } : undefined} />
  );
}

function DoctorBooking({ id, initialDay, initialReason, move }: {
  id: string;
  initialDay: number;
  initialReason?: string;
  /** Set when the patient is moving an appointment instead of booking a new one. */
  move?: MoveParams;
}) {
  const c = useColors();
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  const { coords } = useLocation();
  const openAccountScreen = useAccountScreen();
  const goBack = () => router.canGoBack() ? router.back() : move ? router.replace('/patient/mine') : goToDoctors();
  const today = startOfDay();
  const days = bookingDays(today);
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [picked, setPicked] = useState<number | null>(null);
  const [reason, setReason] = useState(initialReason ?? '');
  const [refreshing, setRefreshing] = useState(false);
  const day = days.includes(selectedDay) ? selectedDay : today;

  const details = useQuery(() => getDoctor(id), [id]);
  const doctor = details.data;
  const availability = useQuery(async () => {
    if (!doctor) return undefined;
    const week = await Promise.all(bookingDays(today).map(async (date) => ({
      date, slots: await listFreeSlots(id, date),
    })));
    return { today, week };
  }, [id, today, !!doctor]);
  const week = availability.data?.today === today ? availability.data.week : undefined;
  const slots = week?.find(({ date }) => date === day)?.slots;
  const slot = picked !== null && slots?.includes(picked) ? picked : null;
  const morning = slots?.filter((time) => new Date(time).getHours() < 12) ?? [];
  const afternoon = slots?.filter((time) => new Date(time).getHours() >= 12) ?? [];
  const nextDay = week?.find(({ date, slots }) => date > day && slots.length)
    ?? week?.find(({ date, slots }) => date !== day && slots.length);

  const chooseDay = (date: number) => {
    haptic.tick();
    setSelectedDay(date);
    setPicked(null);
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([details.refresh(), availability.refresh()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: doctor?.name ?? 'Mjeku', headerShown: false, animation: reducedMotion ? 'none' : 'default' }} />
      <Screen header={false} refreshing={refreshing} onRefresh={refresh}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={move ? 'Kthehu te terminet e mia' : 'Kthehu te mjekët'}
          style={({ pressed }) => [st.back, pressed && st.pressed]}
          onPress={goBack}>
          <Icon ios="arrow.backward" md="arrow_back" color={c.ink} size={20} />
          <Text style={st.controlText} maxFontSizeMultiplier={1.4}>{move ? 'Të miat' : 'Mjekët'}</Text>
        </Pressable>

        {details.error && doctor === undefined ? (
          <ErrorState actionVariant="blue" title="Të dhënat e mjekut nuk u ngarkuan" onRetry={details.refresh} />
        ) : doctor === undefined ? (
          <Skeleton />
        ) : !doctor ? (
          <Empty actionVariant="blue" title="Mjeku nuk u gjet" text="Kthehu te lista dhe zgjidh një mjek." actionLabel="Shfaq mjekët" onAction={goToDoctors} />
        ) : (
          <>
            <View style={st.details}>
              <Title>{doctor.name}</Title>
              <Muted>{doctor.specialty} · {doctor.clinic} · {km(distanceKm(coords, doctor))}</Muted>
              <Muted>Vizita {doctor.price} €{doctor.rating > 0 ? ` · Vlerësimi ${doctor.rating.toFixed(1).replace('.', ',')}` : ''}</Muted>
            </View>
            <View style={st.actions}>
              <Button
                label="Telefono"
                small
                variant="ghost"
                style={st.action}
                onPress={() => call(doctor.phone)}
                icon={<Icon ios="phone" md="call" color={c.ink} size={18} />}
              />
              <Button
                label="Udhëzime"
                small
                variant="ghost"
                style={st.action}
                onPress={() => directions(doctor.clinic, doctor.address)}
                icon={<Icon ios="map" md="map" color={c.ink} size={18} />}
              />
            </View>

            {move ? (
              <Notice tone="info" text={`Po ndryshon terminin: ${dayLabel(Number(move.from))}, ${hhmm(Number(move.from))}. Mbetet i yti derisa ta konfirmosh orën e re.`} />
            ) : null}
            <View style={st.schedule}>
              <Text style={st.heading} accessibilityRole="header" maxFontSizeMultiplier={1.4}>Zgjidh ditën dhe orën</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.days}>
                {days.map((date) => {
                  const weekday = new Date(date);
                  const active = date === day;
                  const count = week?.find((entry) => entry.date === date)?.slots.length;
                  return (
                    <Pressable
                      key={date}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`${bookingDate(date)}${count === 0 ? ', pa orar të lirë' : ''}`}
                      onPress={() => chooseDay(date)}
                      style={({ pressed }) => [
                        st.day, active && st.dayActive, pressed && st.pressed,
                        pressed && !reducedMotion && st.scaled,
                      ]}>
                      <Text style={[st.weekday, active && st.activeText]} maxFontSizeMultiplier={1.4}>
                        {date === today ? 'Sot' : shortDays[weekday.getDay()]}
                      </Text>
                      <Text style={[st.dayNumber, count === 0 && !active && st.unavailable, active && st.activeText]} maxFontSizeMultiplier={1.4}>
                        {weekday.getDate()}
                      </Text>
                      <View aria-hidden style={[st.dot, !count && st.dotHidden, active && st.dotActive]} />
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Text style={st.date} accessibilityRole="header" maxFontSizeMultiplier={1.4}>{bookingDate(day)}</Text>
              {availability.error && !week ? (
                <ErrorState actionVariant="blue" title="Oraret nuk u ngarkuan" onRetry={availability.refresh} />
              ) : !slots ? (
                <Skeleton lines={2} />
              ) : slots.length === 0 ? (
                <Empty actionVariant="blue"
                  title="Nuk ka orar të lirë këtë ditë"
                  text={nextDay ? 'Zgjidh një ditë tjetër.' : 'Telefono ordinancën për një termin.'}
                  actionLabel={nextDay ? 'Shiko ditën tjetër me orar' : 'Telefono'}
                  onAction={nextDay ? () => chooseDay(nextDay.date) : () => call(doctor.phone)}
                />
              ) : (
                <>
                  {morning.length > 0 && <View style={st.slotGroup}><Muted>Paradite</Muted><SlotGrid slots={morning} selected={slot} onSelect={setPicked} /></View>}
                  {afternoon.length > 0 && <View style={st.slotGroup}><Muted>Pasdite</Muted><SlotGrid slots={afternoon} selected={slot} onSelect={setPicked} /></View>}
                </>
              )}
              {week ? <Waitlist key={doctor.id} doctorId={doctor.id} full={week.every((entry) => !entry.slots.length)} /> : null}
            </View>

            {move ? null : <ReasonInput value={reason} onChangeText={setReason} />}
            <Button
              label={slot ? (move ? moveLabel(slot) : bookingLabel(slot)) : 'Zgjidh një orë'}
              variant="blue"
              disabled={!slot}
              onPress={() => {
                if (!slot) return;
                const note = reason.trim();
                openAccountScreen('book', {
                  pathname: '/patient/book',
                  params: { doctorId: doctor.id, start: String(slot), ...(note ? { reason: note } : {}), ...move },
                });
              }}
            />
          </>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  back: {
    flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start',
    minHeight: touch.min, minWidth: touch.min,
  },
  controlText: { ...type.meta, ...sys.bold, color: c.ink, flexShrink: 1 },
  details: { gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: { flexGrow: 1, flexBasis: 140 },
  schedule: { gap: 10 },
  heading: { ...type.title, color: c.ink },
  days: { gap: 6 },
  day: {
    minWidth: 50, minHeight: 78, paddingHorizontal: 6, paddingVertical: 8,
    borderWidth: 1, borderColor: c.line, borderRadius: radius.button, borderCurve: 'continuous', backgroundColor: c.card,
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  dayActive: { borderColor: c.blue, backgroundColor: c.blue },
  weekday: { ...type.meta, ...sys.bold, color: c.muted },
  dayNumber: { ...type.bigNumber, fontSize: 22, color: c.ink },
  unavailable: { color: c.muted },
  activeText: { color: c.onBlue },
  dot: { width: 6, height: 6, borderRadius: 3, borderCurve: 'continuous', backgroundColor: c.blue },
  dotActive: { backgroundColor: c.onBlue },
  dotHidden: { opacity: 0 },
  pressed: { opacity: 0.8 },
  scaled: { transform: [{ scale: 0.97 }] },
  date: { ...type.section, color: c.ink, marginTop: 4 },
  slotGroup: { gap: 6 },
}));
