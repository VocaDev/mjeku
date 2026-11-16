// The doctor sets their own working days and hours (MVP 13). Free slots for patients follow from them.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Button, Card, Chip, Icon, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { SLOT_OPTIONS, getWorkingHours, listFreeSlots, setWorkingHours, startOfDay, type DayHours, type WorkingHours } from '@/data/api';
import { minutesLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useRefresh } from '@/lib/useRefresh';
import { f, makeStyles, useColors } from '@/theme';

const DAY = 86_400_000;
const STEP = 30;
const DAY_NAMES = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
/** Monday first; `Date.getDay()` numbers (0 = Sunday). */
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const OPEN: DayHours = { from: 9 * 60, to: 16 * 60 };

const clone = (w: WorkingHours): WorkingHours => ({ slotMinutes: w.slotMinutes, days: w.days.map((d) => (d ? { ...d } : null)) });

export default function DoctorHours() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const today = startOfDay();
  const { data, refresh } = useQuery(
    () =>
      Promise.all([
        getWorkingHours(docId),
        Promise.all(Array.from({ length: 7 }, (_, i) => listFreeSlots(docId, today + i * DAY))),
      ]),
    [docId, today],
  );
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [draft, setDraft] = useState<WorkingHours | null>(null);
  const [saved, setSaved] = useState(false);

  const [stored, week] = data ?? [];
  const hours = draft ?? stored ?? null;

  if (!hours) {
    return (
      <Screen refreshing={refreshing} onRefresh={onRefresh}>
        <Skeleton lines={3} />
      </Screen>
    );
  }

  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(stored);
  const tooShort = hours.days.some((d) => d && d.to - d.from < hours.slotMinutes);
  const workingDays = hours.days.filter(Boolean).length;
  const freeThisWeek = (week ?? []).reduce((n, d) => n + d.length, 0);

  const edit = (change: (w: WorkingHours) => void) => {
    haptic.tick();
    const next = clone(hours);
    change(next);
    setDraft(next);
    setSaved(false);
  };

  const save = async () => {
    if (!draft) return;
    const res = await setWorkingHours(docId, draft);
    if (!res.ok) {
      haptic.error();
      Alert.alert('Orari nuk u ruajt', 'Çdo ditë pune duhet të nisë para se të mbarojë dhe të nxë të paktën një termin.');
      return;
    }
    haptic.success();
    setDraft(null);
    setSaved(true);
    if (res.outsideHours > 0) {
      Alert.alert(
        'Orari u ruajt',
        res.outsideHours === 1
          ? '1 termin i caktuar bie jashtë orarit të ri. Mbetet i vlefshëm; shikoje te Terminet.'
          : `${res.outsideHours} termine të caktuara bien jashtë orarit të ri. Mbeten të vlefshme; shikoji te Terminet.`,
      );
    }
  };

  const stepper = (label: string, value: number, onChange: (next: number) => void, min: number, max: number) => (
    <View style={st.stepper}>
      <Muted style={{ fontSize: 13 }}>{label}</Muted>
      <View style={st.stepRow}>
        <Pressable
          onPress={() => onChange(value - STEP)}
          disabled={value - STEP < min}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={`${label}: më herët`}
          style={({ pressed }) => [st.stepBtn, (pressed || value - STEP < min) && { opacity: 0.4 }]}>
          <Icon ios="minus" md="remove" size={18} />
        </Pressable>
        <Text style={st.time} maxFontSizeMultiplier={1.3}>
          {minutesLabel(value)}
        </Text>
        <Pressable
          onPress={() => onChange(value + STEP)}
          disabled={value + STEP > max}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={`${label}: më vonë`}
          style={({ pressed }) => [st.stepBtn, (pressed || value + STEP > max) && { opacity: 0.4 }]}>
          <Icon ios="plus" md="add" size={18} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Muted>
        Pacientët rezervojnë vetëm brenda këtyre orëve. {workingDays} ditë pune në javë
        {week ? `, ${freeThisWeek} orë të lira në 7 ditët e ardhshme` : ''}.
      </Muted>

      <SectionTitle>Kohëzgjatja e terminit</SectionTitle>
      <View style={st.chips}>
        {SLOT_OPTIONS.map((m) => (
          <Chip key={m} label={`${m} min`} active={hours.slotMinutes === m} color={c.blue} onPress={() => edit((w) => (w.slotMinutes = m))} />
        ))}
      </View>

      <SectionTitle>Ditët e punës</SectionTitle>
      {ORDER.map((d) => {
        const day = hours.days[d];
        const short = !!day && day.to - day.from < hours.slotMinutes;
        return (
          <Card key={d} style={{ gap: 10 }}>
            <View style={st.dayRow}>
              <Text style={st.dayName}>{DAY_NAMES[d]}</Text>
              <Switch
                value={!!day}
                onValueChange={(on) => edit((w) => (w.days[d] = on ? { ...OPEN } : null))}
                trackColor={{ true: c.blue }}
                accessibilityLabel={`${DAY_NAMES[d]}: punoj`}
              />
            </View>
            {day ? (
              <>
                <View style={st.stepRow2}>
                  {stepper('Nga', day.from, (next) => edit((w) => (w.days[d] = { from: next, to: w.days[d]!.to })), 0, day.to - STEP)}
                  {stepper('Deri', day.to, (next) => edit((w) => (w.days[d] = { from: w.days[d]!.from, to: next })), day.from + STEP, 24 * 60)}
                </View>
                {short ? <Text style={st.warn}>Ky interval është më i shkurtër se një termin ({hours.slotMinutes} min).</Text> : null}
              </>
            ) : (
              <Muted>Pushim</Muted>
            )}
          </Card>
        );
      })}

      <Button label="Ruaj orarin" variant="blue" disabled={!dirty || tooShort} onPress={() => void save()} />
      {dirty ? (
        <Button label="Hiq ndryshimet" variant="ghost" small onPress={() => setDraft(null)} />
      ) : saved ? (
        <Muted style={{ textAlign: 'center' }}>Orari u ruajt. Pacientët e shohin menjëherë.</Muted>
      ) : null}
      <Muted style={{ fontSize: 13 }}>
        Termini ekzistues nuk preket kur e ndryshon orarin: mbetet i vlefshëm edhe nëse bie jashtë tij.
      </Muted>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
    dayName: { fontFamily: f.bodyBold, fontSize: 18, color: c.ink },
    stepRow2: { flexDirection: 'row', gap: 16 },
    stepper: { flex: 1, gap: 4 },
    stepRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    stepBtn: {
      width: 40,
      height: 40,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    time: { fontFamily: f.display, fontSize: 22, color: c.blue, minWidth: 56, textAlign: 'center' },
    warn: { fontFamily: f.body, fontSize: 14, color: c.red },
  }),
);
