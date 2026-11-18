# Çfarë i duhet aplikacionit nga backend-i

**Përditësuar:** 11 nëntor 2026 · **Nga:** Genti · **Për:** Hata · **Burimi:** `src/data/api.ts`

Aplikacioni lexon dhe shkruan të dhëna vetëm përmes funksioneve në `src/data/api.ts`. Sot ato përdorin të dhëna demo; kur skema jote të bëhet merge, ndryshon vetëm ai skedar dhe asnjë ekran. Ky dokument tregon, për çdo funksion, çfarë merr, çfarë kthen, çfarë rregullash duhet t'i mbajë dhe cilës pikë të MVP-së (1–15 te `PROPOZIMI-001.md`) i shërben.

**Emrat, tabelat, politikat RLS dhe funksionet SQL i vendos Hata.** Ky dokument nuk e projekton skemën: tregon vetëm çfarë i duhet aplikacionit. Nëse një emër ose formë te `api.ts` e bën skemën më të thjeshtë, e ndryshojmë bashkë.

## Rregullat e përgjithshme

- **Kush është përdoruesi vjen nga sesioni** (`auth.uid()`), jo nga aplikacioni. Sot `patientId` dhe `patientName` dërgohen nga aplikacioni vetëm sepse demo nuk ka sesion; me Supabase hiqen nga hyrjet.
- **Çdo veprim kontrollon pronësinë:** barnatorja prek vetëm rezervimet, kërkesat dhe stokun e barnatores së vet; mjeku vetëm terminet e veta; pacienti vetëm gjërat e veta.
- **Çdo ndryshim që prek disa rreshta është një transaksion** (konfirmimi, dorëzimi, rezervimi i terminit).
- **Kohët ruhen në UTC.** Aplikacioni i përdor si numra (milisekonda), pra `api.ts` i kthen kohët si `timestamptz` → numër.
- **Veprimet që nuk lejohen** (gjendje e gabuar, rresht që nuk ekziston) nuk hedhin gabim: kthejnë `'not-allowed'` (ose rezultatin e veçantë të listuar më poshtë). Gabimet e rrjetit hedhin gabim.
- **Rifreskimi:** pas çdo ndryshimi aplikacioni rilexon ekranet e hapura (`onDataChange`). Realtime e shton këtë për kërkesat dhe rezervimet e reja.
- **Pa diagnoza** dhe pa të dhëna mjekësore në MVP.

## Barnat dhe barnatoret

**`listMedicines()`** · MVP 2, 15
Merr: asgjë. Kthen: katalogun e barnave (`id`, emri, doza, forma, `rx`, emrat e tjerë).
Rregulla: lexim publik për përdoruesit e kyçur. Katalogun e mirëmban admini (MVP 15).

**`getMedicine(id)`** · MVP 2
Merr: id e barit. Kthen: barin ose `null`.

**`searchMedicines(query)`** · MVP 2
Merr: tekstin e kërkimit. Kthen: barnat që përputhen, secili me `pharmacyCount` (sa barnatore e kanë të lirë).
Rregulla: kërkon te emri tregtar, emri gjenerik dhe fjalët e njohura ("temperaturë"), pa dallim shkronjash e theksesh (`ë` = `e`); kërkim bosh kthen listë bosh.

**`pharmaciesWithMedicine(medId)`** · MVP 2, 3
Merr: id e barit. Kthen: barnatoret që e kanë, secila me `qty` të lirë, më e afërta e para.
Rregulla: `qty` = stoku minus copat e mbajtura për rezervime të konfirmuara. Barnatore me `qty` 0 nuk shfaqet. Vetëm barnatoret e verifikuara. Renditja sipas distancës nga pacienti.

**`listOnDutyPharmacies()`** · MVP 5
Merr: asgjë. Kthen: barnatoret kujdestare tani, më e afërta e para.
Rregulla: kujdestaria vendoset nga barnatorja ose admini; vetëm të verifikuarat.

**`getPharmacy(id)`** · MVP 2, 5
Merr: id e barnatores. Kthen: emrin, adresën, orarin, telefonin, distancën, `onDuty`; ose `null`.

## Rezervimi i barit

Gjendjet: `pending` → `confirmed` → `picked`; ose `rejected`, `cancelled`, `expired`. Rregullat 1–6 te seksioni 3 i PROPOZIMI-001.

**`reserve(input)`** · MVP 3
Merr: `medId`, `pharmacyId`, `forWhom` (`self` / `other`), plus pacienti (nga sesioni). Kthen: rezervimin e ri (`id`, `code`, `status: 'pending'`, `createdAt`).
Rregulla: nis si `pending` dhe **nuk mban asnjë copë**. Kodi i marrjes është 4 shifra dhe nuk përsëritet te e njëjta barnatore për rezervime të hapura. Pacienti e sheh kodin vetëm pasi rezervimi bëhet `confirmed`.

**`confirmReservation(id)`** · MVP 3, 11
Merr: id e rezervimit. Kthen: `'ok'`, `'no-stock'` ose `'not-pending'`.
Rregulla: vetëm barnatorja e pronarit, vetëm nga `pending`. Në një transaksion: nëse copat e lira (stoku minus të mbajturat) janë më pak se 1, kthen `'no-stock'` dhe nuk ndryshon asgjë. Përndryshe `confirmed`, `confirmedAt = tani`, `expiresAt = tani + 2 orë`. **Dy konfirmime njëkohësh për copën e fundit: vetëm njëri kalon** (kyçje e rreshtit të stokut), tjetri merr `'no-stock'`.

**`rejectReservation(id)`** · MVP 11
Merr: id. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm barnatorja e pronarit, vetëm nga `pending`. Bëhet `rejected`, ruhet `closedAt`. Stoku nuk ndryshon.

**`cancelReservation(id)`** · MVP 3, 11
Merr: id. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: nga `pending` ose `confirmed`, nga pacienti i vet (ose barnatorja). Bëhet `cancelled`. Nëse ishte `confirmed`, copa mbajtur lirohet. Nuk anulohet pasi është `picked`, `rejected` ose `expired`.

**`handOverReservation(id)`** · MVP 11
Merr: id e rezervimit. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm barnatorja e pronarit, vetëm nga `confirmed`. Në një transaksion: rezervimi bëhet `picked` dhe stoku zbret 1 (vetëm tani del copa nga stoku), me një rresht te historiku i stokut. Aplikacioni e gjen rezervimin me kodin nga lista e barnatores; nëse e do, kodi mund të kontrollohet edhe në server.

**`expireReservations(now?)`** · MVP 3 (rregulli 6)
Merr: asgjë (`now` është vetëm për teste). Kthen: sa rezervime skaduan.
Rregulla: çdo rezervim `confirmed` me `expiresAt` e kaluar bëhet `expired`, `closedAt = expiresAt`; copa lirohet, stoku nuk ndryshon. Në backend e bën `pg_cron` çdo minutë; aplikacioni e thërret çdo 30 sekonda vetëm për të rifreskuar.

**`getReservation(id)`** · MVP 3, 8
Merr: id. Kthen: rezervimin me barin, barnatoren dhe `freeUnits` (copat e lira tani te ajo barnatore), ose `null`.
Rregulla: e sheh pacienti i vet dhe barnatorja e pronarit.

**`listPatientReservations(patientId)`** · MVP 3, 8
Merr: pacientin (nga sesioni). Kthen: rezervimet e tij me barin dhe barnatoren, më të rejat të parat.

**`listPharmacyReservations(pharmacyId)`** · MVP 11
Merr: barnatoren (nga sesioni). Kthen: rezervimet e saj, më të rejat të parat, me `freeUnits` që barnatorja ta shohë para se të konfirmojë.
Rregulla: barnatorja e sheh pacientin vetëm me emër të shkurtër.

## "Po kërkoj këtë bar"

**`broadcastRequest(input)`** · MVP 4
Merr: `medId` (+ pacienti nga sesioni). Kthen: kërkesën e hapur.
Rregulla: një pacient ka vetëm një kërkesë të hapur për të njëjtin bar; nëse ekziston, kthehet ajo. Kërkesa shkon te barnatoret e verifikuara brenda 5 km. Ruhet distanca pacient–barnatore.

**`answerRequest(requestId, pharmacyId, answer)`** · MVP 4, 10
Merr: kërkesën, barnatoren (nga sesioni), `'has'` ose `'no'`. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm për kërkesa të hapura dhe vetëm për barnatoret brenda rrezes. Një përgjigje për barnatore (rishkrimi lejohet). Në demo, "E kemi" vendos edhe 1 copë në stok nëse ishte 0, që pacienti të mund ta rezervojë; Hata vendos nëse e duam këtë edhe në backend.

**`closeRequest(requestId)`** · MVP 4
Merr: kërkesën. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm pacienti i vet, vetëm nga e hapur; pas mbylljes barnatoret nuk e shohin më.

**`listPatientRequests(patientId)`** · MVP 4, 8
Merr: pacientin. Kthen: kërkesat e hapura me barin dhe `haveIt`, barnatoret që thanë "E kemi".

**`listPharmacyRequests(pharmacyId)`** · MVP 10
Merr: barnatoren. Kthen: kërkesat e hapura brenda rrezes: bari, emri i shkurtër i pacientit, distanca, `myAnswer` (ose `null`), `inStock` te ajo barnatore dhe `othersHave` (sa të tjera thanë "E kemi").
Rregulla: Realtime, që kërkesa e re shfaqet menjëherë.

## Numrat për shenjat dhe panelet

**`getPatientSummary(patientId)`** · MVP 8
Kthen: `activeReservations` (`pending` + `confirmed`), `readyReservations` (`confirmed`), `replies` (përgjigjet "E kemi" te kërkesat e hapura). Mjafton një thirrje e lehtë, jo lista e plotë.

**`getPharmacySummary(pharmacyId)`** · MVP 10, 11, 12
Kthen: `newRequests` (kërkesa të hapura pa përgjigje nga ajo), `toConfirm` (rezervime `pending`), `outOfStock` (barna me stok 0).

## Stoku

**`getStock(pharmacyId, query?)`** · MVP 12
Merr: barnatoren dhe, nëse do, tekst kërkimi. Kthen: një rresht për çdo bar: `qty` (në raft), `held` (e mbajtur për rezervime `confirmed`) dhe `demand` (kërkesa të hapura për atë bar).
Rregulla: vetëm barnatorja e vet. Barnat pa rresht stoku shfaqen me `qty` 0.

**`setStock(pharmacyId, medId, qty)`** · MVP 12
Merr: barnatoren, barin, sasinë e re. Kthen: sasinë që u ruajt.
Rregulla: numër i plotë ≥ 0. **Stoku nuk zbret kurrë poshtë copave të mbajtura:** ruhet `max(held, qty)`. Çdo ndryshim shkruan te historiku i stokut (para, pas, kush, kur).

## Mjekët dhe terminet

**`listDoctors()`** · MVP 6
Merr: asgjë. Kthen: mjekët me specializim, klinikë, adresë, çmim, vlerësim, distancë dhe `nextFree` (fillimi i orës së parë të lirë brenda 7 ditëve, ose `null`), më i afërti i pari.
Rregulla: vetëm mjekët e verifikuar nga admini (MVP 14).

**`getDoctor(id)`** · MVP 6
Merr: id. Kthen: mjekun ose `null`.

**`listFreeSlots(doctorId, dayStart)`** · MVP 7, 13
Merr: mjekun dhe fillimin e ditës (mesnata vendore). Kthen: fillimet e orëve të lira.
Rregulla: sot orët janë çdo 30 minuta, 09:00–16:00; kur mjeku të caktojë vetë orarin (MVP 13), orët vijnë nga orari i tij. Një orë është e lirë vetëm nëse s'ka termin `booked`/`arrived`/`done`/`noshow` në të (i anuluari e liron) dhe fillon më shumë se 15 minuta nga tani.

**`bookAppointment(input)`** · MVP 7
Merr: `doctorId`, `start`, `reason` (deri 120 shenja), plus pacienti nga sesioni. Kthen: `{ ok: true, appointment }` ose `{ ok: false, reason: 'slot-taken' }`.
Rregulla: **një orar nuk rezervohet dy herë, as me dy kërkesa njëkohësh**: e garanton databaza (exclusion constraint me `tstzrange` + `btree_gist`), jo vetëm aplikacioni. Orari duhet të jetë i lirë sipas `listFreeSlots`.

**`cancelAppointment(id)`** · MVP 7
Merr: id. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm pacienti i vet, vetëm nga `booked`. Orari lirohet.

**`setAppointmentStatus(id, status)`** · MVP 13
Merr: id dhe `'arrived'`, `'noshow'` ose `'done'`. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm mjeku i vet. `booked` → `arrived` ose `noshow`; `arrived` → `done`. Asnjë kalim tjetër.

**`listDoctorAppointments(doctorId, from, to)`** · MVP 13
Merr: mjekun (nga sesioni) dhe intervalin [`from`, `to`). Kthen: terminet, më të hershmit të parët, pa të anuluarat.
Rregulla: mjeku sheh vetëm terminet e veta. Emri i pacientit dhe arsyeja shfaqen vetëm te mjeku i atij termini.

**`listPatientAppointments(patientId)`** · MVP 7, 8
Merr: pacientin. Kthen: terminet e tij me mjekun, më të hershmit të parët, pa të anuluarat.

## Llogaria

**`signIn({ email, password, role? })`** · MVP 1
Merr: email, fjalëkalim dhe, nëse jepet, rolin e zgjedhur te ekrani i parë. Kthen: `{ ok: true, user }` (`id`, `role`, `name`, `email`, `linkedId`) ose `{ ok: false, reason: 'invalid' }`.
Rregulla: Supabase Auth me email + fjalëkalim. Mesazhi është i njëjtë për email të gabuar dhe fjalëkalim të gabuar. Nëse jepet `role`, roli i profilit duhet të përputhet, përndryshe `invalid`. `linkedId` është barnatorja ose mjeku që llogaria e menaxhon. Barnatoret dhe mjekët e paverifikuar hyjnë, por profili shfaqet "Në verifikim" (MVP 9).

**`register({ name, email, password })`** · MVP 1 (pacienti); 9 më vonë
Merr: emrin, email-in, fjalëkalimin. Kthen: `{ ok: true, user }` ose `{ ok: false, reason }` me `'missing-name'`, `'invalid-email'`, `'weak-password'` (nën 6 shenja, `MIN_PASSWORD_LENGTH`) ose `'email-taken'`.
Rregulla: email-i është unik, pa dallim shkronjash. Krijon profilin me rolin `patient`. Regjistrimi i barnatores dhe i mjekut, me licencën, vjen me MVP 9 dhe do një funksion të ri. Kujdes: email-i i integruar i Supabase dërgon vetëm 2 në orë (shih seksionin 2 të PROPOZIMI-001).

**`signOut()`** · MVP 1
Merr: asgjë. Kthen: asgjë. Mbyll sesionin.

**`getDemoAccount(role)`** · vetëm demo
Kthen llogarinë test të një roli (emri, email-i, fjalëkalimi) për butonin "Plotëso llogarinë test". Nuk ka nevojë për backend: del kur të bëhet login-i i vërtetë.

## Ndihmëset dhe lajmet (pa backend)

Këto janë te `api.ts` që ekranet të importojnë nga një vend, por nuk lexojnë asnjë të dhënë nga databaza:

- **`HOLD_MS`**: 2 orë, sa mbahet një rezervim i konfirmuar. Duhet të përputhet me backend-in.
- **`startOfDay(t?)`**: mesnata vendore e një ore.
- **`isOpenReservation(r)`**: `pending` ose `confirmed`.
- **`ROLE_LABEL`**, **`looksLikeEmail(text)`**, **`MIN_PASSWORD_LENGTH`**: emrat e roleve dhe kontrolli i formës së fjalëkalimit e email-it.
- **`onDataChange(listener)`**: njofton aplikacionin kur të dhënat mund të kenë ndryshuar (MVP 8). Me Supabase: Realtime + një thirrje pas çdo ndryshimi.
- **`NEWS_SOURCES`**, **`SCOPE_LABEL`**, **`useNews()`**: lajmet lexohen drejtpërdrejt nga RSS-i i burimeve (`src/data/news.ts`). Nuk janë pjesë e MVP-së së backend-it; më vonë mund t'i marrë një Edge Function.

## Pyetje për Hatën

1. Distanca: `km` sot është numër i thjeshtë. Me PostGIS, a e kthen backend-i `km` të llogaritur nga pozita e pacientit (`nearby_pharmacies()`), apo e llogarit aplikacioni?
2. Kodi i marrjes: e kontrollon serveri te `handOverReservation`, apo mjafton që barnatorja ta gjejë rezervimin me kodin nga lista e saj?
3. "E kemi" që vendos stok 1: e mbajmë edhe në backend, apo barnatorja e përditëson stokun vetë?
