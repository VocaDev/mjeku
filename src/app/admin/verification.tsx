// Admin: check one registration's licence side by side with the data, then approve or refuse (MVP 14).
// The check against the official register is done by hand; the two ticks record that it was done.
// Approving or refusing is written after 5 seconds, so "Zhbëj" can take it back without any extra question.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { verificationKey } from '@/components/admin/keys';
import { Field } from '@/components/Field';
import { showToast, usePendingKeys } from '@/components/Toast';
import { Body, Button, Card, Chip, Empty, ErrorState, Icon, Muted, Notice, Pill, Screen, Skeleton, Title } from '@/components/ui';
import {
  approveVerification, getVerification, listVerifications, rejectVerification, restoreProvider, setProfileLocation, suspendProvider, validCoordinates,
  type VerificationKind,
} from '@/data/api';
import { dayLabel, hhmm, timeAgo } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';
import { makeStyles, radius, sys, touch, type, useColors } from '@/theme';

const SUSPEND_REASONS = ['Licenca ka skaduar', 'Licenca u tërhoq', 'Ankesa nga pacientët'];
const REASONS = ['Licenca ka skaduar', 'Emri nuk përputhet', 'Dokumenti nuk lexohet'];

const isKind = (k: unknown): k is VerificationKind => k === 'pharmacy' || k === 'doctor';

/** "42.8914, 20.866" as copied from a map app (latitude first). */
function parseCoords(text: string): { latitude: number; longitude: number } | null {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  return validCoordinates(latitude, longitude) ? { latitude, longitude } : null;
}

const showCoords = (lat?: number, lng?: number) =>
  lat === undefined || lng === undefined ? '' : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

/** "27.12.2026": a suspension can be from another year. */
const fullDate = (time: number) => {
  const date = new Date(time);
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
};

const leave = () => (router.canGoBack() ? router.back() : router.replace('/admin/verify'));

export default function VerifyLicense() {
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const kind = isKind(params.kind) ? params.kind : 'pharmacy';
  const id = params.id ?? '';
  return <VerifyRequest key={`${kind}:${id}`} kind={kind} id={id} />;
}

function VerifyRequest({ kind, id }: { kind: VerificationKind; id: string }) {
  const c = useColors();
  const st = useStyles();
  const pendingKeys = usePendingKeys();
  const { data: item, error, refresh } = useQuery(() => getVerification(kind, id), [kind, id]);
  const { data: queue } = useQuery(() => listVerifications('pending'), []);

  const [registry, setRegistry] = useState(false);
  const [address, setAddress] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  // null: show the confirmed point, or the one suggested at signup, as it is.
  const [coordsText, setCoordsText] = useState<string | null>(null);
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const waiting = queue?.filter((q) => !pendingKeys.has(verificationKey(q.kind, q.id))).length;
  const back = (
    <Pressable accessibilityRole="button" onPress={leave} style={st.back}>
      <Icon ios="arrow.left" md="arrow_back" size={22} />
      <Text style={st.backText} maxFontSizeMultiplier={1.4}>
        Verifikimet{waiting ? ` (${waiting})` : ''}
      </Text>
    </Pressable>
  );

  if (item === undefined) {
    return (
      <Screen header={false}>
        {back}
        {error ? <ErrorState onRetry={() => void refresh()} /> : <><Skeleton lines={3} /><Skeleton lines={2} /></>}
      </Screen>
    );
  }
  if (item === null) {
    return (
      <Screen header={false}>
        {back}
        <Empty title="Kërkesa nuk u gjet" text="Mund të jetë vendosur tashmë." actionLabel="Kthehu te verifikimet" onAction={leave} />
      </Screen>
    );
  }

  const isPharmacy = item.kind === 'pharmacy';
  const registryLabel = isPharmacy ? 'Emri përputhet me regjistrin e AKPPM-së' : 'Emri përputhet me regjistrin e Odës së Mjekëve';
  const addressLabel = isPharmacy ? `Adresa u kontrollua në hartë: ${item.subtitle}` : 'Adresa e ordinancës u kontrollua në hartë';
  const key = verificationKey(item.kind, item.id);
  const deciding = pendingKeys.has(key);
  const pending = item.status === 'pending';
  const located = item.locationConfirmed;
  const ready = registry && address && located;
  const showingPoint = located && !editingLocation;
  const coordsValue = coordsText ?? showCoords(item.latitude, item.longitude);

  const confirmLocation = async () => {
    const point = parseCoords(coordsValue);
    if (!point) {
      haptic.error();
      setLocationError('Shkruaj gjerësinë dhe gjatësinë, p.sh. 42.89140, 20.86600.');
      return;
    }
    try {
      if ((await setProfileLocation(item.kind, item.id, point.latitude, point.longitude)) === 'ok') {
        haptic.success();
        setCoordsText(null);
        setEditingLocation(false);
        setLocationError(null);
        await refresh();
        return;
      }
    } catch {
      // Falls through to the message.
    }
    haptic.error();
    setLocationError('Vendndodhja s’u ruajt. Provo përsëri.');
  };

  const approve = () => {
    if (!ready) return;
    haptic.success();
    showToast({
      message: `${item.name} u miratua dhe u publikua`,
      pendingKeys: [key],
      commit: async () => {
        try {
          const res = await approveVerification(item.kind, item.id, { registry, address });
          if (res === 'ok') return;
          if (res === 'needs-location') return `${item.name} nuk u miratua: konfirmo vendndodhjen në hartë dhe provo përsëri.`;
        } catch {
          // The request comes back to the queue below.
        }
        return `${item.name} nuk u miratua. Hape kërkesën dhe provo përsëri.`;
      },
    });
    leave();
  };

  const reject = () => {
    const why = reason.trim();
    if (!why) return;
    haptic.warning();
    showToast({
      message: `${item.name} u refuzua`,
      pendingKeys: [key],
      commit: async () => {
        try {
          if ((await rejectVerification(item.kind, item.id, why)) === 'ok') return;
        } catch {
          // The request comes back to the queue below.
        }
        return `${item.name} nuk u refuzua. Hape kërkesën dhe provo përsëri.`;
      },
    });
    leave();
  };

  const suspend = () => {
    const why = reason.trim();
    if (!why) return;
    haptic.warning();
    showToast({
      message: `${item.name} u pezullua`,
      pendingKeys: [key],
      commit: async () => {
        try {
          if ((await suspendProvider(item.kind, item.id, why)) === 'ok') return;
        } catch {
          // The profile comes back to the list below.
        }
        return `${item.name} nuk u pezullua. Hape profilin dhe provo përsëri.`;
      },
    });
    leave();
  };

  const restore = () => {
    haptic.success();
    showToast({
      message: `${item.name} u rikthye`,
      pendingKeys: [key],
      commit: async () => {
        try {
          if ((await restoreProvider(item.kind, item.id)) === 'ok') return;
        } catch {
          // The profile comes back to the list below.
        }
        return `${item.name} nuk u rikthye. Hape profilin dhe provo përsëri.`;
      },
    });
    leave();
  };

  const check = (label: string, on: boolean, set: (v: boolean) => void) => (
    <Pressable
      onPress={() => {
        haptic.tick();
        set(!on);
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={st.check}>
      <Icon
        ios={on ? 'checkmark.circle.fill' : 'circle'}
        md={on ? 'check_circle' : 'radio_button_unchecked'}
        size={28}
        color={on ? c.greenText : c.field}
      />
      <Text style={st.checkText} maxFontSizeMultiplier={1.4}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen header={false}>
      {back}
      <View>
        <Title>{item.name}</Title>
        <Muted>
          {isPharmacy ? 'Barnatore' : 'Mjek'} · licenca nr. {item.licenseNumber} · dorëzuar {timeAgo(item.submittedAt)}
        </Muted>
        <Muted>{dayLabel(item.submittedAt)}, {hhmm(item.submittedAt)} · {item.subtitle}</Muted>
      </View>

      <View style={st.document} accessible accessibilityLabel={`Dokumenti i ngarkuar: ${item.licenseFile}`}>
        <Icon ios="doc.text" md="description" size={36} color={c.muted} />
        <Text style={st.fileName} maxFontSizeMultiplier={1.4}>{item.licenseFile}</Text>
        <Muted style={{ textAlign: 'center' }}>
          {isPharmacy ? 'Farmacisti përgjegjës' : 'Mjeku'}: {item.responsible}
        </Muted>
      </View>

      {item.suspendedBefore ? (
        <Notice tone="warn" text={`Licenca me këtë numër u pezullua më ${fullDate(item.suspendedBefore.at)}${item.suspendedBefore.name ? ` te profili “${item.suspendedBefore.name}”` : ''}. Arsyeja: ${item.suspendedBefore.reason}`} />
      ) : null}

      {deciding ? (
        <Notice tone="info" text="Vendimi po ruhet. Mund ta zhbësh nga njoftimi poshtë." />
      ) : pending ? (
        <>
          {check(registryLabel, registry, setRegistry)}
          {check(addressLabel, address, setAddress)}

          <Card style={st.location}>
            <View style={st.locationHead}>
              <Body style={{ ...sys.bold, flexShrink: 1 }}>Vendndodhja në hartë</Body>
              {located ? (
                <Pill label="Konfirmuar" color={c.greenText} bg={c.greenSoft} />
              ) : (
                <Pill label="Pa konfirmuar" color={c.red} bg={c.redSoft} />
              )}
            </View>
            {showingPoint ? (
              <>
                <Text style={st.coords} selectable>{showCoords(item.latitude, item.longitude)}</Text>
                <Button label="Ndrysho" variant="ghost" small onPress={() => setEditingLocation(true)} style={st.locationButton} />
              </>
            ) : (
              <>
                <Muted>
                  {item.latitude !== undefined
                    ? 'Pika e dërguar gjatë regjistrimit. Krahasoje me adresën para se ta konfirmosh.'
                    : 'Ngjite pikën nga harta (gjerësia, gjatësia). Pacientët e shohin profilin dhe distancën sipas saj.'}
                </Muted>
                <Field
                  label="Koordinatat"
                  value={coordsValue}
                  onChangeText={(text) => {
                    setCoordsText(text);
                    setLocationError(null);
                  }}
                  placeholder="42.89140, 20.86600"
                  keyboardType="numbers-and-punctuation"
                  autoCorrect={false}
                  invalid={!!locationError}
                  returnKeyType="done"
                />
                <Button label="Konfirmo vendndodhjen" variant="ink" disabled={!coordsValue.trim()} onPress={() => void confirmLocation()} />
              </>
            )}
            {locationError ? <Notice tone="error" text={locationError} /> : null}
          </Card>

          {rejecting ? (
            <Card style={st.reject}>
              <Body style={{ ...sys.bold }}>Pse e refuzon?</Body>
              <Muted>Arsyen e sheh personi te profili i vet.</Muted>
              <View style={st.chips}>
                {REASONS.map((r) => (
                  <Chip key={r} label={r} active={reason === r} color={c.red} onPress={() => setReason(r)} />
                ))}
              </View>
              <Field label="Ose shkruaje vetë" value={reason} onChangeText={setReason} placeholder="Arsyeja" returnKeyType="done" />
              <Button label="Konfirmo refuzimin" variant="danger" disabled={!reason.trim()} onPress={reject} />
              <Button label="Anulo" variant="link" small onPress={() => setRejecting(false)} />
            </Card>
          ) : (
            <>
              <Button label="Mirato dhe publiko" variant="green" disabled={!ready} onPress={approve} />
              {!registry || !address ? (
                <Muted style={{ textAlign: 'center' }}>Shëno të dy kontrollet para se ta miratosh.</Muted>
              ) : !located ? (
                <Muted style={{ textAlign: 'center' }}>Konfirmo vendndodhjen në hartë para se ta miratosh.</Muted>
              ) : null}
              {/* 24 px of air between the two decisions, so one is never tapped for the other. */}
              <Button label="Refuzo" variant="danger" onPress={() => setRejecting(true)} style={st.refuse} />
            </>
          )}
        </>
      ) : (
        <>
        <Card>
          <Pill
            label={item.status === 'verified' ? 'Miratuar' : item.status === 'suspended' ? 'Pezulluar' : 'Refuzuar'}
            color={item.status === 'verified' ? c.greenText : c.red}
            bg={item.status === 'verified' ? c.greenSoft : c.redSoft}
          />
          {item.decidedAt ? <Muted>{dayLabel(item.decidedAt)}, {hhmm(item.decidedAt)}</Muted> : null}
          {item.note ? <Body>Arsyeja: {item.note}</Body> : null}
        </Card>
        {item.status === 'suspended' ? (
          <>
            <Button label="Riktheje profilin" variant="green" onPress={restore} />
            <Muted style={{ textAlign: 'center' }}>
              {isPharmacy ? 'Rezervimet' : 'Terminet'} që u anuluan nuk kthehen.
            </Muted>
          </>
        ) : item.status !== 'verified' ? null : rejecting ? (
          <Card style={st.reject}>
            <Body style={{ ...sys.bold }}>Pse e pezullon?</Body>
            <Muted>
              {isPharmacy
                ? 'Barnatorja nuk shfaqet më te pacientët. Rezervimet e hapura anulohen dhe pacientët njoftohen.'
                : 'Mjeku nuk shfaqet më te pacientët. Terminet e ardhshme anulohen dhe pacientët njoftohen.'}
              {' '}Arsyen e sheh vetëm pronari i profilit.
            </Muted>
            <View style={st.chips}>
              {SUSPEND_REASONS.map((r) => (
                <Chip key={r} label={r} active={reason === r} color={c.red} onPress={() => setReason(r)} />
              ))}
            </View>
            <Field label="Ose shkruaje vetë" value={reason} onChangeText={setReason} placeholder="Arsyeja" maxLength={500} returnKeyType="done" />
            <Button label="Konfirmo pezullimin" variant="danger" disabled={!reason.trim()} onPress={suspend} />
            <Button label="Anulo" variant="link" small onPress={() => setRejecting(false)} />
          </Card>
        ) : (
          <Button label="Pezullo profilin" variant="danger" onPress={() => setRejecting(true)} style={st.refuse} />
        )}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: touch.min, minWidth: touch.min },
    backText: { ...type.body, ...sys.bold, color: c.ink, flexShrink: 1 },
    document: {
      minHeight: 150,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      padding: 20,
      borderRadius: radius.card, borderCurve: 'continuous',
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: c.field,
      backgroundColor: c.card2,
    },
    fileName: { ...type.body, ...sys.bold, color: c.ink, textAlign: 'center' },
    check: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: touch.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.button, borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: c.line,
      backgroundColor: c.card,
    },
    checkText: { ...type.body, color: c.ink, flex: 1 },
    refuse: { marginTop: 14 },
    reject: { gap: 12 },
    location: { gap: 10 },
    locationHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
    locationButton: { alignSelf: 'flex-start' },
    coords: { ...type.body, ...sys.bold, color: c.ink, fontVariant: ['tabular-nums'] },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  }),
);
