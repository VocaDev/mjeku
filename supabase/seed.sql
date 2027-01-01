-- Dev/demo fixtures only. Never load into a production project.
-- UUID suffix blocks (hex): m1 = 0101, ph1 = 0201, d1 = 0301,
-- r-s1 = 0401, q-s1 = 0501, sm-s1 = 0601, n-s1 = 0701, a-s1 = 0801.
-- Licences use 0901 onward. Stock, pharmacy hours, doctor hours and targets
-- use 0a00, 0b00, 0c00 and 0e00, with each related fixture index in one hex digit.
-- Create demo users through Auth as patients, then link them as a trusted SQL operator:
-- select app_private.link_demo_account('barnatorja@mjeku.test', 'pharmacy');
-- select app_private.link_demo_account('mjeku@mjeku.test', 'doctor');
-- select app_private.link_demo_account('pacienti@mjeku.test', 'patient');
-- select app_private.link_demo_account('admin@mjeku.test', 'admin');

begin;

insert into public.medicines (id, name, strength, form, rx, aliases)
values
  ('00000000-0000-4000-8000-000000000101', 'Paracetamol', '500 mg', '20 tableta', false, array['panadol', 'ethe', 'temperaturë']),
  ('00000000-0000-4000-8000-000000000102', 'Ibuprofen', '400 mg', '30 tableta', false, array['brufen', 'nurofen']),
  ('00000000-0000-4000-8000-000000000103', 'Amoksicilinë', '500 mg', '16 kapsula', true, array['amoxicillin', 'antibiotik']),
  ('00000000-0000-4000-8000-000000000104', 'Augmentin', '1 g', '14 tableta', true, array['amoksiklav', 'antibiotik']),
  ('00000000-0000-4000-8000-000000000105', 'Ventolin', '100 mcg', 'inhalator', true, array['salbutamol', 'astma']),
  ('00000000-0000-4000-8000-000000000106', 'Euthyrox', '50 mcg', '100 tableta', true, array['levotiroksinë', 'tiroide']),
  ('00000000-0000-4000-8000-000000000107', 'Concor', '5 mg', '30 tableta', true, array['bisoprolol', 'tension']),
  ('00000000-0000-4000-8000-000000000108', 'Aspirin', '100 mg', '30 tableta', false, array['acetilsalicilik']),
  ('00000000-0000-4000-8000-000000000109', 'Omeprazol', '20 mg', '28 kapsula', true, array['stomak', 'acid']),
  ('00000000-0000-4000-8000-00000000010a', 'Insulinë Lantus', '100 IU/ml', 'stilolaps', true, array['glargin', 'diabet'])
on conflict (id) do nothing;

insert into public.pharmacies (id, name, address, phone, hours, on_duty, verification, location, location_confirmed)
values
  ('00000000-0000-4000-8000-000000000201', 'Barnatorja Qendra', 'Rr. Mbretëresha Teutë 12', '028 000 101', '07:30–22:00', true, 'verified', app_private.point(42.8885, 20.8655), true),
  ('00000000-0000-4000-8000-000000000202', 'Barnatorja Ibri', 'Rr. Adem Jashari 3', '028 000 102', '08:00–20:00', false, 'verified', app_private.point(42.8921, 20.8765), true),
  ('00000000-0000-4000-8000-000000000203', 'Barnatorja Shëndeti', 'Sheshi Minatori 5', '028 000 103', '08:00–21:00', false, 'verified', app_private.point(42.8893, 20.8505), true),
  ('00000000-0000-4000-8000-000000000204', 'Barnatorja Tavnik', 'Rr. Xhevdet Ahmeti 9', '028 000 104', '24 orë', true, 'verified', app_private.point(42.8735, 20.8705), true),
  ('00000000-0000-4000-8000-000000000205', 'Barnatorja Kroi', 'Rr. Bislim Bajgora 20', '028 000 105', '08:00–19:00', false, 'verified', app_private.point(42.921, 20.8585), true),
  ('00000000-0000-4000-8000-000000000206', 'Barnatorja Ilirida', 'Rr. Zahir Pajaziti 8', '028 000 106', '08:00–20:00', false, 'pending', app_private.point(42.8911, 20.8412), false),
  ('00000000-0000-4000-8000-000000000207', 'Barnatorja Ura', 'Rr. Mbretëresha Teutë 40', '028 000 107', '08:00–21:00', false, 'pending', app_private.point(42.8922, 20.8653), false),
  ('00000000-0000-4000-8000-000000000208', 'Barnatorja Dardania', 'Rr. Dardania 3, Vushtrri', '028 000 108', '08:00–19:00', false, 'pending', app_private.point(42.8241, 20.9676), false)
on conflict (id) do nothing;

-- The pending registrations came with a map point at signup. It is only a suggestion until the admin confirms it.
update public.pharmacies set location_suggested = true
where id in ('00000000-0000-4000-8000-000000000206', '00000000-0000-4000-8000-000000000207', '00000000-0000-4000-8000-000000000208')
  and not location_confirmed;

with inserted_doctors as (
  insert into public.doctors (id, name, specialty, clinic, address, phone, price, rating, verification, location, location_confirmed)
  values
    ('00000000-0000-4000-8000-000000000301', 'Dr. Arta Krasniqi', 'Mjeke familjare', 'Ordinanca Krasniqi', 'Rr. Ismail Qemali 4', '028 000 201', 15, 4.8, 'verified', app_private.point(42.896, 20.864), true),
    ('00000000-0000-4000-8000-000000000302', 'Dr. Blerim Hoxha', 'Kardiolog', 'Klinika Zemra', 'Rr. Fehmi Lladrovci 7', '028 000 202', 30, 4.7, 'verified', app_private.point(42.883, 20.87), true),
    ('00000000-0000-4000-8000-000000000303', 'Dr. Vjosa Berisha', 'Pediatre', 'Pediatria Fëmija', 'Rr. Skënderbeu 15', '028 000 203', 20, 4.9, 'verified', app_private.point(42.88, 20.878), true),
    ('00000000-0000-4000-8000-000000000304', 'Dr. Ilir Gashi', 'Dermatolog', 'Derma Plus', 'Rr. Ilir Konushevci 2', '028 000 204', 25, 4.5, 'verified', app_private.point(42.902, 20.84), true),
    ('00000000-0000-4000-8000-000000000305', 'Dr. Fjolla Rexhepi', 'Gjinekologe', 'Klinika Nëna', 'Rr. Shemsi Ahmeti 11', '028 000 205', 25, 4.6, 'verified', app_private.point(42.919, 20.87), true),
    ('00000000-0000-4000-8000-000000000306', 'Dr. Blerta Krasniqi', 'Pediatre', 'Klinika Shëndeti', 'Rr. Ibrahim Rugova 6', '028 000 206', 20, 0, 'pending', app_private.point(42.8851, 20.8598), false),
    ('00000000-0000-4000-8000-000000000307', 'Dr. Arben Hoxha', 'Ortoped', 'Ortho Mitrovica', 'Rr. Nëna Terezë 14', '028 000 207', 30, 0, 'pending', app_private.point(42.8792, 20.8744), false)
  on conflict (id) do nothing
  returning id
)
insert into public.doctor_hours (id, doctor_id, weekday, from_minute, to_minute)
select ('00000000-0000-4000-8000-' || lpad(to_hex(3072 + right(d.id::text, 1)::integer * 16 + days.day), 12, '0'))::uuid,
  d.id, days.day, 540, 960
from inserted_doctors as d cross join generate_series(1, 6) as days(day);

update public.doctors set location_suggested = true
where id in ('00000000-0000-4000-8000-000000000306', '00000000-0000-4000-8000-000000000307') and not location_confirmed;

-- Structured hours follow the original fixture labels even when a demo user edits a label.
insert into public.pharmacy_hours (id, pharmacy_id, weekday, from_minute, to_minute)
select ('00000000-0000-4000-8000-' || lpad(to_hex(2816 + right(h.pharmacy_id::text, 1)::integer * 16 + days.day), 12, '0'))::uuid,
  h.pharmacy_id, days.day, h.from_minute, h.to_minute
from (values
  ('00000000-0000-4000-8000-000000000201'::uuid, 450, 1320),
  ('00000000-0000-4000-8000-000000000202'::uuid, 480, 1200),
  ('00000000-0000-4000-8000-000000000203'::uuid, 480, 1260),
  ('00000000-0000-4000-8000-000000000204'::uuid, 0, 1440),
  ('00000000-0000-4000-8000-000000000205'::uuid, 480, 1140),
  ('00000000-0000-4000-8000-000000000206'::uuid, 480, 1200),
  ('00000000-0000-4000-8000-000000000207'::uuid, 480, 1260),
  ('00000000-0000-4000-8000-000000000208'::uuid, 480, 1140)
) as h(pharmacy_id, from_minute, to_minute)
cross join generate_series(0, 6) as days(day)
on conflict (pharmacy_id, weekday) do nothing;

-- These filenames represent demo documents. The seed creates no Storage objects: to see one in the admin screen, upload
-- a sample as licenses/demo/<file name> from the Dashboard. The path alone is enough to try an approval.
insert into public.provider_licenses (id, kind, pharmacy_id, doctor_id, number, file_name, responsible, submitted_at)
values
  ('00000000-0000-4000-8000-000000000901', 'pharmacy', '00000000-0000-4000-8000-000000000206', null, 'BL-0000-2023', 'licenca-ilirida.jpg', 'Mr. Ph. Arben Zeqiri', now() - interval '26 hours'),
  ('00000000-0000-4000-8000-000000000902', 'pharmacy', '00000000-0000-4000-8000-000000000207', null, 'BL-0000-2024', 'licenca-ura.jpg', 'Mr. Ph. Drita Gashi', now() - interval '5 hours'),
  ('00000000-0000-4000-8000-000000000903', 'pharmacy', '00000000-0000-4000-8000-000000000208', null, 'BL-0000-2025', 'licenca-dardania.pdf', 'Mr. Ph. Lirim Hasani', now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000904', 'doctor', null, '00000000-0000-4000-8000-000000000306', 'OMK-04127', 'licenca-omk.jpg', 'Dr. Blerta Krasniqi', now() - interval '7 hours'),
  ('00000000-0000-4000-8000-000000000905', 'doctor', null, '00000000-0000-4000-8000-000000000307', 'OMK-03385', 'licenca-hoxha.pdf', 'Dr. Arben Hoxha', now() - interval '30 hours')
on conflict (id) do nothing;

update public.provider_licenses set object_path = 'demo/' || file_name
where object_path is null and decided_at is null and id in ('00000000-0000-4000-8000-000000000901',
  '00000000-0000-4000-8000-000000000902', '00000000-0000-4000-8000-000000000903',
  '00000000-0000-4000-8000-000000000904', '00000000-0000-4000-8000-000000000905');

-- The verified ones have an approved licence too, otherwise the admin does not find them under "Miratuar" and can't
-- suspend them. An approval needs an admin, so without one nothing is added: link the admin, then run this file again.
insert into public.provider_licenses (id, kind, pharmacy_id, doctor_id, number, file_name, responsible,
  submitted_at, decided_at, decided_by, registry_checked, address_checked)
select ('00000000-0000-4000-8000-000000000' || v.id)::uuid, v.kind::public.provider_kind, p.id, d.id, v.number, 'licenca.pdf',
  coalesce(v.responsible, d.name), now() - interval '40 days', now() - interval '39 days', a.id, true, true
from (values
  ('911', 'pharmacy', '201', 'BL-0000-2011', 'Farm. Drita Morina'),
  ('912', 'pharmacy', '202', 'BL-0000-2012', 'Mr. Ph. Agim Berisha'),
  ('913', 'pharmacy', '203', 'BL-0000-2013', 'Mr. Ph. Valbona Krasniqi'),
  ('914', 'pharmacy', '204', 'BL-0000-2014', 'Mr. Ph. Ilir Hoxha'),
  ('915', 'pharmacy', '205', 'BL-0000-2015', 'Mr. Ph. Teuta Gashi'),
  ('921', 'doctor', '301', 'OMK-02110', null),
  ('922', 'doctor', '302', 'OMK-02147', null),
  ('923', 'doctor', '303', 'OMK-02184', null),
  ('924', 'doctor', '304', 'OMK-02221', null),
  ('925', 'doctor', '305', 'OMK-02258', null)
) as v(id, kind, provider, number, responsible)
cross join (select r.id from public.profiles as r where r.role = 'admin' order by r.created_at limit 1) as a
left join public.pharmacies as p on v.kind = 'pharmacy' and p.id = ('00000000-0000-4000-8000-000000000' || v.provider)::uuid
left join public.doctors as d on v.kind = 'doctor' and d.id = ('00000000-0000-4000-8000-000000000' || v.provider)::uuid
where coalesce(p.verification, d.verification) = 'verified'
on conflict do nothing;

insert into public.pharmacy_stock (id, pharmacy_id, medicine_id, qty, updated_at)
values
  ('00000000-0000-4000-8000-000000000a11', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', 40, now() - interval '20 hours'),
  ('00000000-0000-4000-8000-000000000a12', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000102', 25, now() - interval '50 hours'),
  ('00000000-0000-4000-8000-000000000a13', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000103', 6, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a14', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000104', 0, now() - interval '3 hours'),
  ('00000000-0000-4000-8000-000000000a15', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000105', 2, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a16', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000106', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a17', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000107', 11, now() - interval '26 hours'),
  ('00000000-0000-4000-8000-000000000a18', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000108', 30, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a19', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000109', 14, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a1a', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-00000000010a', 0, now() - interval '74 hours'),
  ('00000000-0000-4000-8000-000000000a21', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000101', 18, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a22', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000102', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a23', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000103', 3, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a24', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000104', 4, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a25', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000105', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a26', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000106', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a27', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000107', 5, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a28', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000108', 12, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a29', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000109', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a2a', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-00000000010a', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a31', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000101', 22, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a32', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000102', 9, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a33', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000103', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a34', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000104', 7, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a35', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000105', 5, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a36', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000106', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a37', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000107', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a38', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000108', 8, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a39', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000109', 6, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a3a', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-00000000010a', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a41', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000101', 60, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a42', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000102', 31, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a43', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000103', 9, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a44', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000104', 2, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a45', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000105', 1, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a46', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000106', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a47', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000107', 3, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a48', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000108', 20, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a49', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000109', 10, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a4a', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-00000000010a', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a51', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000101', 15, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a52', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000102', 12, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a53', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000103', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a54', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000104', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a55', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000105', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a56', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000106', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a57', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000107', 7, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a58', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000108', 0, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a59', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000109', 4, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000a5a', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-00000000010a', 0, now() - interval '2 hours')
on conflict (pharmacy_id, medicine_id) do nothing;

insert into public.reservations (id, code, medicine_id, pharmacy_id, patient_name, for_whom, status,
  created_at, confirmed_at, expires_at)
values
  ('00000000-0000-4000-8000-000000000401', '3815', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000201', 'Liridon K.', 'self', 'pending', now() - interval '12 minutes', null, null),
  ('00000000-0000-4000-8000-000000000402', '6602', '00000000-0000-4000-8000-000000000107', '00000000-0000-4000-8000-000000000201', 'Mimoza B.', 'other', 'confirmed', now() - interval '50 minutes', now() - interval '48 minutes', now() + interval '72 minutes'),
  ('00000000-0000-4000-8000-000000000403', '2741', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', 'Besim R.', 'self', 'confirmed', now() - interval '117 minutes', now() - interval '115 minutes', now() + interval '5 minutes')
on conflict (id) do nothing;

insert into public.medicine_requests (id, medicine_id, patient_name, created_at)
values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000106', 'Shpresa M.', now() - interval '7 minutes'),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-00000000010a', 'Agron T.', now() - interval '35 minutes')
on conflict (id) do nothing;

-- Synthetic per-target distances preserve the demo's nearest distances without a patient location.
insert into public.request_targets (id, request_id, pharmacy_id, distance_km, answer, answered_at, first_answered_at)
values
  ('00000000-0000-4000-8000-000000000e11', '00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000201', 1.2, null, null, null),
  ('00000000-0000-4000-8000-000000000e12', '00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000202', 1.4, null, null, null),
  ('00000000-0000-4000-8000-000000000e13', '00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000203', 2, 'no', now() - interval '3 minutes', now() - interval '3 minutes'),
  ('00000000-0000-4000-8000-000000000e14', '00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000204', 2.8, null, null, null),
  ('00000000-0000-4000-8000-000000000e15', '00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000205', 3.5, null, null, null),
  ('00000000-0000-4000-8000-000000000e21', '00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000201', 2.4, null, null, null),
  ('00000000-0000-4000-8000-000000000e22', '00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000202', 2.6, null, null, null),
  ('00000000-0000-4000-8000-000000000e23', '00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000203', 2.8, null, null, null),
  ('00000000-0000-4000-8000-000000000e24', '00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000204', 3.1, null, null, null),
  ('00000000-0000-4000-8000-000000000e25', '00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000205', 4.1, null, null, null)
on conflict (request_id, pharmacy_id) do nothing;

insert into public.inventory_movements (id, pharmacy_id, medicine_id, before_qty, after_qty, reason, by_label, created_at)
values
  ('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000104', 3, 0, 'manual', 'Farm. Drita Morina', now() - interval '3 hours'),
  ('00000000-0000-4000-8000-000000000602', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', 32, 40, 'manual', 'Farm. Drita Morina', now() - interval '20 hours'),
  ('00000000-0000-4000-8000-000000000603', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000107', 12, 11, 'handover', 'Dorëzim, kodi 4108', now() - interval '26 hours'),
  ('00000000-0000-4000-8000-000000000604', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000102', 20, 25, 'manual', 'Farm. Drita Morina', now() - interval '50 hours'),
  ('00000000-0000-4000-8000-000000000605', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-00000000010a', 1, 0, 'manual', 'Farm. Drita Morina', now() - interval '74 hours')
on conflict (id) do nothing;

insert into public.notifications (id, recipient_id, kind, title, body, created_at, route)
values
  ('00000000-0000-4000-8000-000000000701', '00000000-0000-4000-8000-000000000201', 'reservation', 'Rezervim i ri', 'Liridon K. kërkon Ibuprofen 400 mg.', now() - interval '12 minutes', '/pharmacy/reservations'),
  ('00000000-0000-4000-8000-000000000702', '00000000-0000-4000-8000-000000000201', 'request', 'Kërkesë e re', 'Shpresa M. po kërkon Euthyrox 50 mcg.', now() - interval '7 minutes', '/pharmacy'),
  ('00000000-0000-4000-8000-000000000703', '00000000-0000-4000-8000-000000000301', 'appointment', 'Termin i ri', 'Fatmir D., nesër në 10:00.', now() - interval '2 hours', '/doctor/week')
on conflict (id) do nothing;

-- Half-hour boundaries are shared by UTC and Europe/Belgrade. Keeping the next
-- two bookings relative to the current slot avoids overlap near local midnight
-- and produces distinct instants across DST changes.
with anchor as (
  select date_bin(interval '30 minutes', now(), '2000-01-01 00:00+00'::timestamptz) as slot,
    (now() at time zone 'Europe/Belgrade')::date as local_date
), fixtures (id, doctor_id, patient_name, starts_at, reason, status) as (
  select rows.* from anchor as a cross join lateral (values
  ('00000000-0000-4000-8000-000000000801'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Besa L.', a.slot - interval '90 minutes', 'Kontroll i tensionit', 'done'::public.appointment_status),
  ('00000000-0000-4000-8000-000000000802'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Driton S.', a.slot - interval '60 minutes', 'Kollë që 10 ditë', 'done'::public.appointment_status),
  ('00000000-0000-4000-8000-000000000803'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Teuta H.', a.slot, 'Analiza e gjakut, rezultatet', 'booked'::public.appointment_status),
  ('00000000-0000-4000-8000-000000000804'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Ardit V.', a.slot + interval '90 minutes', 'Dhimbje fyti', 'booked'::public.appointment_status),
  ('00000000-0000-4000-8000-000000000805'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Lule G.', a.slot + interval '150 minutes', 'Recetë për terapinë e rregullt', 'booked'::public.appointment_status),
  ('00000000-0000-4000-8000-000000000806'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Fatmir D.', (a.local_date + 1 + time '10:00') at time zone 'Europe/Belgrade', 'Kontroll pas gripit', 'booked'::public.appointment_status),
  ('00000000-0000-4000-8000-000000000807'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Vlora A.', (a.local_date + 2 + time '09:30') at time zone 'Europe/Belgrade', 'Vaksinë gripi', 'booked'::public.appointment_status),
  ('00000000-0000-4000-8000-000000000808'::uuid, '00000000-0000-4000-8000-000000000302'::uuid, 'Kushtrim B.', a.slot + interval '90 minutes', 'EKG', 'booked'::public.appointment_status)
  ) as rows
)
insert into public.appointments (id, doctor_id, patient_name, starts_at, ends_at, minutes, reason, status)
select f.id, f.doctor_id, f.patient_name, f.starts_at,
  f.starts_at + interval '30 minutes', 30, f.reason, f.status
from fixtures as f
where not exists (select 1 from public.appointments as current_row where current_row.id = f.id)
on conflict do nothing;

-- Facts for the info sheet, from official sources (same data as src/data/medicine-info.ts).
update public.medicines set substances = array['paracetamol 500 mg']::text[], manufacturer = null, country = null,
  purpose = 'Paracetamoli lehtëson dhimbjen dhe ul temperaturën e lartë. Përdoret për dhimbje të lehta deri në mesatare, si dhimbja e kokës, e dhëmbëve dhe e menstruacioneve, dhe për ethe, ftohje e grip.',
  storage = null,
  leaflet_url = null, source_url = 'https://assets.hpra.ie/products/Human/22017/7871bfd4-8dbb-41a3-aa04-117483654ca6.pdf'
  where id = '00000000-0000-4000-8000-000000000101';
update public.medicines set substances = array['ibuprofen 400 mg']::text[], manufacturer = null, country = null,
  purpose = 'Ibuprofeni lehtëson dhimbjen e lehtë deri mesatare, si dhimbja e kokës, migrena dhe dhimbjet e menstruacioneve, dhe ul ethen. Përdoret edhe për dhimbjen dhe inflamacionin në artrit dhe në lëndimet e indeve të buta.',
  storage = null,
  leaflet_url = null, source_url = 'https://www.medicines.org.uk/emc/product/7020/pil'
  where id = '00000000-0000-4000-8000-000000000102';
update public.medicines set substances = array['amoksicilinë 500 mg']::text[], manufacturer = null, country = null,
  purpose = 'Amoksicilina është antibiotik nga grupi i penicilinave. Përdoret për infeksione të shkaktuara nga bakteret në pjesë të ndryshme të trupit.',
  storage = null,
  leaflet_url = null, source_url = 'https://www.medicines.org.uk/emc/product/526/pil'
  where id = '00000000-0000-4000-8000-000000000103';
update public.medicines set substances = array['amoksicilinë', 'acid klavulanik']::text[], manufacturer = null, country = null,
  purpose = 'Augmentin është antibiotik që vret bakteret që shkaktojnë infeksione, p.sh. të veshit të mesëm dhe të sinuseve, të rrugëve të frymëmarrjes, të rrugëve urinare, të lëkurës dhe të kockave. Nuk vepron kundër infeksioneve nga viruset.',
  storage = null,
  leaflet_url = null, source_url = 'https://assets.hpra.ie/products/Human/24446/49501c5b-1143-4944-9662-d82bd5bb883c.pdf'
  where id = '00000000-0000-4000-8000-000000000104';
update public.medicines set substances = array['salbutamol 100 mikrogramë për dozë']::text[], manufacturer = 'Glaxo Wellcome UK Limited (GlaxoSmithKline)', country = 'Mbretëria e Bashkuar',
  purpose = 'Ventolin përmban salbutamol, që i mban hapur rrugët e frymëmarrjes. Përdoret për të lehtësuar dhe parandaluar vështirësitë e frymëmarrjes te astma dhe gjendjet e ngjashme.',
  storage = 'Ruaje nën 30 °C dhe mbroje nga ngrica dhe nga dielli i drejtpërdrejtë. Kanistra është nën presion: mos e ekspozo mbi 50 °C dhe mos e shpo e mos e djeg.',
  leaflet_url = 'https://www.medicines.org.uk/emc/files/pil.850.pdf', source_url = 'https://www.medicines.org.uk/emc/files/pil.850.pdf'
  where id = '00000000-0000-4000-8000-000000000105';
update public.medicines set substances = array['levotiroksinë natrium 50 mikrogramë']::text[], manufacturer = 'Merck Healthcare KGaA', country = 'Gjermani',
  purpose = 'Euthyrox zëvendëson hormonin e gjëndrës tiroide kur ajo nuk e prodhon mjaftueshëm. Përdoret edhe për gushën beninje dhe për ta parandaluar rikthimin e saj pas operacionit.',
  storage = 'Ruaje jo mbi 25 °C. Mbaji blisterat në kutinë e jashtme, larg dritës.',
  leaflet_url = 'https://www.halmed.hr/upl/lijekovi/PIL/Euthyrox-PIL_6.pdf', source_url = 'https://www.halmed.hr/upl/lijekovi/PIL/Euthyrox-PIL_6.pdf'
  where id = '00000000-0000-4000-8000-000000000106';
update public.medicines set substances = array['bisoprolol fumarat 5 mg']::text[], manufacturer = 'Merck Healthcare KGaA', country = 'Gjermani',
  purpose = 'Concor përmban bisoprolol, një beta-bllokues që e ndihmon zemrën të punojë më lehtë. Përdoret për trajtimin e tensionit të lartë të gjakut dhe të anginës pektoris.',
  storage = 'Ruaje nën 30 °C.',
  leaflet_url = 'https://www.halmed.hr/upl/lijekovi/PIL/Concor-filmom-oblozene-tablete-PIL.pdf', source_url = 'https://www.halmed.hr/upl/lijekovi/PIL/Concor-filmom-oblozene-tablete-PIL.pdf'
  where id = '00000000-0000-4000-8000-000000000107';
update public.medicines set substances = array['acid acetilsalicilik 100 mg']::text[], manufacturer = 'Bayer Bitterfeld GmbH', country = 'Gjermani',
  purpose = 'Aspirin 100 mg përmban acid acetilsalicilik në dozë të ulët. Përdoret për të parandaluar infarktin e zemrës dhe goditjen në tru te ata që i kanë pasur tashmë, dhe mpiksjen e gjakut pas disa operacioneve në enët e gjakut. Nuk është për dhimbje apo ethe.',
  storage = 'Ruaje nën 25 °C.',
  leaflet_url = 'https://www.halmed.hr/upl/lijekovi/PIL/Aspirin-protect-100-mg-PIL.pdf', source_url = 'https://www.halmed.hr/upl/lijekovi/PIL/Aspirin-protect-100-mg-PIL.pdf'
  where id = '00000000-0000-4000-8000-000000000108';
update public.medicines set substances = array['omeprazol 20 mg']::text[], manufacturer = null, country = null,
  purpose = 'Omeprazoli ul prodhimin e acidit në stomak. Përdoret për refluksin gastroezofagal, për ulcerat e stomakut dhe të pjesës së sipërme të zorrëve, dhe për gjendje me tepricë acidi.',
  storage = null,
  leaflet_url = null, source_url = 'https://www.medicines.org.uk/emc/product/15127/pil'
  where id = '00000000-0000-4000-8000-000000000109';
update public.medicines set substances = array['insulinë glargine 100 njësi/ml']::text[], manufacturer = 'Sanofi-Aventis Deutschland GmbH', country = 'Gjermani',
  purpose = 'Lantus është insulinë me veprim të gjatë. Përdoret për trajtimin e diabetit mellitus te të rriturit, adoleshentët dhe fëmijët nga mosha 2 vjeç e lart.',
  storage = 'Para hapjes: ruaje në frigorifer (2–8 °C), mos e ngri dhe mbaje në kutinë e jashtme, larg dritës. Pasi të fillosh ta përdorësh: mos e vër në frigorifer, ruaje jo mbi 30 °C dhe larg nxehtësisë e dritës, deri në 4 javë.',
  leaflet_url = 'https://www.ema.europa.eu/en/documents/product-information/lantus-epar-product-information_en.pdf', source_url = 'https://www.ema.europa.eu/en/documents/product-information/lantus-epar-product-information_en.pdf'
  where id = '00000000-0000-4000-8000-00000000010a';

commit;
