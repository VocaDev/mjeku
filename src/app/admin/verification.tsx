// Admin: check one registration's licence side by side with the data, then approve or refuse (MVP 14).
// The check against the official register is done by hand; the two switches record that it was done.
// Approving or refusing is written after 5 seconds, so "Zhbëj" can take it back without any extra question.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ChoiceRow } from '@/components/admin/ChoiceRow';
import { verificationKey } from '@/components/admin/keys';
import { LicenseViewer } from '@/components/admin/LicenseViewer';
import { Field } from '@/components/Field';
import { HeaderBack } from '@/components/nav';
import { showToast, usePendingKeys } from '@/components/Toast';
import {
  Avatar, Body, Button, EmptyState, ErrorState, Footnote, Group, LoadingRows, Meta, Notice, OfflineNote,
  Row, Screen, Section, StatusText, SwitchRow, Title, ValueRow,
} from '@/components/ui';
import {
  approveVerification, getDoctor, getLicenseFile, getVerification, rejectVerification, removeDoctorPhoto, restoreProvider, setProfileLocation, suspendProvider,
  type VerificationItem, type VerificationKind,
} from '@/data/api';
import { checkCoords, parsePair } from '@/lib/coords';
import { dayLabel, fullDate, hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useQuery } from '@/lib/useApi';

const SUSPEND_REASONS = ['Licenca ka skaduar', 'Licenca u tërhoq', 'Ankesa nga pacientët'];
const REASONS = ['Licenca ka skaduar', 'Emri nuk përputhet', 'Dokumenti nuk lexohet'];

const isKind = (k: unknown): k is VerificationKind => k === 'pharmacy' || k === 'doctor';

const showCoords = (lat?: number, lng?: number) =>
  lat === undefined || lng === undefined ? '' : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/admin/verify'));

export default function VerifyLicense() {
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const kind = isKind(params.kind) ? params.kind : 'pharmacy';
  const id = params.id ?? '';
  return (
    <>
      <Stack.Screen options={{
        headerShown: true,
        title: '',
        headerBackVisible: false,
        headerLeft: () => <HeaderBack label="Verifikimet" onPress={leave} />,
      }} />
      <VerifyRequest key={`${kind}:${id}`} kind={kind} id={id} />
    </>
  );
}

function VerifyRequest({ kind, id }: { kind: VerificationKind; id: string }) {
  const { data: item, error, refresh } = useQuery(() => getVerification(kind, id), [kind, id]);

  if (item === undefined) {
    return (
      <Screen>
        {error ? <ErrorState onRetry={() => void refresh()} /> : <LoadingRows count={5} />}
      </Screen>
    );
  }
  if (item === null) {
    return (
      <Screen>
        <EmptyState title="Kërkesa nuk u gjet" text="Mund të jetë vendosur tashmë." actionLabel="Kthehu te verifikimet" onAction={leave} />
      </Screen>
    );
  }
  return <Request item={item} stale={!!error} refresh={refresh} />;
}

function Request({ item, stale, refresh }: { item: VerificationItem; stale: boolean; refresh: () => unknown }) {
  const pendingKeys = usePendingKeys();
  const license = useQuery(() => getLicenseFile(item.kind, item.id), [item.kind, item.id]);
  const [registry, setRegistry] = useState(false);
  const [address, setAddress] = useState(false);
  const [deciding, setDeciding] = useState<'reject' | 'suspend'>();

  const isPharmacy = item.kind === 'pharmacy';
  const key = verificationKey(item.kind, item.id);
  const saving = pendingKeys.has(key);
  const pending = item.status === 'pending';
  const located = item.locationConfirmed;
  const noLicense = license.data === null;
  const ready = registry && address && located && !noLicense;

  /** Shows the message with "Zhbëj", writes when the time is up, and goes back to the list at once. */
  const decide = (message: string, failed: string, write: () => Promise<string | void>) => {
    showToast({
      message,
      pendingKeys: [key],
      commit: async () => {
        try {
          return (await write()) || undefined;
        } catch {
          return failed;
        }
      },
    });
    leave();
  };

  const approve = () => {
    if (!ready) return;
    haptic.success();
    const failed = `${item.name} nuk u miratua. Hape kërkesën dhe provo përsëri.`;
    decide(`${item.name} u miratua`, failed, async () => {
      const res = await approveVerification(item.kind, item.id, { registry, address });
      if (res === 'needs-location') return `${item.name} nuk u miratua: konfirmo vendndodhjen dhe provo përsëri.`;
      if (res === 'needs-license') return `${item.name} nuk u miratua: licenca nuk është ngarkuar ende.`;
      if (res !== 'ok') return failed;
    });
  };

  const reject = (reason: string) => {
    haptic.warning();
    const failed = `${item.name} nuk u refuzua. Hape kërkesën dhe provo përsëri.`;
    decide(`${item.name} u refuzua`, failed, async () => {
      if ((await rejectVerification(item.kind, item.id, reason)) !== 'ok') return failed;
    });
  };

  const suspend = (reason: string) => {
    haptic.warning();
    const failed = `${item.name} nuk u pezullua. Hape profilin dhe provo përsëri.`;
    decide(`${item.name} u pezullua`, failed, async () => {
      if ((await suspendProvider(item.kind, item.id, reason)) !== 'ok') return failed;
    });
  };

  const restore = () => {
    haptic.success();
    const failed = `${item.name} nuk u rikthye. Hape profilin dhe provo përsëri.`;
    decide(`${item.name} u rikthye`, failed, async () => {
      if ((await restoreProvider(item.kind, item.id)) !== 'ok') return failed;
    });
  };

  return (
    <Screen avoidKeyboard>
      {stale ? <OfflineNote onRetry={() => void refresh()} /> : null}
      <Title>{item.name}</Title>
      <Meta>{isPharmacy ? 'Barnatore' : 'Mjek'}, {item.subtitle}</Meta>

      {item.suspendedBefore ? (
        <Notice tone="warn" text={`Licenca me këtë numër u pezullua më ${fullDate(item.suspendedBefore.at)}${item.suspendedBefore.name ? ` te profili “${item.suspendedBefore.name}”` : ''}. Arsyeja: ${item.suspendedBefore.reason}`} />
      ) : null}
      {item.refusedBefore ? (
        <Notice tone="warn" text={`U refuzua më ${fullDate(item.refusedBefore.at)} dhe u dërgua përsëri. Arsyeja: ${item.refusedBefore.reason}`} />
      ) : null}

      <Group>
        <ValueRow label="Numri i licencës" value={item.licenseNumber} />
        <ValueRow label={isPharmacy ? 'Farmacisti përgjegjës' : 'Mjeku'} value={item.responsible} />
        <ValueRow label="Dorëzuar" value={`${dayLabel(item.submittedAt)}, ${hhmm(item.submittedAt)}`} />
      </Group>

      <Section title="Licenca">
        <LicenseViewer file={license.data} error={license.error} refresh={license.refresh} fileName={item.licenseFile} />
      </Section>

      {isPharmacy ? null : <DoctorPhoto id={item.id} name={item.name} />}

      {saving ? (
        <Notice tone="info" text="Vendimi po ruhet. Mund ta zhbësh nga njoftimi poshtë." />
      ) : pending ? (
        <>
          <Section title="Kontrolli">
            <Group>
              <SwitchRow
                title="Emri përputhet me regjistrin"
                meta={isPharmacy ? 'Regjistri i AKPPM-së' : 'Regjistri i Odës së Mjekëve'}
                value={registry}
                onChange={setRegistry}
              />
              <SwitchRow title="Adresa u kontrollua në hartë" value={address} onChange={setAddress} />
            </Group>
          </Section>

          <Location item={item} refresh={refresh} />

          {deciding === 'reject' ? (
            <Reasons
              title="Pse e refuzon?"
              text="Arsyen e sheh personi te profili i vet."
              reasons={REASONS}
              confirm="Refuzo kërkesën"
              onConfirm={reject}
              onCancel={() => setDeciding(undefined)}
            />
          ) : (
            <Section>
              <Button label="Mirato dhe publiko" variant="green" disabled={!ready} onPress={approve} />
              {noLicense ? <Footnote>Miratohet pasi të ngarkohet licenca.</Footnote>
                : !registry || !address ? <Footnote>Ndiz të dy kontrollet për ta miratuar.</Footnote>
                : !located ? <Footnote>Konfirmo vendndodhjen për ta miratuar.</Footnote> : null}
              {/* Air between the two decisions, so one is never tapped for the other. */}
              <Button label="Refuzo" variant="destructive" onPress={() => setDeciding('reject')} style={{ marginTop: 12 }} />
            </Section>
          )}
        </>
      ) : (
        <>
          <Section title="Vendimi">
            <StatusText
              tone={item.status === 'verified' ? 'ok' : 'out'}
              label={item.status === 'verified' ? 'Miratuar' : item.status === 'suspended' ? 'Pezulluar' : 'Refuzuar'}
            />
            {item.decidedAt ? <Meta>{dayLabel(item.decidedAt)}, {hhmm(item.decidedAt)}</Meta> : null}
            {item.note ? <Body>Arsyeja: {item.note}</Body> : null}
          </Section>

          {item.status === 'suspended' ? (
            <>
              <Button label="Riktheje profilin" variant="green" onPress={restore} />
              <Footnote>{isPharmacy ? 'Rezervimet' : 'Terminet'} që u anuluan nuk kthehen.</Footnote>
            </>
          ) : item.status !== 'verified' ? null : deciding === 'suspend' ? (
            <Reasons
              title="Pse e pezullon?"
              text={`${isPharmacy
                ? 'Barnatorja nuk shfaqet më te pacientët. Rezervimet e hapura anulohen dhe pacientët njoftohen.'
                : 'Mjeku nuk shfaqet më te pacientët. Terminet e ardhshme anulohen dhe pacientët njoftohen.'} Arsyen e sheh vetëm pronari i profilit.`}
              reasons={SUSPEND_REASONS}
              confirm="Pezullo profilin"
              onConfirm={suspend}
              onCancel={() => setDeciding(undefined)}
            />
          ) : (
            <Button label="Pezullo profilin" variant="destructive" onPress={() => setDeciding('suspend')} />
          )}
        </>
      )}
    </Screen>
  );
}

/** The photo patients see, if the doctor has one. The admin takes away one that doesn't belong there. */
function DoctorPhoto({ id, name }: { id: string; name: string }) {
  const { data: doctor } = useQuery(() => getDoctor(id), [id]);
  const key = `photo:${id}`;
  if (usePendingKeys().has(key) || !doctor?.photo) return null;

  const remove = () => {
    haptic.warning();
    const failed = `Fotografia e ${name} nuk u hoq. Hape profilin dhe provo përsëri.`;
    showToast({
      message: 'Fotografia u hoq',
      pendingKeys: [key],
      commit: async () => {
        try {
          if ((await removeDoctorPhoto(id)) !== 'ok') return failed;
        } catch {
          return failed;
        }
      },
    });
  };

  return (
    <Section title="Fotografia">
      <Group>
        <Row leading={<Avatar name={name} photo={doctor.photo} size={72} described />}
          title={doctor.verification === 'verified' ? 'E shohin pacientët' : 'Nuk shfaqet për momentin'}
          action={<Button label="Hiqe" accessibilityLabel={`Hiqe fotografinë e ${name}`} variant="text" size="small" onPress={remove} />} />
      </Group>
      <Footnote>Hiqe vetëm nëse nuk është fotografi e mjekut ose nuk është e përshtatshme. Mjeku njoftohet.</Footnote>
    </Section>
  );
}

/** The map point patients see. Approval waits until it is confirmed. */
function Location({ item, refresh }: { item: VerificationItem; refresh: () => unknown }) {
  // null: show the confirmed point, or the one suggested at signup, as it is.
  const [text, setText] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const showing = item.locationConfirmed && !editing;
  const value = text ?? showCoords(item.latitude, item.longitude);

  const confirm = async () => {
    const pair = parsePair(value);
    const check = pair ? checkCoords(pair[0], pair[1]) : undefined;
    if (!check?.ok || !check.coords) {
      haptic.error();
      setProblem(check && !check.ok ? (check.longitude ?? check.latitude) : 'Shkruaj gjerësinë dhe gjatësinë, p.sh. 42,89140, 20,86600.');
      return;
    }
    setBusy(true);
    setProblem(undefined);
    try {
      if ((await setProfileLocation(item.kind, item.id, check.coords.latitude, check.coords.longitude)) === 'ok') {
        haptic.success();
        setText(null);
        setEditing(false);
        await refresh();
        return;
      }
      setProblem('Vendndodhja nuk u ruajt. Provo përsëri.');
    } catch {
      setProblem('Vendndodhja nuk u ruajt. Provo përsëri.');
    } finally {
      setBusy(false);
    }
    haptic.error();
  };

  return (
    <Section title="Vendndodhja">
      {showing ? (
        <Group>
          <Row
            title={showCoords(item.latitude, item.longitude)}
            status={<StatusText tone="ok" label="Konfirmuar" />}
            action={<Button label="Ndrysho" variant="text" size="small" onPress={() => setEditing(true)} />}
          />
        </Group>
      ) : (
        <>
          <Meta>
            {item.latitude !== undefined
              ? 'Pika nga regjistrimi. Krahasoje me adresën para se ta konfirmosh.'
              : 'Ngjite pikën nga harta. Pacientët e shohin largësinë sipas saj.'}
          </Meta>
          <Field
            label="Gjerësia dhe gjatësia"
            value={value}
            onChangeText={(next) => {
              setText(next);
              setProblem(undefined);
            }}
            placeholder="42,89140, 20,86600"
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
            error={problem}
            returnKeyType="done"
          />
          <Button label="Konfirmo vendndodhjen" variant="tonal" busy={busy} disabled={!value.trim()} onPress={() => void confirm()} />
        </>
      )}
    </Section>
  );
}

/** A reason before refusing or suspending: one of the usual ones, or in the admin's own words. */
function Reasons({ title, text, reasons, confirm, onConfirm, onCancel }: {
  title: string;
  text: string;
  reasons: string[];
  confirm: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Section title={title}>
      <Meta>{text}</Meta>
      <Group>
        {reasons.map((r) => <ChoiceRow key={r} label={r} chosen={reason === r} onPress={() => setReason(r)} />)}
      </Group>
      <Field label="Ose shkruaje vetë" value={reason} onChangeText={setReason} maxLength={500} returnKeyType="done" />
      <Button label={confirm} variant="destructive" disabled={!reason.trim()} onPress={() => onConfirm(reason.trim())} />
      <Button label="Anulo" variant="text" tone="neutral" onPress={onCancel} />
    </Section>
  );
}
