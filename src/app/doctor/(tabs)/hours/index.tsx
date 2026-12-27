import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { TimeOffList } from '@/components/doctors/time-off';
import { TopTitle } from '@/components/nav';
import { useUser } from '@/auth/AuthContext';
import { showToast, usePendingKeys } from '@/components/Toast';
import { Button, Card, Chip, Divider, ErrorState, Icon, Muted, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { SLOT_OPTIONS, getWorkingHours, listFreeSlots, setWorkingHours, startOfDay, type DayHours, type WorkingHours } from '@/data/api';
import { freeSlotsLabel, minutesLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { useNow } from '@/lib/useNow';
import { useRefresh } from '@/lib/useRefresh';
import { cardShadow, makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const STEP = 30;
// react-native-web colours the thumb of a switch that is on with `activeThumbColor` (native ignores the prop).
const WEB_THUMB = { activeThumbColor: '#FFFFFF' } as object;

const DAY_NAMES = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const OPEN: DayHours = { from: 9 * 60, to: 16 * 60 };
const isShort = (day: DayHours | null, slotMinutes: number) => !!day && day.to - day.from < slotMinutes;

type SaveResult = { of: WorkingHours } & ({ ok: true; outside: number } | { ok: false; invalid: boolean });

export default function DoctorHours() {
  const c = useColors();
  const st = useStyles();
  const user = useUser();
  const docId = user.linkedId ?? 'd1';
  const today = startOfDay(useNow());
  const pendingKey = 'doctor:hours:' + docId;
  const pending = usePendingKeys().has(pendingKey);
  const { data, error, refresh } = useQuery(async () => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(today);
      day.setDate(day.getDate() + i);
      return day.getTime();
    });
    const [stored, week] = await Promise.all([
      getWorkingHours(docId),
      Promise.all(days.map((day) => listFreeSlots(docId, day))),
    ]);
    return { docId, stored, free: week.reduce((sum, slots) => sum + slots.length, 0) };
  }, [docId, today]);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const [draft, setDraft] = useState<WorkingHours | null>(null);
  const [lastResult, setResult] = useState<SaveResult | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [enqueueSave] = useState(() => {
    let pendingWrite = Promise.resolve();
    return (write: () => ReturnType<typeof setWorkingHours>) => {
      const result = pendingWrite.then(write);
      pendingWrite = result.then(() => undefined, () => undefined);
      return result;
    };
  });

  const loaded = data?.docId === docId ? data : undefined;
  const hours = draft ?? loaded?.stored;
  if (!hours) {
    return (
      <Screen large refreshing={refreshing} onRefresh={onRefresh}>
        <TopTitle title="Orari i punës" />
        {error || loaded
          ? <ErrorState actionVariant="blue" text="Orari nuk u ngarkua. Kontrollo lidhjen dhe provo përsëri." onRetry={() => void onRefresh()} />
          : <Skeleton lines={3} />}
      </Screen>
    );
  }

  const tooShort = hours.days.some((d) => isShort(d, hours.slotMinutes));
  const result = lastResult?.of === draft ? lastResult : null;
  const monday = hours.days[1];

  async function persist(next: WorkingHours) {
    try {
      const saved = await enqueueSave(() => setWorkingHours(docId, next));
      setResult(saved.ok
        ? { of: next, ok: true, outside: saved.outsideHours }
        : { of: next, ok: false, invalid: saved.reason === 'invalid' });
      if (!saved.ok) haptic.error();
    } catch {
      haptic.error();
      setResult({ of: next, ok: false, invalid: false });
    }
  }

  function edit(next: WorkingHours) {
    haptic.tick();
    setDraft(next);
    if (next.days.some((d) => isShort(d, next.slotMinutes))) return;
    showToast({
      message: 'Orari u ndryshua',
      pendingKeys: [pendingKey],
      commit: () => persist(next),
      undo: () => setDraft(draft),
    });
  }

  function updateDay(index: number, day: DayHours | null) {
    if (!hours) return;
    edit({ ...hours, days: hours.days.map((old, i) => i === index ? day : old) });
  }

  const stepper = (label: string, value: number, onChange: (next: number) => void, min: number, max: number) => (
    <View style={st.stepper}>
      <Muted>{label}</Muted>
      <View style={st.stepRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={label + ', më herët'}
          disabled={value - STEP < min} onPress={() => onChange(value - STEP)}
          style={({ pressed }) => [st.stepButton, pressed && st.stepPressed, value - STEP < min && st.stepDisabled]}>
          <Text style={st.stepSign}>−</Text>
        </Pressable>
        <Text style={st.stepTime}>{minutesLabel(value)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={label + ', më vonë'}
          disabled={value + STEP > max} onPress={() => onChange(value + STEP)}
          style={({ pressed }) => [st.stepButton, pressed && st.stepPressed, value + STEP > max && st.stepDisabled]}>
          <Text style={st.stepSign}>+</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Orari i punës" />
      <Muted>Pacientët shohin vetëm orët brenda këtij orari.</Muted>

      <Card style={st.schedule}>
        {ORDER.map((index, position) => {
          const day = hours.days[index];
          const short = isShort(day, hours.slotMinutes);
          const opened = !!day && (expanded === index || short);
          const name = DAY_NAMES[index];
          const label = day ? minutesLabel(day.from) + '–' + minutesLabel(day.to) : 'Pushim';
          return (
            <View key={index}>
              {position ? <Divider /> : null}
              <View style={st.dayRow}>
                {day ? (
                  <Pressable accessibilityRole="button" aria-expanded={opened}
                    accessibilityLabel={name + ', ' + label + ', ndrysho orët'}
                    onPress={() => setExpanded(expanded === index ? null : index)}
                    style={({ pressed }) => [st.dayBody, pressed && { backgroundColor: c.blueSoft }]}>
                    <Text style={st.dayName}>{name}</Text>
                    <Text style={st.time}>{label}</Text>
                  </Pressable>
                ) : (
                  <View style={st.dayBody}>
                    <Text style={st.dayName}>{name}</Text>
                    <Muted>{label}</Muted>
                  </View>
                )}
                <Pressable accessibilityRole="switch" aria-checked={!!day}
                  accessibilityLabel={name + (day ? ', ditë pune' : ', pushim')}
                  onPress={() => updateDay(index, day ? null : { ...OPEN })}
                  style={({ pressed }) => [st.switchTarget, pressed && { opacity: 0.75 }]}>
                  {/* The platform's own switch; the whole 48 px area is the target, the switch only draws. */}
                  <View pointerEvents="none" aria-hidden>
                    <Switch value={!!day} thumbColor="#FFFFFF" {...WEB_THUMB} trackColor={{ true: c.blue, false: c.line }} ios_backgroundColor={c.line} />
                  </View>
                </Pressable>
              </View>
              {opened && day ? (
                <View style={st.editor}>
                  {stepper('Nga', day.from, (from) => updateDay(index, { ...day, from }), 0, day.to - STEP)}
                  {stepper('Deri', day.to, (to) => updateDay(index, { ...day, to }), day.from + STEP, 24 * 60)}
                  {short ? <Text style={st.warn}>Ky interval është më i shkurtër se një termin ({hours.slotMinutes} min). Orari ruhet kur ta zgjatësh.</Text> : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>

      <Button label="Njësoj si e hëna (Hën–Pre)" variant="ghost" disabled={!monday}
        icon={<Icon ios="document.on.document" md="content_copy" />}
        onPress={() => {
          if (!monday) return;
          edit({ ...hours, days: hours.days.map((day, i) => i >= 2 && i <= 5 ? { ...monday } : day) });
        }} />
      {!monday ? <Muted>Cakto orët e së hënës për t’i kopjuar te ditët e tjera.</Muted> : null}

      <View style={st.status} accessibilityLiveRegion="polite">
        {tooShort ? (
          <>
            <Text style={st.warn}>Ndryshimi nuk është ruajtur ende: një ditë pune është më e shkurtër se një termin.</Text>
            <Button label="Kthe orarin e ruajtur" variant="ghost" small onPress={() => setDraft(null)} />
          </>
        ) : result && !result.ok ? (
          <>
            <Text style={st.warn}>{result.invalid
              ? 'Orari nuk u ruajt. Çdo ditë pune duhet të nisë para se të mbarojë dhe të nxë të paktën një termin.'
              : 'Orari nuk u ruajt. Kontrollo lidhjen dhe provo përsëri.'}</Text>
            {!result.invalid ? <Button label="Provo përsëri" variant="ghost" small onPress={() => edit(hours)} /> : null}
          </>
        ) : result ? (
          <>
            <View style={st.saved}>
              <Icon ios="checkmark.circle" md="check_circle" color={c.paper} size={20} />
              <Text style={st.savedText}>Orari u ruajt. Pacientët e shohin menjëherë.</Text>
            </View>
            {result.outside ? <Text style={st.warn}>
              {result.outside === 1
                ? '1 termin i caktuar bie jashtë orarit të ri. Mbetet i vlefshëm derisa ta anulosh. Shikoje te Java.'
                : result.outside + ' termine të caktuara bien jashtë orarit të ri. Mbeten të vlefshme derisa t’i anulosh. Shikoji te Java.'}
            </Text> : null}
          </>
        ) : <Muted>{pending ? 'Ndryshimi do të ruhet automatikisht.' : 'Ndryshimet ruhen automatikisht.'}</Muted>}
      </View>

      <SectionTitle>Kohëzgjatja e terminit</SectionTitle>
      <View style={st.chips}>
        {SLOT_OPTIONS.map((m) => (
          <Chip key={m} label={m + ' min'} active={hours.slotMinutes === m} color={c.blue}
            onPress={() => { if (hours.slotMinutes !== m) edit({ ...hours, slotMinutes: m }); }} />
        ))}
      </View>
      <Muted>
        {hours.days.filter(Boolean).length} ditë pune në javë{loaded ? ' · ' + freeSlotsLabel(loaded.free) + ' në 7 ditët e ardhshme' : ''}.
      </Muted>
      <Muted>Terminet e caktuara mbeten të vlefshme edhe kur bien jashtë orarit të ri.</Muted>

      <TimeOffList doctorId={docId} today={today} />
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    schedule: { ...cardShadow(c), paddingHorizontal: 16, paddingVertical: 4 },
    dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    dayBody: { flex: 1, minHeight: touch.min, justifyContent: 'center', paddingVertical: 8, gap: 2, borderRadius: 8, borderCurve: 'continuous' },
    dayName: { ...type.body, ...sys.bold, color: c.ink },
    time: { ...sys.heavy, fontSize: 18, fontVariant: ['tabular-nums'], color: c.blueText },
    switchTarget: { width: 52, minHeight: touch.min, justifyContent: 'center' },
    editor: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: 12 },
    stepper: { flexBasis: 151, flexGrow: 1, gap: 4 },
    stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
    stepButton: { width: touch.min, minHeight: touch.min, borderRadius: radius.button, borderCurve: 'continuous', borderWidth: 1,
      borderColor: c.field, alignItems: 'center', justifyContent: 'center' },
    stepPressed: { backgroundColor: c.blueSoft },
    stepDisabled: { opacity: 0.5 },
    stepSign: { ...type.section, color: c.ink },
    stepTime: { ...sys.heavy, fontSize: 22, color: c.blueText, textAlign: 'center', flexShrink: 1 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    status: { gap: 8 },
    warn: { ...type.meta, color: c.red },
    saved: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.ink, borderRadius: radius.button, borderCurve: 'continuous', padding: 12 },
    savedText: { ...type.meta, color: c.paper, flex: 1 },
  }),
);
