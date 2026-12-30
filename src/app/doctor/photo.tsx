// The doctor's own photo: choose, see it, agree, save. Nothing leaves the phone before "Ruaje fotografinë", and that
// button waits for the consent. Turning the consent off removes the photo, the same as "Hiqe fotografinë".
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { useUser } from '@/auth/AuthContext';
import { showToast, usePendingKeys } from '@/components/Toast';
import {
  Avatar, Body, Button, EmptyState, ErrorState, Footnote, Group, LoadingRows, Meta, Notice, OfflineNote, Screen, SwitchRow,
} from '@/components/ui';
import { getDoctor, removeDoctorPhoto, setDoctorPhoto, type Doctor, type PhotoUpload } from '@/data/api';
import { fullDate, hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { pickPhoto } from '@/lib/pickPhoto';
import { useMutation, useQuery } from '@/lib/useApi';

const CONSENT = 'Pranoj që pacientët ta shohin fotografinë time';
const WHERE = 'E shohin te lista e mjekëve, te profili yt dhe te termini, edhe pa llogari.';
const photoKey = (id: string) => `doctor-photo:${id}`;

export default function DoctorPhotoScreen() {
  const docId = useUser().linkedId ?? 'd1';
  const { data: doctor, error, refresh } = useQuery(() => getDoctor(docId), [docId]);

  return (
    <Screen>
      {doctor === undefined ? (
        error ? <ErrorState text="Profili nuk u ngarkua." onRetry={() => void refresh()} /> : <LoadingRows leading="avatar" />
      ) : doctor === null ? (
        <EmptyState tone="blue" title="Praktika nuk u gjet" actionLabel="Provo përsëri" onAction={() => void refresh()} />
      ) : (
        <>
          {error ? <OfflineNote onRetry={() => void refresh()} /> : null}
          <Photo doctor={doctor} />
        </>
      )}
    </Screen>
  );
}

function Photo({ doctor }: { doctor: Doctor }) {
  const removing = usePendingKeys().has(photoKey(doctor.id));
  const save = useMutation(setDoctorPhoto);
  const [picked, setPicked] = useState<PhotoUpload>();
  const [agreed, setAgreed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const locked = useRef(false);

  const approved = doctor.verification === 'verified';
  const saved = removing ? undefined : doctor.photo;

  const choose = async () => {
    if (locked.current) return;
    locked.current = true;
    setPicking(true);
    setProblem(undefined);
    save.reset();
    const photo = await pickPhoto();
    locked.current = false;
    setPicking(false);
    if (!photo) return;
    if (photo === 'unreadable') {
      haptic.error();
      setProblem('Fotografia nuk u lexua. Zgjidh një tjetër, JPG ose PNG.');
      return;
    }
    haptic.tick();
    // Another photo needs its own yes.
    setAgreed(false);
    setPicked(photo);
  };

  const discard = () => {
    setPicked(undefined);
    setAgreed(false);
    setProblem(undefined);
    save.reset();
  };

  const submit = async () => {
    if (!picked || !agreed || locked.current) return;
    locked.current = true;
    setProblem(undefined);
    const result = await save.run(picked, agreed);
    locked.current = false;
    if (result.ok && result.value === 'ok') {
      haptic.success();
      discard();
      showToast({ message: 'Fotografia u ruajt' });
      return;
    }
    haptic.error();
    if (result.ok) {
      setProblem(result.value === 'invalid-file' ? 'Kjo fotografi nuk mund të përdoret. Zgjidh një tjetër.'
        : 'Fotografia nuk u ruajt. Provo përsëri pasi të miratohet profili.');
    }
  };

  const remove = () => {
    haptic.warning();
    showToast({
      message: 'Fotografia dhe pëlqimi u hoqën',
      pendingKeys: [photoKey(doctor.id)],
      commit: async () => {
        const failed = 'Fotografia nuk u hoq. Provo përsëri te Profili.';
        try {
          if ((await removeDoctorPhoto(doctor.id)) !== 'ok') return failed;
        } catch {
          return failed;
        }
      },
    });
  };

  const failure = problem ?? save.failure?.message;
  return (
    <>
      <View style={{ alignItems: 'center' }}>
        <Avatar name={doctor.name} photo={picked ? { url: picked.uri } : saved} size={96} described />
      </View>

      {picked ? (
        <>
          <Group>
            <SwitchRow title={CONSENT} meta={WHERE} value={agreed} onChange={setAgreed} disabled={save.pending} tone="blue" />
          </Group>
          <Footnote>Pëlqimin mund ta heqësh kurdo, dhe fotografia hiqet bashkë me të. Vendndodhja dhe të dhënat e tjera të skedarit nuk dërgohen.</Footnote>
          {failure ? <Notice tone="error" text={failure} /> : null}
          <View style={{ gap: 12 }}>
            <Button label={save.pending ? 'Duke ruajtur…' : 'Ruaje fotografinë'} variant="blue" disabled={!agreed} busy={save.pending}
              onPress={() => void submit()} />
            {!agreed ? <Footnote>Ndize pëlqimin për ta ruajtur. Pa të nuk dërgohet asgjë.</Footnote> : null}
            <Button label="Zgjidh një tjetër" variant="tonal" disabled={picking || save.pending} onPress={() => void choose()} />
            <Button label="Anulo" variant="text" tone="neutral" disabled={save.pending} onPress={discard} />
          </View>
        </>
      ) : saved ? (
        <>
          <Group>
            <SwitchRow title={CONSENT} meta={WHERE} value onChange={remove} tone="blue" />
          </Group>
          <Footnote>
            {doctor.photoConsentAt ? `Pëlqimi u dha më ${fullDate(doctor.photoConsentAt)}, ${hhmm(doctor.photoConsentAt)}. ` : ''}Nëse e fik, fotografia hiqet.
          </Footnote>
          {approved ? null : <Notice tone="warn" text="Pacientët nuk e shohin fotografinë derisa profili është i pezulluar." />}
          {failure ? <Notice tone="error" text={failure} /> : null}
          <View style={{ gap: 12 }}>
            {approved ? <Button label="Zgjidh një tjetër" variant="tonal" busy={picking} onPress={() => void choose()} /> : null}
            <Button label="Hiqe fotografinë" variant="destructive" disabled={picking} onPress={remove} />
          </View>
        </>
      ) : approved ? (
        <>
          <Body>Pacientët e njohin më lehtë mjekun kur ia shohin fytyrën. Pa fotografi shfaqen shkronjat e para të emrit.</Body>
          <Meta>Para se të ruhet, e sheh këtu dhe jep pëlqimin.</Meta>
          {failure ? <Notice tone="error" text={failure} /> : null}
          <Button label="Zgjidh një fotografi" variant="blue" icon={{ ios: 'photo', md: 'image' }} busy={picking} disabled={removing}
            onPress={() => void choose()} />
        </>
      ) : (
        <Notice tone="info" text="Fotografinë mund ta vendosësh pasi të miratohet profili." />
      )}
    </>
  );
}
