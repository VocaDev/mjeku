// Name, phone and the licence file in the demo follow the same rules as the database functions.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const demo = await import('../src/data/demo.ts');

const account = (role, id, linkedId) => ({ id, role, linkedId, name: 'Provë Prova', email: `${id}@example.test` });

test('a patient changes name and phone, and bad values are refused', () => {
  const added = demo.addAccount({ name: 'Provë Prova', email: 'provaprofil@example.test', password: crypto.randomUUID() });
  assert.equal(demo.updateProfile(added, { name: ' ', phone: '' }), 'missing-name');
  assert.equal(demo.updateProfile(added, { name: 'Provë Dy', phone: '12' }), 'invalid-phone');
  assert.equal(demo.updateProfile(added, { name: 'Provë Dy', phone: '044 000 000' }), 'ok');
  assert.equal(demo.accountPhone(added), '044 000 000');
});

test('a pharmacy edits its contact elsewhere, and a doctor keeps the verified name', () => {
  const [pharmacy] = demo.getState().pharmacies;
  const [doctor] = demo.getState().doctors;
  assert.equal(demo.updateProfile(account('pharmacy', 'u-ph', pharmacy.id), { name: 'X', phone: '' }), 'not-allowed');
  const doctorAccount = { ...account('doctor', 'u-d', doctor.id), name: doctor.name };
  assert.equal(demo.updateProfile(doctorAccount, { name: 'Tjetër Emër', phone: '' }), 'not-allowed');
  assert.equal(demo.updateProfile(doctorAccount, { name: doctor.name, phone: '038 000 000' }), 'ok');
});

test('nobody is approved before the licence is uploaded, and the owner can upload it while waiting', async () => {
  const { demoApi } = await import('../src/data/demo-api.ts');
  const person = { email: 'dr.prova@example.test', password: 'prova-prova' };
  const registered = await demoApi.registerDoctor({
    ...person, name: 'Dr. Provë', specialty: 'Pediatre', clinic: 'Ordinanca Provë', address: 'Rruga 1', phone: '044 000 000',
    price: 10, licenseNumber: 'P-1', licenseFile: 'licenca.pdf', latitude: 42.89, longitude: 20.86,
  });
  assert.ok(registered.ok, JSON.stringify(registered));
  const id = registered.user.linkedId;
  const admin = await demoApi.getDemoAccount('admin');
  const checks = { registry: true, address: true };
  assert.ok((await demoApi.signIn({ ...admin, role: 'admin' })).ok);
  await demoApi.setProfileLocation('doctor', id, 42.89, 20.86);
  assert.equal(await demoApi.getLicenseFile('doctor', id), null);
  assert.equal(await demoApi.approveVerification('doctor', id, checks), 'needs-license');
  assert.ok((await demoApi.signIn({ ...person, role: 'doctor' })).ok);
  assert.equal(await demoApi.uploadLicense({ name: 'licenca.pdf', mimeType: 'application/pdf', data: new ArrayBuffer(8) }), 'ok');
  assert.ok((await demoApi.signIn({ ...admin, role: 'admin' })).ok);
  assert.equal(await demoApi.approveVerification('doctor', id, checks), 'ok');
  // The registrations the demo starts with have no real file, and can still be approved.
  const sample = (await demoApi.listVerifications('pending')).find((item) => item.locationConfirmed)
    ?? (await demoApi.listVerifications('pending'))[0];
  await demoApi.setProfileLocation(sample.kind, sample.id, 42.89, 20.86);
  assert.equal(await demoApi.approveVerification(sample.kind, sample.id, checks), 'ok');
});

test('only the admin and the owner reach a licence file', () => {
  const waiting = demo.getState().pharmacies.find((p) => p.verification === 'pending' && p.license);
  assert.ok(demo.licenseFile(account('admin', 'u-admin'), 'pharmacy', waiting.id));
  assert.equal(demo.licenseFile(account('patient', 'u-p'), 'pharmacy', waiting.id), null);
  assert.equal(demo.licenseFile(account('pharmacy', 'u-other', 'ph-none'), 'pharmacy', waiting.id), null);
});
