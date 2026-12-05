import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { TopTitle } from '@/components/nav';
import { useAccountScreen } from '@/auth/gate';
import { LocationNote } from '@/components/LocationNote';
import { bookingDays, dayPhrase, SlotGrid } from '@/components/doctors/booking';
import { Button, Card, Chip, Empty, ErrorState, Icon, LinkText, Muted, Screen, Skeleton } from '@/components/ui';
import { listDoctors, listFreeSlots, startOfDay, type DoctorListing } from '@/data/api';
import { km } from '@/lib/format';
import { distanceKm, sortByDistance } from '@/lib/location';
import { call, directions, showActions } from '@/lib/native';
import { useQuery } from '@/lib/useApi';
import { useLocation } from '@/lib/useLocation';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const webInputStyle = Platform.OS === 'web' ? { outlineWidth: 0 } : undefined;

const searchText = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

async function loadDoctors() {
  const doctors = await listDoctors();
  const days = bookingDays(startOfDay());
  return Promise.all(doctors.map(async (doctor) => {
    for (const day of days) {
      const slots = await listFreeSlots(doctor.id, day);
      if (slots.length) return { doctor, slots: slots.slice(0, 3) };
    }
    return { doctor, slots: [] };
  }));
}

export default function DoctorsTab() {
  const c = useColors();
  const st = useStyles();
  const doctors = useQuery(loadDoctors, []);
  const { coords } = useLocation();
  const [spec, setSpec] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const query = searchText(search.trim());
  const specialties = [...new Set(doctors.data?.map(({ doctor }) => doctor.specialty))];
  const matches = doctors.data?.filter(({ doctor }) =>
    (!spec || doctor.specialty === spec) && searchText(`${doctor.name} ${doctor.specialty}`).includes(query),
  ) ?? [];
  const list = sortByDistance(matches, coords, ({ doctor }) => doctor);
  const reset = () => {
    setSpec(null);
    setSearch('');
  };

  return (
    <Screen large refreshing={refreshing} onRefresh={async () => {
      setRefreshing(true);
      try {
        await doctors.refresh();
      } finally {
        setRefreshing(false);
      }
    }}>
      <View style={st.filters}>
        <TopTitle title="Gjej mjekun" />
        <View style={[st.search, Platform.OS === 'web' && searchFocused && st.searchFocused]}>
          <Icon ios="magnifyingglass" md="search" size={22} color={c.muted} />
          <TextInput
            accessibilityLabel="Specializimi ose emri"
            placeholder="Specializimi ose emri"
            placeholderTextColor={c.muted}
            style={[st.input, webInputStyle]}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            autoCorrect={false}
          />
          {search ? <LinkText label="Pastro" onPress={() => setSearch('')} /> : null}
        </View>
        {specialties.length > 0 ? (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={st.chips}>
            <Chip label="Të gjithë" active={spec === null} onPress={() => setSpec(null)} />
            {specialties.map((specialty) => (
              <Chip key={specialty} label={specialty} active={spec === specialty} onPress={() => setSpec(specialty)} />
            ))}
          </ScrollView>
        ) : null}
        <LocationNote />
      </View>

      {doctors.error && !doctors.data ? (
        <ErrorState actionVariant="blue" title="Mjekët nuk u ngarkuan" onRetry={doctors.refresh} />
      ) : !doctors.data ? (
        <View style={st.cards}>
          <Card><Skeleton /></Card>
          <Card><Skeleton /></Card>
        </View>
      ) : list.length === 0 ? (
        <Empty actionVariant="blue"
          title={query || spec ? 'Nuk u gjet asnjë mjek' : 'Ende nuk ka mjekë në listë'}
          text={query || spec ? 'Pastro kërkimin dhe filtrin për t’i parë të gjithë.' : 'Provo ta rifreskosh listën.'}
          actionLabel={query || spec ? 'Shfaq të gjithë' : 'Provo përsëri'}
          onAction={query || spec ? reset : doctors.refresh}
        />
      ) : (
        <View style={st.cards}>
          {list.map(({ doctor, slots }) => (
            <DoctorCard key={doctor.id} doctor={doctor} slots={slots} distance={distanceKm(coords, doctor)} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function DoctorCard({ doctor, slots, distance }: { doctor: DoctorListing; slots: number[]; distance: number }) {
  const c = useColors();
  const st = useStyles();
  const reducedMotion = useReducedMotion();
  const openAccountScreen = useAccountScreen();
  const open = () => router.push({ pathname: '/patient/doctor/[id]', params: { id: doctor.id } });
  const initials = doctor.name.replace(/^Dr\.?\s+/i, '').trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('');
  const callDoctor = () => call(doctor.phone);

  return (
    <Card style={st.card}>
      <Pressable
        accessibilityRole="button"
        onPress={open}
        onLongPress={Platform.OS === 'web' ? undefined : () => showActions(doctor.name, [
          { label: 'Cakto termin', onPress: open },
          { label: 'Telefono', onPress: callDoctor },
          { label: 'Udhëzime', onPress: () => directions(doctor.clinic, doctor.address) },
        ])}
        style={({ pressed }) => [st.cardBody, pressed && st.pressed, pressed && !reducedMotion && st.scaled]}>
        <View style={st.avatar} accessible={false} aria-hidden>
          <Text style={st.initials}>{initials}</Text>
        </View>
        <View style={st.details}>
          <Text style={st.name}>{doctor.name}</Text>
          <Muted>{doctor.specialty} · {doctor.clinic} · {km(distance)}</Muted>
          <Muted>Vizita {doctor.price} €{doctor.rating > 0 ? ` · Vlerësimi ${doctor.rating.toFixed(1).replace('.', ',')}` : ''}</Muted>
        </View>
      </Pressable>
      {slots.length ? (
        <>
          <View style={st.availability}>
            <Icon ios="calendar" md="event_available" size={18} color={c.blueText} />
            <Text style={st.availabilityText}>E lirë {dayPhrase(slots[0])}</Text>
          </View>
          <SlotGrid slots={slots} doctorName={doctor.name} onSelect={(start) => openAccountScreen('book', {
            pathname: '/patient/book',
            params: { doctorId: doctor.id, start: String(start) },
          })} />
        </>
      ) : (
        <>
          <Muted>S&rsquo;ka termine këtë javë</Muted>
          <Button label="Telefono" small variant="ghost" onPress={callDoctor} />
        </>
      )}
    </Card>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  filters: { gap: 12 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touch.primary, paddingHorizontal: 14,
    borderWidth: 2, borderRadius: radius.input, borderCurve: 'continuous', borderColor: c.field, backgroundColor: c.card,
  },
  input: { ...type.body, color: c.ink, flex: 1, minWidth: 0, minHeight: touch.min, paddingVertical: 8 },
  searchFocused: { borderColor: c.blue },
  chips: { gap: 8 },
  cards: { gap: 10 },
  card: { gap: 12 },
  cardBody: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: touch.min },
  pressed: { opacity: 0.8 },
  scaled: { transform: [{ scale: 0.97 }] },
  avatar: {
    minWidth: 52, minHeight: 52, padding: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.blueSoft, borderRadius: radius.label, borderCurve: 'continuous',
  },
  initials: { ...sys.bold, fontSize: 18, color: c.blueText },
  details: { flex: 1 },
  name: { ...type.body, ...sys.bold, fontSize: 18, color: c.ink },
  availability: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  availabilityText: { ...type.meta, ...sys.bold, color: c.ink, flexShrink: 1 },
}));
