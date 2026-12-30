// The doctor's photo: nothing but the picture leaves the phone, nothing at all without the consent, and removing it or
// deleting the account takes the file away. The rules of the database are in supabase/tests/doctor_photo.sql.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { cleanPhoto, MAX_PHOTO_BYTES } = await import('../src/data/photo-file.ts');
const { createSupabaseApi } = await import('../src/data/supabase-api.ts');
const { demoApi } = await import('../src/data/demo-api.ts');
const demo = await import('../src/data/demo.ts');

const text = (value) => [...Buffer.from(value, 'latin1')];
const block = (marker, body) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const PICTURE = [
  ...block(0xdb, [0, 1, 2, 3]), ...block(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]),
  // In the picture itself: 0xff00 and a restart mark are not blocks.
  ...block(0xda, [1, 1, 0, 0, 63, 0]), 10, 0xff, 0, 20, 0xff, 0xd3, 30,
  // A second pass, as in a progressive JPEG.
  ...block(0xc4, [7, 7]), ...block(0xda, [1, 1, 0, 0, 63, 0]), 40, 50,
];
const JFIF = block(0xe0, text('JFIF\0\x01\x01\0\0\x01\0\x01\0\0'));
const COLOURS = block(0xe2, text('ICC_PROFILE\0\x01\x01ngjyrat'));
const jpeg = (...extra) => Uint8Array.from([0xff, 0xd8, ...extra.flat(), ...PICTURE, 0xff, 0xd9]).buffer;
const bytes = (file) => [...new Uint8Array(file.data)];
const chunk = (name, body) => [0, 0, 0, body.length, ...text(name), ...body, 1, 2, 3, 4];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test('only the picture is left of a JPEG', () => {
  const dirty = Uint8Array.from([...new Uint8Array(jpeg(
    JFIF, block(0xe1, text('Exif\0\0GPSLatitude 42,89')), block(0xe1, text('http://ns.adobe.com/xap/1.0/\0GPS')), COLOURS,
    block(0xe2, text('MPF\0foto tjetër')), block(0xed, text('Photoshop 3.0\0Mitrovicë')), block(0xfe, text('koment')),
  )), ...text('MotionPhoto GPS')]).buffer;
  const clean = cleanPhoto(dirty);
  assert.equal(clean.mimeType, 'image/jpeg');
  assert.deepEqual(bytes(clean), [...new Uint8Array(jpeg(JFIF, COLOURS))]);
  assert.doesNotMatch(Buffer.from(clean.data).toString('latin1'), /Exif|GPS|adobe|Mitrovic|koment|Motion/);
  // Clean already: the same bytes.
  assert.deepEqual(bytes(cleanPhoto(clean.data)), bytes(clean));
});

test('only the picture is left of a PNG', () => {
  const kept = [chunk('IHDR', [1, 2]), chunk('iCCP', [3]), chunk('IDAT', [4, 5]), chunk('IEND', [])];
  const dirty = [PNG, kept[0], chunk('eXIf', text('GPS')), chunk('tEXt', text('Vendi')), kept[1], chunk('iTXt', text('XMP')),
    kept[2], chunk('tIME', [1]), kept[3], text('pas fundit')].flat();
  const clean = cleanPhoto(Uint8Array.from(dirty).buffer);
  assert.equal(clean.mimeType, 'image/png');
  assert.deepEqual(bytes(clean), [PNG, ...kept].flat());
  // A real file stays a whole one.
  const icon = readFileSync(new URL('../assets/images/favicon.png', import.meta.url));
  const real = cleanPhoto(icon.buffer.slice(icon.byteOffset, icon.byteOffset + icon.length));
  assert.equal(real.mimeType, 'image/png');
  assert.equal(Buffer.from(real.data).subarray(-8, -4).toString('latin1'), 'IEND');
});

test('something that is not a whole picture is not a photo', () => {
  const whole = new Uint8Array(jpeg(JFIF));
  for (const wrong of [
    new ArrayBuffer(0), Uint8Array.from(text('%PDF-1.7')).buffer, Uint8Array.from(text('RIFF\0\0\0\0WEBP')).buffer,
    whole.slice(0, -2).buffer, whole.slice(0, 9).buffer, Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]).buffer,
    Uint8Array.from([...PNG, ...chunk('IHDR', [1])]).buffer,
  ]) assert.equal(cleanPhoto(wrong), null);
});

const DOCTOR = '5f000000-0000-4000-8000-000000000001';
const PATH = `${DOCTOR}/e-re`;
const ok = (data) => ({ data, error: null, status: 200 });
const photo = { uri: 'blob:foto', data: jpeg(JFIF, block(0xe1, text('Exif\0\0GPS'))) };

/** A client that records what is done, in order. */
function setup(answers = {}, { files = ['e-vjeter', 'e-re'], links, uploadError = null } = {}) {
  const done = [];
  const client = {
    async rpc(name, params) {
      done.push(name);
      const answer = answers[name];
      return typeof answer === 'function' ? answer(params) : ok(answer ?? null);
    },
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
    },
    storage: {
      from: (bucket) => ({
        async upload(path, data, options) {
          done.push(['upload', bucket, path, options, Buffer.from(data).toString('latin1')]);
          return { data: uploadError ? null : { path }, error: uploadError };
        },
        async list(folder) { return { data: folder === DOCTOR ? files.map((name) => ({ name })) : [], error: null }; },
        async remove(paths) { done.push(['remove', ...paths]); return { data: [], error: null }; },
        async createSignedUrls(paths) {
          done.push(['links', ...paths]);
          return links ? links(paths) : { data: paths.map((path) => ({ path, signedUrl: `https://foto/${path}` })), error: null };
        },
      }),
    },
  };
  return { api: createSupabaseApi(() => client), done };
}

test('without the consent, or with a bad file, nothing is sent', async () => {
  const { api, done } = setup();
  assert.equal(await api.setDoctorPhoto(photo, false), 'needs-consent');
  assert.equal(await api.setDoctorPhoto({ ...photo, data: new ArrayBuffer(20) }, true), 'invalid-file');
  const big = new Uint8Array(jpeg(block(0xdb, Array(60_000).fill(1)))).slice(2, -2);
  const huge = Uint8Array.from([0xff, 0xd8, ...Array(9).fill([...big]).flat(), 0xff, 0xd9]).buffer;
  assert.ok(huge.byteLength > MAX_PHOTO_BYTES);
  assert.equal(await api.setDoctorPhoto({ ...photo, data: huge }, true), 'invalid-file');
  assert.deepEqual(done, []);
});

test('the photo goes where the server says, clean, and the old file is deleted last', async () => {
  const { api, done } = setup({ agree_to_doctor_photo: PATH, set_doctor_photo: 'ok' });
  assert.equal(await api.setDoctorPhoto(photo, true), 'ok');
  assert.deepEqual(done.map((step) => Array.isArray(step) ? step[0] : step),
    ['agree_to_doctor_photo', 'upload', 'set_doctor_photo', 'remove']);
  assert.deepEqual(done[1].slice(1, 4), ['doctor-photos', PATH, { contentType: 'image/jpeg', upsert: false }]);
  assert.doesNotMatch(done[1][4], /Exif|GPS/);
  assert.deepEqual(done[3], ['remove', `${DOCTOR}/e-vjeter`]);
});

test('a refused or failed upload never becomes the photo', async () => {
  const refused = setup({ agree_to_doctor_photo: null });
  assert.equal(await refused.api.setDoctorPhoto(photo, true), 'not-allowed');
  assert.deepEqual(refused.done, ['agree_to_doctor_photo']);
  const failed = setup({ agree_to_doctor_photo: PATH }, { uploadError: { message: 'Failed to fetch' } });
  await assert.rejects(failed.api.setDoctorPhoto(photo, true), { code: 'network' });
  assert.ok(!failed.done.includes('set_doctor_photo') && !failed.done.some((step) => step[0] === 'remove'));
});

test('removing the photo or the account deletes the files', async () => {
  const one = setup({ remove_doctor_photo: 'ok' });
  assert.equal(await one.api.removeDoctorPhoto(DOCTOR), 'ok');
  assert.deepEqual(one.done, ['remove_doctor_photo', ['remove', `${DOCTOR}/e-vjeter`, PATH]]);
  const no = setup({ remove_doctor_photo: 'not-allowed' });
  assert.equal(await no.api.removeDoctorPhoto(DOCTOR), 'not-allowed');
  assert.deepEqual(no.done, ['remove_doctor_photo']);

  // The files first: after the account is gone nobody but the admin could delete them.
  const profile = { id: 'u1', role: 'doctor', name: 'Dr. A', email: 'a@b.test', linkedId: DOCTOR };
  const account = setup({ get_my_profile: profile, remove_doctor_photo: 'ok', delete_my_account: 'ok' });
  assert.equal(await account.api.deleteAccount(), 'ok');
  assert.deepEqual(account.done.filter((step) => step !== 'get_my_profile').slice(0, 3),
    ['remove_doctor_photo', ['remove', `${DOCTOR}/e-vjeter`, PATH], 'delete_my_account']);
  const patient = setup({ get_my_profile: { ...profile, role: 'patient', linkedId: undefined }, delete_my_account: 'ok' });
  assert.equal(await patient.api.deleteAccount(), 'ok');
  assert.ok(!patient.done.includes('remove_doctor_photo'));
});

test('doctors come with a link to their photo, asked for once, and without one when it fails', async () => {
  const doctors = [{ id: 'd1', photo: PATH }, { id: 'd2' }];
  const { api, done } = setup({ list_doctors: doctors, get_doctor: doctors[0], list_patient_appointments: [{ id: 'a1', doctor: doctors[0] }] });
  const shown = { id: PATH, url: `https://foto/${PATH}` };
  assert.deepEqual((await api.listDoctors()).map((d) => d.photo), [shown, undefined]);
  assert.deepEqual((await api.getDoctor('d1')).photo, shown);
  assert.deepEqual((await api.listPatientAppointments())[0].doctor.photo, shown);
  assert.deepEqual(done.filter((step) => step[0] === 'links'), [['links', PATH]]);

  const refused = [() => ({ data: null, error: { message: 'x' } }), () => { throw new TypeError('Failed to fetch'); },
    (paths) => ({ data: paths.map((path) => ({ path, signedUrl: null })), error: null })];
  for (const links of refused) {
    const broken = setup({ list_doctors: doctors }, { links });
    assert.deepEqual((await broken.api.listDoctors()).map((d) => [d.id, d.photo]), [['d1', undefined], ['d2', undefined]]);
  }
});

test('the demo keeps the same rules', async () => {
  const signIn = async (role) => {
    const { email, password } = await demoApi.getDemoAccount(role);
    assert.equal((await demoApi.signIn({ email, password })).ok, true);
  };
  const listed = async () => (await demoApi.listDoctors()).find((d) => d.id === 'd1')?.photo;
  await signIn('patient');
  assert.equal(await demoApi.setDoctorPhoto(photo, true), 'not-allowed');
  await signIn('doctor');
  assert.equal(await demoApi.setDoctorPhoto(photo, false), 'needs-consent');
  assert.equal(await demoApi.setDoctorPhoto({ ...photo, data: new ArrayBuffer(4) }, true), 'invalid-file');
  assert.equal(await listed(), undefined);
  assert.equal(await demoApi.setDoctorPhoto(photo, true), 'ok');
  assert.equal((await listed()).url, 'blob:foto');
  assert.ok((await demoApi.getDoctor('d1')).photoConsentAt);
  assert.equal(await demoApi.removeDoctorPhoto('d2'), 'not-allowed');

  // The admin removes it, once, and the doctor is told.
  await signIn('admin');
  const told = () => demo.getState().notifications.filter((n) => n.recipientId === 'd1' && n.title === 'Fotografia u hoq').length;
  assert.equal(await demoApi.removeDoctorPhoto('d1'), 'ok');
  assert.equal(await demoApi.removeDoctorPhoto('d1'), 'not-allowed');
  assert.deepEqual([await listed(), told()], [undefined, 1]);

  // Suspended: not for patients, also not in an earlier visit.
  await signIn('doctor');
  assert.equal(await demoApi.setDoctorPhoto(photo, true), 'ok');
  await signIn('patient');
  const { nextFree } = (await demoApi.listDoctors()).find((d) => d.id === 'd1');
  const booked = await demoApi.bookAppointment({ doctorId: 'd1', patientId: 'u-patient', patientName: 'Pacient P.', start: nextFree, reason: 'kontroll' });
  assert.equal(booked.ok, true);
  const visit = async () => (await demoApi.listPatientAppointments('u-patient')).find((a) => a.id === booked.appointment.id).doctor.photo?.url;
  assert.equal(await visit(), 'blob:foto');
  assert.equal(demo.suspendProvider('doctor', 'd1', 'Prove'), true);
  assert.equal(await visit(), undefined);
  await signIn('doctor');
  assert.equal(await demoApi.setDoctorPhoto(photo, true), 'not-allowed');
  assert.equal(demo.restoreProvider('doctor', 'd1'), true);
  assert.equal((await listed()).url, 'blob:foto');

  assert.equal(await demoApi.removeDoctorPhoto('d1'), 'ok');
  const { photo: left, photoConsentAt } = await demoApi.getDoctor('d1');
  assert.deepEqual([left, photoConsentAt], [undefined, undefined]);
});
