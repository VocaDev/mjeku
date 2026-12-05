import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAccountScreen } from '@/auth/gate';
import { Button, Card, Chip, Empty, Eyebrow, Icon, Muted, Screen, SectionTitle, Skeleton, Title } from '@/components/ui';
import { getDoctor, listFreeSlots, startOfDay } from '@/data/api';
import { hhmm, km, relativeDay } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { distanceKm } from '@/lib/location';
import { call, directions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { f, fixed, makeStyles, useColors } from '@/theme';

const DAY = 86_400_000;

export default function DoctorBooking() {
  const c = useColors();
  const st = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { coords } = useLocation();
  const openAccountScreen = useAccountScreen();
  const today = startOfDay();

  const [day, setDay] = useState(today);
  const [picked, setPicked] = useState<number | null>(null);
  const [reason, setReason] = useState('');

  const { data: doctor } = useQuery(() => getDoctor(id), [id]);
  const { data: slots = [] } = useQuery(() => listFreeSlots(id, day), [id, day]);
  if (doctor === undefined) {
    return (
      <Screen>
        <Skeleton />
        <Skeleton lines={2} />
      </Screen>
    );
  }
  if (!doctor) {
    return (
      <Screen>
        <Empty title="Mjeku nuk u gjet" />
      </Screen>
    );
  }

  // Next 6 working days (Sunday off).
  const days: number[] = [];
  for (let i = 0; days.length < 6 && i < 10; i++) {
    const d = today + i * DAY;
    if (new Date(d).getDay() !== 0) days.push(d);
  }
  // A slot that just got booked disappears from the list, so it can't be booked twice.
  const slot = picked && slots.includes(picked) ? picked : null;
  const setSlot = setPicked;

  return (
    <>
      <Stack.Screen options={{ title: doctor.name }} />
      <Screen>
        <Eyebrow color={c.blue}>{doctor.specialty}</Eyebrow>
        <Title>{doctor.name}</Title>
        <Muted>
          {doctor.clinic} · {km(distanceKm(coords, doctor))} · ★ {doctor.rating.toFixed(1)} · vizita {doctor.price} €
        </Muted>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            label="Telefono"
            small
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => call(doctor.phone)}
            icon={<Icon ios="phone.fill" md="call" size={18} />}
          />
          <Button
            label="Udhëzime"
            small
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => directions(doctor.clinic, doctor.address)}
            icon={<Icon ios="map.fill" md="map" size={18} />}
          />
        </View>

        <SectionTitle>Zgjidh ditën</SectionTitle>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -20 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          {days.map((d) => (
            <Chip
              key={d}
              label={`${relativeDay(d, today)} ${new Date(d).getDate()}`}
              active={day === d}
              color={c.blue}
              onPress={() => {
                setDay(d);
                setSlot(null);
              }}
            />
          ))}
        </ScrollView>

        <SectionTitle>Orari i lirë</SectionTitle>
        {slots.length ? (
          <View style={st.grid}>
            {slots.map((t) => (
              <Pressable
                key={t}
                onPress={() => {
                  haptic.tick();
                  setSlot(t);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: slot === t }}
                accessibilityLabel={`Ora ${hhmm(t)}`}
                style={({ pressed }) => [st.slot, slot === t && st.slotActive, pressed && { transform: [{ scale: 0.96 }] }]}>
                <Text style={[st.slotText, slot === t && { color: fixed.white }]} maxFontSizeMultiplier={1.3}>
                  {hhmm(t)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Card>
            <Empty title="Nuk ka orar të lirë këtë ditë" text="Provo një ditë tjetër." />
          </Card>
        )}

        <SectionTitle>Arsyeja (opsionale)</SectionTitle>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="p.sh. kollë që 5 ditë"
          placeholderTextColor={c.grey}
          style={st.input}
          maxLength={120}
          returnKeyType="done"
          accessibilityLabel="Arsyeja e vizitës"
        />

        <Button
          label={slot ? `Vazhdo · ${relativeDay(startOfDay(slot), today)} ${hhmm(slot)}` : 'Zgjidh një orë'}
          variant="blue"
          disabled={!slot}
          onPress={() => {
            if (!slot) return;
            openAccountScreen('book', {
              pathname: '/patient/book',
              params: { doctorId: doctor.id, start: String(slot), reason: reason.trim() },
            });
          }}
        />
      </Screen>
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    slot: {
      width: '23%',
      flexGrow: 1,
      minHeight: 48,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: c.line,
      backgroundColor: c.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    slotActive: { backgroundColor: c.blue, borderColor: c.blue },
    slotText: { fontFamily: f.bodyBold, fontSize: 17, color: c.ink },
    input: {
      backgroundColor: c.card,
      borderWidth: 1.5,
      borderColor: c.line,
      borderRadius: 14,
      paddingHorizontal: 14,
      minHeight: 52,
      fontFamily: f.body,
      fontSize: 17,
      color: c.ink,
    },
  }),
);
