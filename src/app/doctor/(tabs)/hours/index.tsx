// The doctor sets their own working days and hours (MVP 13). Free slots for patients follow from them.
// Every valid change is saved at once: there is no draft to lose by switching tabs.
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { Button, Card, Chip, Icon, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { SLOT_OPTIONS, getWorkingHours, listFreeSlots, setWorkingHours, startOfDay, type DayHours, type WorkingHours } from '@/data/api';
import { freeSlotsLabel, minutesLabel } from '@/lib/format';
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

/** A working day too short for one appointment: such a schedule can't be saved. */
const isShort = (d: DayHours | null, slotMinutes: number) => !!d && d.to - d.from < slotMinutes;

/**
 * How saving the schedule `of` went. `outside` counts upcoming appointments that no longer fit the saved hours.
 * A result is shown only while `of` is still on screen, so a late answer for an older change is ignored.
 */
type SaveResult = { of: WorkingHours } & ({ ok: true; outside: number } | { ok: false });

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
  // What is on screen after the first edit. It stays ahead of `stored` while a save is on its way,
  // and while a change can't be saved yet.
  const [draft, setDraft] = useState<WorkingHours | null>(null);
  const [lastResult, setResult] = useState<SaveResult | null>(null);

  const [stored, week] = data ?? [];
  const hours = draft ?? stored ?? null;

  if (!hours) {
    return (
      <Screen refreshing={refreshing} onRefresh={onRefresh}>
        <Skeleton lines={3} />
      </Screen>
    );
  }

  const tooShort = hours.days.some((d) => isShort(d, hours.slotMinutes));
  const workingDays = hours.days.filter(Boolean).length;
  const freeThisWeek = (week ?? []).reduce((n, d) => n + d.length, 0);

  const result = lastResult && lastResult.of === draft ? lastResult : null;

  const save = async (next: WorkingHours) => {
    const res = await setWorkingHours(docId, next);
    if (!res.ok) haptic.error();
    setResult(res.ok ? { of: next, ok: true, outside: res.outsideHours } : { of: next, ok: false });
  };

  const edit = (change: (w: WorkingHours) => void) => {
    haptic.tick();
    const next = clone(hours);
    change(next);
    setDraft(next);
    if (!next.days.some((d) => isShort(d, next.slotMinutes))) void save(next);
  };

  const status = tooShort ? (
    <>
      <Text style={st.warn}>Ndryshimi nuk është ruajtur ende: një ditë pune është më e shkurtër se një termin.</Text>
      <Button label="Kthe orarin e ruajtur" variant="ghost" small onPress={() => setDraft(null)} />
    </>
  ) : result && !result.ok ? (
    <Text style={st.warn}>Orari nuk u ruajt. Çdo ditë pune duhet të nisë para se të mbarojë dhe të nxë të paktën një termin.</Text>
  ) : result ? (
    <>
      <Text style={st.ok}>Orari u ruajt. Pacientët e shohin menjëherë.</Text>
      {result.outside ? (
        <Text style={st.warn}>
          {result.outside === 1
            ? '1 termin i caktuar bie jashtë orarit të ri. Mbetet i vlefshëm; shikoje te Terminet.'
            : `${result.outside} termine të caktuara bien jashtë orarit të ri. Mbeten të vlefshme; shikoji te Terminet.`}
        </Text>
      ) : null}
    </>
  ) : (
    <Muted>Ndryshimet ruhen automatikisht.</Muted>
  );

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
        {week ? `, ${freeSlotsLabel(freeThisWeek)} në 7 ditët e ardhshme` : ''}.
      </Muted>
      <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
        {status}
      </View>

      <SectionTitle>Kohëzgjatja e terminit</SectionTitle>
      <View style={st.chips}>
        {SLOT_OPTIONS.map((m) => (
          <Chip key={m} label={`${m} min`} active={hours.slotMinutes === m} color={c.blue} onPress={() => edit((w) => (w.slotMinutes = m))} />
        ))}
      </View>

      <SectionTitle>Ditët e punës</SectionTitle>
      {ORDER.map((d) => {
        const day = hours.days[d];
        const short = isShort(day, hours.slotMinutes);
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
                {short ? (
                  <Text style={st.warn}>
                    Ky interval është më i shkurtër se një termin ({hours.slotMinutes} min). Orari ruhet kur ta zgjatësh.
                  </Text>
                ) : null}
              </>
            ) : (
              <Muted>Pushim</Muted>
            )}
          </Card>
        );
      })}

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
    ok: { fontFamily: f.bodyBold, fontSize: 14, color: c.green },
  }),
);
