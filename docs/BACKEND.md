# Lidhja e Mjekut me Supabase

## 1. Çfarë kemi

`src/data/api.ts` zgjedh mes `demo-api.ts` dhe `supabase-api.ts`. Demo është parazgjedhja. `src/auth/AuthContext.tsx` rikthen dhe ndjek sesionin në modalitetin Supabase. Në `supabase/` ka migrimet, të dhëna demo dhe prova për rregullat dhe RLS.

Migrimet, seed-i dhe `supabase/tests/rules_and_rls.sql` ekzekutohen në CI për çdo PR, në një databazë të re Supabase (shih `supabase/README.md`). Modaliteti Supabase i aplikacionit ende s’është provuar kundër një projekti real, prandaj provoje së pari në staging.

## 2. Paketat dhe klienti

`@supabase/supabase-js` dhe `expo-sqlite` janë instaluar. Klienti te `src/data/supabase-client.ts` krijohet vetëm në modalitetin Supabase, e ruan sesionin me `localStorage` të `expo-sqlite` (në web me atë të shfletuesit) dhe e rifreskon tokenin kur aplikacioni është në plan të parë. Pa URL ose çelës, aplikacioni e shfaq mesazhin në ekran. Pas shtimit të paketave duhet një build i ri për telefon. [Supabase me Expo](https://docs.expo.dev/guides/using-supabase/)

Gabimet, puna pa internet dhe njoftimet: [GABIMET.md](GABIMET.md).

## 3. Projekti dhe shtesat

Krijo fillimisht projektin e provës me rajonin **Central EU (Frankfurt), `eu-central-1`**. Te **Database → Extensions**, aktivizo `postgis` në skemën `extensions` dhe `pg_cron`. Migrimi i parë aktivizon edhe `btree_gist` në `extensions`. [Rajonet e Supabase](https://supabase.com/docs/guides/platform/regions)

## 4. Migrimet dhe prova

Zgjidh njërën nga dy mënyrat për një projekt të ri:

- **CLI**. `supabase/config.toml` është në repo. Nga rrënja e projektit hyr me `supabase login` nëse duhet. Më pas:
  ```sh
  supabase link --project-ref <PROJECT_REF>
  supabase db push
  ```
- **SQL Editor**. Ngjit dhe ekzekuto secilin skedar të plotë nga `supabase/migrations/`, veçmas dhe sipas emrit. Vazhdo pasi të ketë kaluar skedari paraprak. Kjo mënyrë kërkon pajtim të historikut të migrimeve para një `db push` të ardhshëm.

1. `20261130000100_schema.sql`
2. `20261130000200_security.sql`
3. `20261130000300_functions.sql`
4. `20261130000400_jobs_realtime_storage.sql`
5. `20261130000500_signup_location.sql`
6. `20261217000100_review_fixes.sql`
7. `20261223000100_medicine_info.sql`
8. `20261223000200_saved_medicines.sql`
9. `20261223000300_stock_alerts.sql`
10. `20261225000100_catalogue.sql`, pastaj `supabase/catalogue/medicines.sql` (shih [Katalogu](KATALOGU.md))
11. `20261226000100_pickup_code_limits.sql`
12. `20261226000200_unanswered_status.sql`, veçmas dhe para tjetrit
13. `20261226000300_unanswered_reservations.sql`
14. `20261226000400_pharmacy_stock_list.sql`
15. `20261226000500_doctor_cancels_appointment.sql`
16. `20261226000600_reschedule_appointment.sql`
17. `20261226000700_waitlist.sql`
18. `20261226000800_suspended_status.sql`, veçmas dhe para tjetrit
19. `20261226000900_suspend_provider.sql`
20. `20261226001000_push_delivery.sql`
21. `20261227000100_reservation_rules.sql`
22. `20261228000100_waitlist_doctor_cancel.sql`
23. `20261229000100_suspended_licences.sql`
24. `20261229000200_waitlist_openings.sql`
25. `20261230000100_account_profile.sql`
26. `20261230000200_waitlist_notice_limits.sql`
27. `20261230000300_resubmit_license.sql`
28. `20261231000100_booking_and_licence_checks.sql`
29. `20261231000200_corrected_answer_and_licence.sql`
30. `20261231000300_cancelled_appointments.sql`
31. `20261231000400_search_suggestions.sql` (aktivizon `pg_trgm`, që vjen me Supabase)
32. `20261231000500_booked_for_somebody_else.sql`
33. `20261231000600_reminder_for_somebody_else.sql`
34. `20261231000700_one_way_to_resubmit.sql`
35. `20261231000800_no_takes_back_its_own_box.sql`
36. `20261231000900_lock_says_so_at_once.sql`
37. `20261231001000_search_name_and_strength.sql`
38. `20261231001100_booked_notice_says_for_whom.sql`
39. `20261231001200_doctor_photo.sql`
40. `20270101000100_approve_the_file_seen.sql`
41. `20270101000200_reschedule_limit.sql`
42. `20270101000300_suspended_doctor_reads_no_visits.sql`

Mbaje radhën: migrimet `20261223…` dhe `20261225…` hyjnë para atyre `20261226…`. Nëse këto të fundit aplikohen të parat, `supabase db push` i refuzon të tjerat pa `--include-all`.

Në projektin joprodhues, ekzekuto secilin skedar te `supabase/tests/` në SQL Editor si operatori që aplikoi migrimet. Secila provë krijon vetë të dhënat e saj, përveç `catalogue.sql`, që kërkon `supabase/seed.sql`. Suksesi do të thotë që të gjitha kontrollet kalojnë pa gabime dhe transaksioni mbërrin te `rollback;`, i cili heq të dhënat e provës. Për demo ose zhvillim me të dhëna shembull, ekzekuto `supabase/seed.sql` pasi të kenë kaluar migrimet. Mbaje seed-in jashtë prodhimit.

## 5. Auth

- Te **Authentication → Sign In / Providers**, aktivizo hyrjen me email dhe fjalëkalim. `register.tsx` dhe `login.tsx` e tregojnë gjendjen “Kontrollo emailin” për `DataError('confirm-email')`. Regjistrimi e dërgon `emailRedirectTo` te ekrani i hyrjes i build-it (`mjeku://login` ose `https://<host>/login`): pas konfirmimit personi hyn aty. Shtoje adresën te **Redirect URLs**, ndryshe vlen **Site URL**. Provoje para se ta aktivizosh **Confirm email**.
- Vendos minimumin e fjalëkalimit në **6 shenja ose më shumë**. Vendos SMTP të posaçëm para se të ftosh përdorues realë. Dërguesi i integruar shërben për prova dhe ka kufi prej 2 email-esh në orë për projekt. [Kufijtë e Auth](https://supabase.com/docs/guides/auth/rate-limits)
- Te **Authentication → URL Configuration**, vendos **Site URL** të web-it dhe shto te **Redirect URLs** adresën e saktë të kthimit për secilin mjedis. Për fjalëkalimin e ri shto `mjeku://reset-password` për telefonin dhe `https://<host>/reset-password` për web-in. Shkruaji me **dy** viza, `mjeku://`: ashtu i dërgon aplikacioni (`src/lib/appLinks.ts`), dhe një adresë që s’është në listë e çon lidhjen te **Site URL** pa asnjë gabim. `forgot.tsx` e dërgon adresën e build-it vetë; `EXPO_PUBLIC_PASSWORD_RESET_URL`, nëse vendoset, ka përparësi. `reset-password.tsx` e merr lidhjen, krijon sesionin e rikuperimit dhe thërret `updatePassword`. Ende s’është provuar me projekt të vërtetë Supabase.
- Lidhjet përdorin **PKCE** (`flowType: 'pkce'` te `supabase-client.ts`): lidhja sjell `?code=…`, jo sesionin. Kodi vlen një herë, 5 minuta, dhe vetëm në telefonin ose shfletuesin ku u kërkua. Lidhja që dërgohet nga Dashboard-i (**Send password recovery**) nuk hapet te ky ekran. React Native s’ka WebCrypto, prandaj klienti përdor metodën `plain` dhe `Math.random` për verifikuesin; për SHA-256 dhe rastësi të fortë duhet një paketë si `expo-crypto`. [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## 6. Çelësat dhe URL-ja

Kopjo **Project URL** dhe **publishable key** nga lidhja e projektit. Këto janë të vetmet vlera të projektit Supabase që futen në `.env.local` dhe në variablat e mjedisit përkatës të EAS.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
```

Mbaji çelësat `secret`/`service_role` dhe fjalëkalimin e databazës jashtë aplikacionit dhe repozitorit.

## 7. Kalo në Supabase

```dotenv
EXPO_PUBLIC_DATA_SOURCE=supabase
EXPO_PUBLIC_QUICK_LOGIN=false
```

Rinis Metro ose krijo një build me vlerat e reja. Hyrja e shpejtë në `src/app/staff.tsx` duhet të jetë e fikur, sepse `getDemoAccount` në Supabase kthen fusha boshe. Vendos `EXPO_PUBLIC_DATA_SOURCE=demo` ose hiqe variablën për t’u kthyer në demo.

## 8. Admini i parë dhe llogaritë e provës

Regjistro personin e kontrolluar si pacient. Gjej UUID-në e tij te **Authentication → Users**. Në SQL Editor, zëvendëso shenjën në komandën e migrimit të sigurisë:

```sql
update public.profiles set role = 'admin' where id = '<reviewed-auth-user-uuid>';
```

Për demo ose staging me seed-in e ngarkuar, krijo këto katër llogari përmes Auth si pacientë. Pastaj lidh profilet nga SQL Editor:

```sql
select app_private.link_demo_account('barnatorja@mjeku.test', 'pharmacy');
select app_private.link_demo_account('mjeku@mjeku.test', 'doctor');
select app_private.link_demo_account('pacienti@mjeku.test', 'patient');
select app_private.link_demo_account('admin@mjeku.test', 'admin');
```

Pasi të lidhet admini, ekzekuto `seed.sql` edhe një herë: vetëm atëherë barnatoret dhe mjekët e provës marrin licencë të miratuar, dhe admini mund t’i pezullojë.

## 9. Kontrolli i shërbimeve dhe koordinatave

```sql
select jobid, jobname, schedule, active
from cron.job
where jobname in ('mjeku-expire-reservations', 'mjeku-send-reminders', 'mjeku-clean-pickup-attempts', 'mjeku-close-requests',
  'mjeku-announce-openings', 'mjeku-forget-suspensions');

select j.jobname, r.status, r.start_time, r.return_message
from cron.job_run_details r join cron.job j using (jobid)
where j.jobname in ('mjeku-expire-reservations', 'mjeku-send-reminders', 'mjeku-clean-pickup-attempts', 'mjeku-close-requests',
  'mjeku-announce-openings', 'mjeku-forget-suspensions')
order by r.start_time desc limit 10;

select pubinsert, pubupdate, pubdelete, pubtruncate
from pg_publication where pubname = 'supabase_realtime';

select tablename from pg_publication_tables
where pubname = 'supabase_realtime' and schemaname = 'public';

select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id in ('licenses', 'doctor-photos');
```

Dy punët e para të cron-it dhe `mjeku-close-requests` duhet të jenë aktive çdo minutë, `mjeku-announce-openings` çdo 5 minuta, `mjeku-clean-pickup-attempts` çdo orë, `mjeku-forget-suspensions` çdo natë, dhe ekzekutimet të dalin `succeeded`. Në Realtime kërko `reservations`, `medicine_requests`, `request_targets`, `notifications`, `appointments`. Cilësimi `INSERT/UPDATE` vlen për tërë publikimin `supabase_realtime`. Bucket-i `licenses` duhet të jetë privat, deri në 5 MiB për skedar, me JPEG, PNG dhe PDF. Edhe `doctor-photos` duhet të jetë **privat**, deri në 512 KiB, me JPEG dhe PNG: po të bëhet publik, fotografia e mjekut të pezulluar mbetet e hapur. Provo leximin si pronar, admin dhe një përdorues tjetër.

`set_profile_location` kërkon admin të kyçur me sesion, prandaj s’mund ta thërrasësh drejtpërdrejt nga SQL Editor dhe ende s’ka ekran që e thërret. Si operator në SQL Editor, zgjidh tabelën e duhur dhe zëvendëso koordinatat e verifikuara dhe UUID-në e profilit të ofruesit. Gjatësia gjeografike vjen e para te `st_makepoint`.

```sql
update public.pharmacies
set location = extensions.st_setsrid(extensions.st_makepoint(<LONGITUDE>, <LATITUDE>), 4326)::extensions.geography,
    location_confirmed = true
where id = '<PHARMACY_UUID>'::uuid and retired_at is null;

update public.doctors
set location = extensions.st_setsrid(extensions.st_makepoint(<LONGITUDE>, <LATITUDE>), 4326)::extensions.geography,
    location_confirmed = true
where id = '<DOCTOR_UUID>'::uuid and retired_at is null;
```

Pa koordinata të konfirmuara, ofruesi s’ka shënjues në hartë. Ana e ofruesit në llogaritjen e distancës merret nga qendra e Mitrovicës.

## 10. Para përdoruesve realë

- Përfundo ekranet te [Veçoritë e mbetura](VECORITE-E-MBETURA.md), sidomos rikuperimin, konfirmimin e email-it, licencat, fshirjen e llogarisë dhe trajtimin e `DataError`. Provo hyrjen, rikthimin e sesionit dhe ndërrimin e llogarive në staging.
- Konfiguro push-in (pjesa 11) dhe vendos SMTP të posaçëm.
- **Njoftimet për barnat e ruajtura.** Migrimi `20261223000300_stock_alerts.sql` krijon njoftimin (lloji `stock`) kur një barnatore e verifikuar brenda rrezes së pacientit kalon nga 0 në më shumë se 0 kuti të një bari të ruajtur, vetëm nëse pacienti e ka ndezur cilësimin dhe çelësin e atij bari. Me push-in e konfiguruar (pjesa 11), ky njoftim dërgohet edhe në telefon, si çdo njoftim tjetër. Aplikacioni e regjistron token-in pas hyrjes, për të gjitha rolet, kur njoftimet janë të lejuara (`src/lib/pushDevice.ts`; duhet `projectId` i EAS).
- Përgatit politikën e privatësisë dhe kushtet. Kërko rishikim për përputhjen me ligjin e Kosovës për mbrojtjen e të dhënave personale, përfshi afatet e mbajtjes dhe fshirjen e të dhënave.
- Vendos kopje rezervë për databazën dhe skedarët e Storage. Provo rikthimin. Përdor plan me pagesë për prodhim, sepse projektet falas mund të pezullohen.
- Dorëzimi kërkon kodin në server. Ekranet e dërgojnë kodin 4-shifror ose QR-në; provoje me dy telefona para përdoruesve realë.
- Rezervimet `pending` mbyllen si `unanswered` pas 60 minutash, me të njëjtin cron. Çdo pacient mund të krijojë deri në 10 rezervime të reja, 10 kërkesa të reja, 10 termine të reja dhe 10 zhvendosje terminesh në orë.
- **Fotografia e mjekut** (`20261231001200_doctor_photo.sql`) hyn te `doctor-photos/<id e mjekut>/`, vetëm pas pëlqimit, koha e të cilit ruhet te `app_private.doctor_photos`. Kur hiqet, askush tjetër nuk e hap më skedarin, dhe aplikacioni e fshin menjëherë. Nëse fshirja dështon (p.sh. humb lidhja), skedari mbetet i padukshëm derisa mjeku ta ndryshojë fotografinë. Skedarët e mbetur gjenden kështu dhe hiqen nga Storage: `select o.name from storage.objects as o where o.bucket_id = 'doctor-photos' and not exists (select 1 from app_private.doctor_photos as p where o.name in (p.path, p.upload_path));`
- Ofruesi i refuzuar e ridërgon licencën me `resubmitLicense`, nga profili i vet (`VerificationBanner.tsx`). Skedari i mëparshëm mbetet në Storage, dhe rruga e tij ruhet te `audit_logs` (`resubmit-license`, `oldFile`). Emri dhe adresa e profilit nuk ndryshohen kështu. Pas fshirjes së llogarisë, dokumentet e licencës mbeten në Storage dhe duhen hequr manualisht. Historiku i stokut lejon vetëm shtime dhe e ruan emrin e farmacistit edhe pas fshirjes së llogarisë.

## 11. Push në telefon

Çdo rresht i ri te `notifications` dërgohet edhe në telefonat e marrësit, pa kod shtesë te veçoria që e krijon:

1. Cron-i `mjeku-send-push` (çdo 15 sekonda) krijon një dërgesë për çdo telefon te `app_private.push_deliveries` dhe thërret Edge Function-in `send-push` vetëm kur ka punë.
2. Funksioni i merr dërgesat, ua dërgon Expo-s deri në 100 për kërkesë dhe ruan përgjigjen.
3. Pas 15 minutash lexon dëftesat e Expo-s, që tregojnë nëse Apple ose Google e pranoi mesazhin.

**Rregullat**

- Push-i mban titullin, ekranin ku të çon dhe tekstin “Hape aplikacionin për hollësitë.”. Emri i barit, pacienti dhe kodi mbeten në aplikacion, sepse push-i kalon përmes Expo-s dhe Apple ose Google dhe shfaqet në ekranin e kyçur. Prandaj edhe **titulli** i një njoftimi të ri nuk duhet të përmbajë të dhëna personale.
- Nuk dërgohet kur njoftimi është lexuar, kur telefoni ka kaluar te një llogari tjetër ose kur ka kaluar koha: 30 minuta për kujtesën e marrjes, 2 orë për rezervimet, kërkesat dhe orën e liruar te mjeku, 24 orë për të tjerat.
- Kur Expo nuk përgjigjet ose kthen 429 a 5xx, provohet gjithsej 5 herë, me pauza nga 30 sekonda deri në 4 minuta. Token-i i një telefoni ku aplikacioni është hequr fshihet vetë.
- Ndezja e push-it nuk dërgon njoftime më të vjetra se një orë.

**Ndezja**

1. Zgjidh një vlerë të rastit me të paktën 32 shenja si sekret. Mos e ruaj në repo.
2. Vendose te funksioni dhe publikoje:
   ```sh
   supabase secrets set PUSH_SECRET=<SEKRETI>
   supabase functions deploy send-push --no-verify-jwt
   ```
   `--no-verify-jwt` duhet sepse cron-i hyn me sekretin e vet dhe jo me sesion; `supabase/config.toml` e ka tashmë (`verify_jwt = false`), që të mos harrohet. Funksioni refuzon çdo thirrje pa të.
3. Ruaje të njëjtin sekret dhe adresën në Vault, nga SQL Editor:
   ```sql
   select vault.create_secret('https://<PROJECT_REF>.supabase.co/functions/v1/send-push', 'mjeku_push_url');
   select vault.create_secret('<SEKRETI>', 'mjeku_push_secret');
   ```
   Pa këto dy vlera nuk dërgohet asgjë. Për ta ndalur push-in, fshiji nga `vault.secrets`.
4. Nëse te Expo aktivizohet “Enhanced Security for Push Notifications”, shto edhe `supabase secrets set EXPO_ACCESS_TOKEN=<TOKEN>`.

**Kontrolli**

```sql
select status, error, count(*) from app_private.push_deliveries
where created_at > now() - interval '1 day' group by 1, 2 order by 3 desc;

select id, status_code, content, error_msg from net._http_response order by id desc limit 10;
```

`accepted` do të thotë që Apple ose Google e pranoi. `sent` pret dëftesën. `skipped` nuk ia vlente më të dërgohej. `failed` me `InvalidCredentials` ose `MismatchSenderId` kërkon rregullimin e kredencialeve te Expo.

**Pjesa e aplikacionit** (regjistrimi i token-it dhe hapja e ekranit nga prekja) është te PR #17. Kanali Android `stock` duhet të ketë të njëjtin emër në aplikacion dhe te `push.ts`; përndryshe telefoni nuk e shfaq njoftimin. Token-i kërkon projekt EAS dhe kredencialet e Apple e Google te Expo.

Logjika e dërgimit provohet pa Supabase me `node --test supabase/functions/send-push/push.test.ts`.
