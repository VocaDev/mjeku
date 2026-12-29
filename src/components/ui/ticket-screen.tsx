// "Bari të pret": one reservation, from "sent" to "picked up". The colour of the whole screen is its state, and the title
// says it too. No data and no navigation in here: src/app/patient/reservation/[id].tsx gives it everything.
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RiseDigits } from '@/components/motion';
import type { ReservationStatus } from '@/data/api';
import { hhmm, timeAgo, timeLeft } from '@/lib/format';
import { makeStyles, radius, space, touch, type, useColors, type GroundName } from '@/theme';
import { NowBlock } from './block';
import { Button, ButtonPair } from './button';
import { FormIcon } from './form-icon';
import { Group, Row, Section } from './group';
import { Ground } from './ground';
import { Icon, type IconName } from './icon';
import { ProgressBar } from './progress-bar';
import { CAN_DRAW_QR, QrCode } from './qr-code';
import { LoadingRows, Notice } from './states';
import { StatusText } from './status-text';
import { distanceLabel, rxLabel, shortPharmacy } from './words';
import { Pressable } from './press';

const MINUTE = 60_000;
/** The same as the reminder the backend sends. */
const LAST_MS = 30 * MINUTE;
const LOW_STOCK = 3;

export type TicketState = 'waiting' | 'ready' | 'last' | 'expired' | 'unanswered' | 'refused' | 'cancelled' | 'picked';

/** What the ticket shows for a reservation at this moment. A confirmed one that ran out is `expired` before the server says so. */
export function ticketState(reservation: { status: ReservationStatus | 'unanswered'; expiresAt?: number }, now: number): TicketState {
  switch (reservation.status) {
    case 'pending': return 'waiting';
    case 'rejected': return 'refused';
    case 'confirmed': {
      if (reservation.expiresAt === undefined) return 'ready';
      const left = reservation.expiresAt - now;
      return left <= 0 ? 'expired' : left <= LAST_MS ? 'last' : 'ready';
    }
    default: return reservation.status;
  }
}

/** A pharmacy that has the medicine now. */
export type Offer = {
  pharmacyId: string;
  name: string;
  km: number;
  /** "hapur deri 20:00" */
  hours?: string;
  /** Free boxes. */
  qty: number;
  /** When the pharmacy last touched this stock. */
  seenAt?: number;
};

type Ticket = {
  state: TicketState;
  now: number;
  medicine: { name: string; strength: string; form: string; rx: boolean; rxKnown?: boolean };
  pharmacy: { name: string; km: number; /** Only from the phone's real position. */ walkMinutes?: number };
  /** Four digits, or '' while it is not confirmed. */
  code: string;
  /** What the QR holds, or null when there is none: then only the code is shown. */
  qr: string | null;
  createdAt: number;
  /** Until when the pharmacy can answer. */
  answerBy: number;
  confirmedAt?: number;
  expiresAt?: number;
  closedAt?: number;
  /** Pharmacies that have it now, nearest first, without this one. `undefined` while it loads. */
  offers?: Offer[];
  /** This same pharmacy, when it still has a free box (after `expired`). */
  again?: Offer;
  /** The medicine is in "Barnat e mia". */
  saved?: boolean;
  /** What is running: the pharmacy being reserved, `cancel` or `save`. */
  busy?: string;
  /** The result of the last tap, when it needs words. */
  message?: { tone: 'info' | 'error'; text: string };
  onClose: () => void;
  onShare: () => void;
  onDirections: () => void;
  onCall: () => void;
  onCancel: () => void;
  onReserve: (pharmacyId: string) => void;
  /** The medicine page: every pharmacy, and "ask them all". */
  onSeeAll: () => void;
  onSave: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
};

const GROUND: Record<TicketState, GroundName> = {
  waiting: 'page', ready: 'block', last: 'warn', expired: 'off', unanswered: 'page', refused: 'page', cancelled: 'page', picked: 'page',
};

function heading(t: Ticket): { title: string; text: string } {
  const place = `${t.pharmacy.name}, ${distanceLabel(t.pharmacy.km)}`;
  const short = shortPharmacy(t.pharmacy.name);
  const next = t.offers?.length ? ' E ka një barnatore tjetër afër.' : '';
  switch (t.state) {
    case 'waiting':
      return t.now < t.answerBy
        ? { title: 'Po e konfirmon barnatorja', text: 'Mos u nis ende. Të njoftojmë sapo të përgjigjet.' }
        : { title: 'Përgjigjja po vonohet', text: 'Mos u nis ende. Telefono barnatoren, ose anuloje dhe provo te një tjetër.' };
    case 'ready': return { title: 'Bari të pret', text: place };
    case 'last': {
      const minutes = Math.max(1, Math.ceil(((t.expiresAt ?? t.now) - t.now) / MINUTE));
      const walk = t.pharmacy.walkMinutes ? `. Je rreth ${t.pharmacy.walkMinutes} min larg në këmbë.` : '';
      return { title: minutes === 1 ? 'Edhe 1 minutë' : `Edhe ${minutes} minuta`, text: `${place}${walk}` };
    }
    case 'expired':
      return { title: t.expiresAt ? `Skadoi në ${hhmm(t.expiresAt)}` : 'Rezervimi skadoi', text: 'Kutia u lirua për të tjerët. Kodi nuk vlen më.' };
    case 'refused': return { title: `${short} s'mund ta japë`, text: `Rezervimi u mbyll.${next}` };
    case 'unanswered': return { title: `${short} s'u përgjigj`, text: `Rezervimi u mbyll pas 60 minutash.${next}` };
    case 'cancelled': return { title: 'Rezervimi u anulua', text: t.closedAt ? `Në ${hhmm(t.closedAt)}. S'ke nevojë të bësh asgjë tjetër.` : "S'ke nevojë të bësh asgjë tjetër." };
    case 'picked': return { title: 'E more. Shëndet!', text: t.closedAt ? `${t.pharmacy.name}, në ${hhmm(t.closedAt)}` : t.pharmacy.name };
  }
}

export function TicketScreen(ticket: Ticket) {
  const { state, message, refreshing, onRefresh } = ticket;
  const { title, text } = heading(ticket);
  const live = state === 'ready' || state === 'last';
  return (
    <TicketFrame on={GROUND[state]} onClose={ticket.onClose} onShare={live ? ticket.onShare : undefined} refreshing={refreshing} onRefresh={onRefresh}>
      <TicketTitle title={title} text={text} />
      {message ? <Notice tone={message.tone} text={message.text} /> : null}
      {live ? <Pass {...ticket} />
        : state === 'waiting' ? <Waiting {...ticket} />
        : state === 'picked' ? <Picked {...ticket} />
        : state === 'cancelled' ? <Cancelled {...ticket} />
        : <Closed {...ticket} />}
      {live || state === 'waiting' ? <CancelButton red={!live} busy={ticket.busy === 'cancel'} onCancel={ticket.onCancel} /> : null}
    </TicketFrame>
  );
}

// ---------- frame ----------

/** The empty ticket: its colour, "Mbyll" and "Ndaje". The route also uses it while loading and when nothing was found. */
export function TicketFrame({ on = 'page', children, onClose, onShare, refreshing, onRefresh }: {
  on?: GroundName;
  children: ReactNode;
  onClose: () => void;
  onShare?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const focused = useIsFocused();
  return (
    <Ground on={on} style={styles.fill}>
      {focused && on === 'block' ? <StatusBar style="light" /> : focused && on === 'warn' ? <StatusBar style="dark" /> : null}
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        <Refreshable refreshing={refreshing} onRefresh={onRefresh}>
          <View style={styles.nav}>
            <NavButton icon={{ ios: 'xmark', md: 'close' }} label="Mbyll" onPress={onClose} />
            {onShare ? <NavButton icon={{ ios: 'square.and.arrow.up', md: 'ios_share' }} label="Ndaje" onPress={onShare} /> : null}
          </View>
          {children}
        </Refreshable>
      </SafeAreaView>
    </Ground>
  );
}

function Refreshable({ children, refreshing, onRefresh }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const c = useColors();
  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? (
        <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.secondary} colors={[c.ink]} progressBackgroundColor={c.page} />
      ) : undefined}>
      {children}
    </ScrollView>
  );
}

function NavButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const st = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.navButton, pressed && st.pressed]}>
      <Icon {...icon} size={24} />
      <Text style={st.navLabel} maxFontSizeMultiplier={1.3}>{label}</Text>
    </Pressable>
  );
}

function TicketTitle({ title, text }: { title: string; text: string }) {
  const st = useStyles();
  return (
    <View accessibilityLiveRegion="polite">
      <Text style={st.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>{title}</Text>
      <Text style={st.text}>{text}</Text>
    </View>
  );
}

// ---------- the states ----------

const CODE_SCALE = 1.05;

/** Code, QR, medicine, time left. Always on white, also in the dark: a scanner needs it. */
function Pass({ now, medicine, code, qr, confirmedAt, expiresAt, state, onDirections, onCall }: Ticket) {
  const st = useStyles();
  const { width, fontScale } = useWindowDimensions();
  // Always on one line: read out as one number. The panel has 20 around it and 20 inside.
  const codeSize = Math.min(type.pickupCode.fontSize,
    Math.floor((width - 4 * space[20]) / (Math.max(code.length, 1) * 0.68 * Math.min(fontScale, CODE_SCALE))));
  const left = expiresAt === undefined ? undefined : expiresAt - Math.max(now, confirmedAt ?? now);
  const whole = expiresAt !== undefined && confirmedAt !== undefined ? expiresAt - confirmedAt : 0;
  return (
    <>
      <Ground on="panel" style={styles.panel}>
        <View style={styles.code} accessible accessibilityLabel={`Kodi ${code.split('').join(' ')}`}>
          <RiseDigits text={code} style={[type.pickupCode, { fontSize: codeSize, lineHeight: Math.round(codeSize * 1.05) }]} maxFontSizeMultiplier={CODE_SCALE} />
        </View>
        <QrCode value={qr} size={188} />
        {qr && CAN_DRAW_QR ? null : <PanelText>Trego këtë kod në banak</PanelText>}
        <PanelLine />
        <MedicineLine medicine={medicine} note />
      </Ground>
      {expiresAt !== undefined && left !== undefined ? (
        <View style={styles.time}>
          <View style={styles.timeRow}>
            <Text style={st.left} maxFontSizeMultiplier={1.3}>{state === 'last' ? `Deri në ${hhmm(expiresAt)}` : `Edhe ${timeLeft(left)}`}</Text>
            <Text style={st.until}>{state === 'last' ? 'pastaj lirohet' : `deri në ${hhmm(expiresAt)}`}</Text>
          </View>
          {whole > 0 ? <ProgressBar value={left / whole} accessibilityLabel="Koha e mbetur për ta marrë barin" /> : null}
        </View>
      ) : null}
      <ButtonPair>
        <Button label="Rruga" variant="outline" icon={{ ios: 'arrow.triangle.turn.up.right.diamond', md: 'directions' }} onPress={onDirections} />
        <Button label="Telefono" variant="outline" icon={{ ios: 'phone', md: 'call' }} onPress={onCall} />
      </ButtonPair>
    </>
  );
}

function Waiting({ now, medicine, pharmacy, createdAt, answerBy, onCall }: Ticket) {
  return (
    <>
      <MedicineBand medicine={medicine} />
      <View>
        <Step done title={`Dërguar në ${hhmm(createdAt)}`} text={`${pharmacy.name}, ${distanceLabel(pharmacy.km)}`} />
        <Step title="Farmacisti e shikon raftin"
          text={now < answerBy ? `Nëse s'përgjigjet deri në ${hhmm(answerBy)}, rezervimi mbyllet dhe të tregojmë barnatoren tjetër.` : 'Po zgjat më shumë se zakonisht.'} />
        <Step last title="Kodi del këtu" text="Bari të ruhet 2 orë pas konfirmimit, ose deri në mbyllje." />
      </View>
      <Button label="Telefono barnatoren" variant="soft" icon={{ ios: 'phone', md: 'call' }} onPress={onCall} />
    </>
  );
}

/** Refused, no answer, expired: the way on is the nearest pharmacy that has it, one tap away. */
function Closed({ state, medicine, pharmacy, offers, again, busy, onReserve, onSeeAll }: Ticket) {
  const st = useStyles();
  const [first, ...others] = offers ?? [];
  const rest = again ? offers ?? [] : others;
  return (
    <>
      {again ? (
        <View style={st.box}>
          <MedicineLine medicine={medicine} detail={`${pharmacy.name}, ${distanceLabel(pharmacy.km)}`} />
          <StatusText tone={again.qty > LOW_STOCK ? 'ok' : 'low'} label={again.qty > LOW_STOCK ? 'E ka ende në stok' : stockWords(again.qty)} />
          <Button label="Rezervo përsëri" variant="green" busy={busy === again.pharmacyId} disabled={!!busy && busy !== again.pharmacyId}
            accessibilityLabel={`Rezervo përsëri te ${again.name}`} onPress={() => onReserve(again.pharmacyId)} />
        </View>
      ) : !offers ? (
        <LoadingRows count={2} />
      ) : first ? (
        <NowBlock title={`${first.name} e\u00a0ka`} form={medicine.form}
          lines={[
            [distanceLabel(first.km), first.hours].filter(Boolean).join(', '),
            `${first.qty > LOW_STOCK ? 'Ka në stok' : stockWords(first.qty)}${first.seenAt ? `, përditësuar ${timeAgo(first.seenAt)}` : ''}`,
            `${medicine.name} ${medicine.strength}`,
          ]}
          action={{ label: `Rezervo te ${shortPharmacy(first.name)}`, busy: busy === first.pharmacyId, disabled: !!busy && busy !== first.pharmacyId,
            onPress: () => onReserve(first.pharmacyId) }} />
      ) : (
        <>
          <MedicineBand medicine={medicine} />
          <Text style={st.text}>{"Asnjë barnatore e hapur s'e ka tani. Pyeti të gjitha njëherësh dhe të njoftojmë kur dikush e ka."}</Text>
          <Button label="Pyet barnatoret afër" variant="green" onPress={onSeeAll} />
        </>
      )}
      {offers && (again || first) ? (
        <Section title={rest.length ? (state === 'expired' && again ? 'Ose te një tjetër' : 'Ose') : undefined} style={styles.section}>
          <Group>
            {rest.slice(0, 2).map((offer) => (
              <Row key={offer.pharmacyId} title={offer.name} meta={[distanceLabel(offer.km), offer.hours].filter(Boolean).join(', ')}
                status={<StatusText tone={offer.qty > LOW_STOCK ? 'ok' : 'low'} icon={null} label={offer.qty > LOW_STOCK ? 'Ka në stok' : stockWords(offer.qty)} />}
                action={<Button label="Rezervo" variant="soft" size="small" busy={busy === offer.pharmacyId} disabled={!!busy && busy !== offer.pharmacyId}
                  accessibilityLabel={`Rezervo te ${offer.name}`} onPress={() => onReserve(offer.pharmacyId)} />} />
            ))}
            <Row title="Shiko të gjitha barnatoret" meta="Ose pyeti të gjitha njëherësh" chevron onPress={onSeeAll} />
          </Group>
        </Section>
      ) : null}
    </>
  );
}

function Cancelled({ medicine, onSeeAll }: Ticket) {
  return (
    <>
      <MedicineBand medicine={medicine} />
      <Button label="Rezervoje përsëri" variant="tonal" onPress={onSeeAll} />
    </>
  );
}

function Picked({ medicine, saved, busy, onSave }: Ticket) {
  const st = useStyles();
  return (
    <>
      <MedicineBand medicine={medicine} />
      {saved ? <Text style={st.text}>{'E ke te “Barnat e mia”, që ta gjesh me një prekje herën tjetër.'}</Text> : (
        <Section title="E merr çdo muaj?" style={styles.section}>
          <Text style={[st.text, styles.saveText]}>Ruaje, që ta gjesh me një prekje herën tjetër. Mund të të njoftojmë edhe kur mungon dhe kthehet në stok.</Text>
          <Button label="Ruaje barin" variant="green" busy={busy === 'save'} onPress={onSave} />
        </Section>
      )}
    </>
  );
}

// ---------- parts ----------

const stockWords = (qty: number) => (qty === 1 ? 'Edhe 1 kuti' : `Edhe ${qty} kuti`);

function MedicineLine({ medicine, detail, note }: { medicine: Ticket['medicine']; detail?: string; /** Remind of the prescription. */ note?: boolean }) {
  const st = useStyles();
  const rx = medicine.rxKnown === false ? rxLabel(medicine) : medicine.rx ? (note ? 'Merre recetën me vete' : 'Me recetë') : undefined;
  return (
    <View style={styles.medicine}>
      <FormIcon form={medicine.form} />
      <View style={styles.fill}>
        <Text style={st.name}>{medicine.name} {medicine.strength}</Text>
        <Text style={st.detail}>{detail ?? `1 kuti, ${medicine.form}`}</Text>
        {rx && !detail ? <Text style={st.detail}>{rx}</Text> : null}
      </View>
    </View>
  );
}

/** The medicine between two hairlines. */
function MedicineBand({ medicine }: { medicine: Ticket['medicine'] }) {
  return <View style={useStyles().band}><MedicineLine medicine={medicine} /></View>;
}

const PanelLine = () => <View aria-hidden style={useStyles().line} />;
const PanelText = ({ children }: { children: string }) => <Text style={useStyles().panelText}>{children}</Text>;

function Step({ title, text, done, last }: { title: string; text: string; done?: boolean; last?: boolean }) {
  const c = useColors();
  const st = useStyles();
  return (
    <View style={styles.step} accessible accessibilityLabel={`${title}. ${text}`}>
      <View style={styles.rail}>
        <View style={[styles.dot, done ? { backgroundColor: c.green } : { borderWidth: 2, borderColor: c.field }]} />
        {last ? null : <View style={[styles.thread, { backgroundColor: c.hairline }]} />}
      </View>
      <View style={[styles.fill, !last && styles.stepText]}>
        <Text style={st.name}>{title}</Text>
        <Text style={st.detail}>{text}</Text>
      </View>
    </View>
  );
}

/** At the very bottom, away from the thumb. It asks once more in the same place. */
function CancelButton({ red, busy, onCancel }: { red: boolean; busy: boolean; onCancel: () => void }) {
  const st = useStyles();
  const [asking, setAsking] = useState(false);
  return (
    <View style={styles.cancel}>
      {asking ? (
        <View style={styles.question}>
          <View>
            <Text style={st.name}>Ta anulosh rezervimin?</Text>
            <Text style={st.detail}>Kutia lirohet për të tjerët.</Text>
          </View>
          <ButtonPair>
            <Button label="Jo, mbaje" variant={red ? 'tonal' : 'green'} disabled={busy} onPress={() => setAsking(false)} />
            <Button label="Po, anuloje" variant="outline" busy={busy} onPress={onCancel} />
          </ButtonPair>
        </View>
      ) : <Button label="Anulo rezervimin" variant="destructive" onPress={() => setAsking(true)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: space[20], paddingBottom: space[12], gap: space[20] },
  nav: { flexDirection: 'row', justifyContent: 'space-between', minHeight: touch.row, marginBottom: -space[16] },
  panel: { borderRadius: radius.panel, borderCurve: 'continuous', padding: space[20], gap: space[12] },
  code: { alignItems: 'center' },
  medicine: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  time: { gap: space[8] },
  timeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[12] },
  step: { flexDirection: 'row', gap: space[12] },
  stepText: { paddingBottom: space[20] },
  rail: { width: 16, alignItems: 'center', paddingTop: 4 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  thread: { flex: 1, width: 2, marginTop: 4 },
  section: { marginTop: 0 },
  saveText: { marginBottom: space[16] },
  cancel: { flexGrow: 1, justifyContent: 'flex-end' },
  question: { gap: space[12] },
});

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    navButton: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: touch.row, minWidth: touch.row },
    navLabel: { ...type.rowTitle, color: c.ink },
    pressed: { opacity: 0.6 },
    title: { ...type.title, color: c.ink },
    text: { ...type.body, color: c.secondary, marginTop: 2 },
    left: { ...type.timeLeft, color: c.ink },
    until: { ...type.body, color: c.ink },
    name: { ...type.rowTitle, color: c.ink },
    detail: { ...type.meta, color: c.secondary },
    line: { height: 1, backgroundColor: c.hairline },
    panelText: { ...type.meta, color: c.secondary, textAlign: 'center', marginTop: -space[8] },
    band: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.hairline, paddingVertical: 14 },
    box: { backgroundColor: c.raised, borderRadius: radius.control, borderCurve: 'continuous', padding: space[16], gap: space[12] },
  }),
);
