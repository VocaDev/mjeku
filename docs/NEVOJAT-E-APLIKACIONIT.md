# Çfarë i duhet aplikacionit nga backend-i

**Përditësuar:** 30 nëntor 2026 · **Nga:** Genti · **Për:** Hata · **Burimi:** `src/data/api.ts`

Aplikacioni lexon dhe shkruan të dhëna vetëm përmes funksioneve në `src/data/api.ts`. Sot ato përdorin të dhëna demo; kur skema jote të bëhet merge, ndryshon vetëm ai skedar dhe asnjë ekran. Ky dokument tregon, për çdo funksion, çfarë merr, çfarë kthen, çfarë rregullash duhet t'i mbajë dhe cilës pikë të MVP-së (1–15 te `PROPOZIMI-001.md`) i shërben.

**Emrat, tabelat, politikat RLS dhe funksionet SQL i vendos Hata.** Ky dokument nuk e projekton skemën: tregon vetëm çfarë i duhet aplikacionit. Nëse një emër ose formë te `api.ts` e bën skemën më të thjeshtë, e ndryshojmë bashkë.

Përditësimi i 30 nëntorit: teksti fillestar i kërkesave ruhet më poshtë. Tani `api.ts` zgjedh mes demo dhe Supabase. Për sjelljen e zbatuar, shih përgjigjet, funksionet e shtuara dhe [udhëzuesin e lidhjes](BACKEND.md).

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
Rregulla: kërkon te emri tregtar, emri gjenerik dhe fjalët e njohura ("temperaturë"), pa dallim shkronjash e theksesh (`ë` = `e`); kërkim bosh kthen listë bosh. Emri dhe fortësia gjejnë barin në çfarëdo renditjeje, me ose pa hapësirë para njësisë: "aspirin 100", "100mg aspirin". Fortësia e saktë del para të tjerave. E njëjta vlen për kërkimin te stoku.

**`suggestMedicines(query)`**
Merr: tekstin e një kërkimi që s'gjeti asgjë. Kthen: deri në 3 emra ose substanca që i ngjajnë, më i afërti i pari ("Mos deshe Paracetamol?"). Bosh kur s'ka asgjë të afërt ose teksti ka më pak se 4 shkronja.
Rregulla: ngjashmëria e `pg_trgm`, nga 0,35 e lart, njësoj në demo (`src/data/suggest.ts`) dhe në server. Edhe për vizitorin.

**`pharmaciesWithMedicine(medId)`** · MVP 2, 3
Merr: id e barit. Kthen: barnatoret që e kanë, secila me `qty` të lirë, më e afërta e para.
Rregulla: `qty` = stoku minus copat e mbajtura për rezervime të konfirmuara. Barnatore me `qty` 0 nuk shfaqet. Vetëm barnatoret e verifikuara. Renditja sipas distancës nga pacienti.

**`listOnDutyPharmacies()`** · MVP 5
Merr: asgjë. Kthen: barnatoret kujdestare tani, më e afërta e para.
Rregulla: kujdestaria vendoset nga barnatorja ose admini; vetëm të verifikuarat.

**`getPharmacy(id)`** · MVP 2, 5
Merr: id e barnatores. Kthen: emrin, adresën, orarin, telefonin, distancën, `onDuty`; ose `null`.

## Rezervimi i barit

Gjendjet: `pending` → `confirmed` → `picked`; ose `rejected`, `cancelled`, `expired`, `unanswered`. Rregullat 1–6 te seksioni 3 i PROPOZIMI-001.

**`reserve(input)`** · MVP 3
Merr: `medId`, `pharmacyId`, `forWhom` (`self` / `other`), plus pacienti (nga sesioni). Kthen: rezervimin e ri (`id`, `code`, `status: 'pending'`, `createdAt`).
Rregulla: nis si `pending` dhe **nuk mban asnjë copë**. Kodi i marrjes është 4 shifra dhe nuk përsëritet te e njëjta barnatore për rezervime të hapura. Pacienti e sheh kodin vetëm pasi rezervimi bëhet `confirmed`. Barnatorja nuk e merr kurrë kodin nga serveri: te çdo rezervim i saj `code` vjen bosh (`''`). Kodin ia tregon pacienti në banak.
**Jashtë orarit nuk rezervohet (#22):** kur barnatorja është e mbyllur, hedh `DataError('pharmacy-closed')`. Orari lexohet nga teksti `hours`, me kohën e Kosovës dhe me rregullin e `openStatus` (`08:00–20:00` ose `24 orë`). Teksti në formë tjetër nuk bllokon asgjë. Barnatorja kujdestare (`onDuty`) llogaritet e hapur në çdo orë. Rezervimi që është tashmë i hapur kthehet si më parë.

**Pas "E kemi" (#20):** nëse kjo barnatore iu përgjigj "E kemi" kërkesës së hapur të pacientit brenda 60 minutave të fundit dhe ka kuti të lirë, rezervimi kthehet menjëherë `confirmed`. Përndryshe nis si `pending`. Rezervimi e mbyll kërkesën e pacientit për atë bar, te cilado barnatore.

**`confirmReservation(id)`** · MVP 3, 11
Merr: id e rezervimit. Kthen: `'ok'`, `'no-stock'` ose `'not-pending'`.
Rregulla: vetëm barnatorja e pronarit, vetëm nga `pending`. Në një transaksion: nëse copat e lira (stoku minus të mbajturat) janë më pak se 1, kthen `'no-stock'` dhe nuk ndryshon asgjë. Përndryshe `confirmed`, `confirmedAt = tani`, `expiresAt = tani + 2 orë`, ose ora e mbylljes nëse vjen më herët (kujdestarja, "24 orë" dhe barnatorja që e konfirmon pas mbylljes: 2 orë). **Dy konfirmime njëkohësh për copën e fundit: vetëm njëri kalon** (kyçje e rreshtit të stokut), tjetri merr `'no-stock'`. Rezervimi më i vjetër se 60 minuta kthen `'not-pending'` dhe mbyllet si `unanswered`.

**`rejectReservation(id)`** · MVP 11
Merr: id. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm barnatorja e pronarit, vetëm nga `pending`. Bëhet `rejected`, ruhet `closedAt`. Stoku nuk ndryshon.

**`cancelReservation(id, by?)`** · MVP 3, 11
Merr: id dhe `by` (`'patient'` ose `'pharmacy'`, parazgjedhje `'patient'`; aplikacioni e dërgon vetëm që të dijë kë ta njoftojë, me Supabase vjen nga sesioni). Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: nga `pending` ose `confirmed`, nga pacienti i vet (ose barnatorja). Bëhet `cancelled`. Nëse ishte `confirmed`, copa mbajtur lirohet. Nuk anulohet pasi është `picked`, `rejected` ose `expired`.

**`handOverReservation(id, code)`** · MVP 11
Merr: id e rezervimit dhe kodin 4-shifror që ka futur barnatorja, ose `code` nga `parsePickupQr`. Kthen: `'ok'`, `'not-allowed'`, `'too-many-attempts'` ose `'code-blocked'`.
Rregulla: vetëm barnatorja e pronarit, vetëm nga `confirmed` dhe para skadimit. Në një transaksion: rezervimi bëhet `picked` dhe stoku zbret 1 (vetëm tani del copa nga stoku), me një rresht te historiku i stokut. **Kodi kërkohet gjithmonë, edhe në demo:** kod që mungon, është bosh, ka formë të gabuar ose nuk përputhet me rezervimin kthen `'not-allowed'` dhe nuk ndryshon asgjë. Ekrani i dorëzimit e kërkon kodin nga farmacisti kur nuk ka ardhur nga fusha "Dorëzo me kod".
**Kufijtë e provave (#21):** pas 10 kodeve të gabuara në 15 minuta, barnatorja merr `'too-many-attempts'` për 15 minuta, edhe te `findReservationByCode`. Pas 5 kodeve të gabuara për të njëjtin rezervim, ai kthen `'code-blocked'` dhe pacienti njoftohet një herë. Numërohen vetëm kodet me 4 shifra që nuk përputhen. Kodi i pestë dhe i dhjetë i gabuar e thonë vetë që u bllokua. QR-ja nuk bllokohet.

**`expireReservations(now?)`** · MVP 3 (rregulli 6)
Merr: asgjë (`now` është vetëm për teste). Kthen: sa rezervime skaduan.
Rregulla: çdo rezervim `confirmed` me `expiresAt` e kaluar bëhet `expired`, `closedAt = expiresAt`; copa lirohet, stoku nuk ndryshon. Çdo rezervim `pending` më i vjetër se 60 minuta bëhet `unanswered`, `closedAt = createdAt + 60 minuta`, dhe të dyja palët njoftohen. Në backend e bën `pg_cron` çdo minutë; ndryshimi mbërrin me Realtime, dhe thirrja e aplikacionit çdo 30 sekonda nuk bën asgjë.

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
Rregulla: vetëm për kërkesa të hapura dhe vetëm për barnatoret brenda rrezes. Një përgjigje për barnatore (rishkrimi lejohet). "E kemi" vendos edhe 1 copë në stok nëse ishte 0, që pacienti të mund ta rezervojë. "Nuk e kemi" e heq atë copë vetëm kur e njëjta kërkesë kishte marrë "E kemi", copa nuk po mbahet për askënd, stoku nuk është ndryshuar me dorë dhe barnatorja nuk i ka thënë "E kemi" një kërkese tjetër të hapur për të njëjtin bar. Kur copa hiqet, rezervimet `pending` për të (nga pacientë që nuk kishin pyetur) bëhen `rejected` dhe pacienti merr arsyen. Kur të gjitha barnatoret e verifikuara që e morën kërkesën thonë "Nuk e kemi", pacienti merr një herë njoftimin "Asnjëra s'e ka"; kërkesa mbetet e hapur.

**`closeRequest(requestId)`** · MVP 4
Merr: kërkesën. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm pacienti i vet, vetëm nga e hapur; pas mbylljes barnatoret nuk e shohin më. Mbyllet edhe vetë: kur pacienti e rezervon barin, ose pas 24 orëve (`REQUEST_MS`), me njoftim.

**`listPatientRequests(patientId)`** · MVP 4, 8
Merr: pacientin. Kthen: kërkesat e hapura me barin dhe `haveIt`, barnatoret që thanë "E kemi".

**`listPharmacyRequests(pharmacyId)`** · MVP 10
Merr: barnatoren. Kthen: kërkesat e hapura brenda rrezes: bari, emri i shkurtër i pacientit, distanca, `myAnswer` (ose `null`), `inStock` te ajo barnatore dhe `othersHave` (sa të tjera thanë "E kemi").
Rregulla: Realtime, që kërkesa e re shfaqet menjëherë.

## Numrat për shenjat dhe panelet

**`getPatientSummary(patientId)`** · MVP 8
Kthen: `activeReservations` (`pending` + `confirmed`), `readyReservations` (`confirmed`), `replies` (përgjigjet "E kemi" te kërkesat e hapura). Mjafton një thirrje e lehtë, jo lista e plotë.

**`getPharmacySummary(pharmacyId)`** · MVP 10, 11, 12
Kthen: `newRequests` (kërkesa të hapura pa përgjigje nga ajo), `toConfirm` (rezervime `pending`), `outOfStock` (barna të stokut të vet me 0 copë).

## Stoku

**`getStock(pharmacyId, query?)`** · MVP 12
Merr: barnatoren dhe, nëse do, tekst kërkimi. Kthen: pa tekst, stokun e barnatores (barnat që i ka shtuar, edhe kur kanë mbaruar, dhe ato që pacientët po ia kërkojnë tani); me tekst, deri në 50 barna nga i gjithë katalogu, që të shtohet një bar i ri. Çdo rresht ka `qty` (në raft), `held` (e mbajtur për rezervime `confirmed`) dhe `demand` (kërkesa të hapura për atë bar).
Rregulla: vetëm barnatorja e vet. Bari që nuk është shtuar ende del vetëm te kërkimi, me `qty` 0. Rezervimi i një pacienti nuk e shton barin në stok.

**`setStock(pharmacyId, medId, qty)`** · MVP 12
Merr: barnatoren, barin, sasinë e re. Kthen: sasinë që u ruajt.
Rregulla: numër i plotë ≥ 0. **Stoku nuk zbret kurrë poshtë copave të mbajtura:** ruhet `max(held, qty)`. Çdo ndryshim shkruan te historiku i stokut (para, pas, kush, kur); nëse sasia nuk ndryshon, nuk shkruhet asgjë. Aplikacioni dërgon edhe `by` (emri i farmacistit) vetëm sepse demo nuk ka sesion; me Supabase hiqet nga hyrja dhe vjen nga `auth.uid()`.

**`listStockHistory(pharmacyId, medId?)`** · MVP 12
Merr: barnatoren (nga sesioni) dhe, nëse do, një bar. Kthen: ndryshimet e stokut, më të rejat të parat: `medicine`, `before`, `after`, `reason` (`manual` = barnatorja e ndryshoi, `handover` = një dorëzim mori 1 copë, `request` = përgjigja "E kemi" vuri 1 copë), `by` (kush ose çfarë e shkaktoi) dhe `at`.
Rregulla: vetëm barnatorja e vet. Historiku nuk ndryshohet e nuk fshihet (në databazë: tabelë që vetëm shtohet, `inventory_movements` te ROADMAP.md). Shkruhet nga i njëjti transaksion që e ndryshon stokun: `setStock`, `handOverReservation` dhe `answerRequest`. Rezervimi që skadon ose anulohet nuk e ndryshon stokun, prandaj nuk shkruan rresht.

## Mjekët dhe terminet

**`listDoctors()`** · MVP 6
Merr: asgjë. Kthen: mjekët me specializim, klinikë, adresë, çmim, vlerësim, distancë dhe `nextFree` (fillimi i orës së parë të lirë brenda 7 ditëve, ose `null`), më i afërti i pari.
Rregulla: vetëm mjekët e verifikuar nga admini (MVP 14); një mjek `pending` ose `rejected` nuk shfaqet.

**`getDoctor(id)`** · MVP 6
Merr: id. Kthen: mjekun ose `null`. Mjeku ka edhe `photo` = `{ id, url }` kur ka vendosur fotografi (edhe te `listDoctors` dhe `listPatientAppointments`), dhe vetëm për vete `photoConsentAt`. `url` është lidhje e përkohshme, `id` mbetet e njëjta sa kohë fotografia nuk ndryshon. Pa `photo` shfaqen shkronjat e para të emrit.

**`listFreeSlots(doctorId, dayStart)`** · MVP 7, 13
Merr: mjekun dhe fillimin e ditës (mesnata vendore). Kthen: fillimet e orëve të lira.
Rregulla: orët vijnë nga orari që mjeku e ka caktuar vetë (`getWorkingHours`): ditët e punës, nga-deri për secilën, dhe gjatësia e terminit (15, 20, 30, 45 ose 60 min). Dita pa orar nuk ka orë të lira. Një orë është e lirë vetëm nëse s'ka termin `booked`/`arrived`/`done`/`noshow` në të (i anuluari e liron) dhe fillon më shumë se 15 minuta nga tani.

**`getWorkingHours(doctorId)`** · MVP 13
Merr: mjekun. Kthen: `{ slotMinutes, days }` ose `null`. `days` ka 7 vende (0 = e diel, si `Date.getDay()`); secili është `{ from, to }` në minuta pas mesnatës (09:00 = 540) ose `null` kur mjeku nuk punon atë ditë. Mjeku i ri fillon me të hënën–të shtunën 09:00–16:00, termine 30 min.
Rregulla: e lexon kushdo që e sheh profilin e mjekut; orët e lira e përdorin vetë.

**`setWorkingHours(doctorId, hours)`** · MVP 13
Merr: mjekun (nga sesioni) dhe `hours` në formën e mësipërme. Kthen: `{ ok: true, outsideHours }` ose `{ ok: false, reason }` me `'invalid'` ose `'not-found'`.
Rregulla: vetëm mjeku i vet. E vlefshme: gjatësia është një nga 15/20/30/45/60, çdo ditë pune fillon para se të mbarojë, në hapa 5 minutash, dhe nxë të paktën një termin. **Terminet që janë caktuar tashmë nuk preken**, edhe nëse bien jashtë orarit të ri; `outsideHours` tregon sa terminet e ardhshme (`booked`/`arrived`) janë jashtë orarit, që mjeku t'i trajtojë vetë. Çdo termin ruan gjatësinë e vet kur caktohet, kështu që ndryshimi i gjatësisë nuk e prish të vjetrin. Një orë është e lirë vetëm nëse nuk përputhet me asnjë termin tjetër (jo vetëm fillim i njëjtë).

**`bookAppointment(input)`** · MVP 7
Merr: `doctorId`, `start`, `reason` (deri 120 shenja) dhe, kur vjen dikush tjetër, `forName` (1–120 shenja), plus pacienti nga sesioni. Kthen: `{ ok: true, appointment }` ose `{ ok: false, reason: 'slot-taken' }`.
Rregulla: **një orar nuk rezervohet dy herë, as me dy kërkesa njëkohësh**: e garanton databaza (exclusion constraint me `tstzrange` + `btree_gist`), jo vetëm aplikacioni. Orari duhet të jetë i lirë sipas `listFreeSlots`; përndryshe kthen `'slot-taken'`, edhe kur ora është jashtë orarit të mjekut. Një pacient ka deri në 5 termine të ardhshme dhe cakton deri në 10 në orë, edhe nëse i anulon; pastaj `'limit-reached'`. Me `forName`, `patientName` te termini është ai që vjen, dhe `bookedBy` është emri i llogarisë; pa të, `bookedBy` mungon. Emri bosh ose tepër i gjatë është gabim.

**`rescheduleAppointment(id, start)`** · issue #26
Merr: id dhe orën e re. Kthen: `{ ok: true, appointment }` ose `{ ok: false, reason }` me `'slot-taken'` ose `'not-allowed'`.
Rregulla: vetëm pacienti i vet, vetëm nga `booked`, deri 2 orë para fillimit (`RESCHEDULE_NOTICE_MS`). Ora e re duhet të jetë e lirë sipas `listFreeSlots` të të njëjtit mjek. Ndryshohet i njëjti termin në një transaksion: nëse ora e re është zënë, e vjetra mbetet. Deri në 10 zhvendosje në orë për pacient; pastaj hidhet `limit-reached`. Provat që s'e zhvendosin terminin nuk numërohen, dhe anulimi lejohet gjithmonë.

**`cancelAppointment(id)`** · MVP 7
Merr: id. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm pacienti i vet, vetëm nga `booked`. Orari lirohet.

**`cancelAppointmentByDoctor(id, reason)`** · issue #27
Merr: id dhe arsyen, 1–120 shenja. Kthen: `'ok'` ose `'not-allowed'`; arsyeja e pavlefshme është gabim.
Rregulla: vetëm mjeku i vet, vetëm nga `booked` dhe para se të nisë termini. Orari lirohet dhe pacienti e merr arsyen: në njoftim dhe te termini i anuluar. Arsyeja fshihet bashkë me llogarinë e pacientit.

**`joinWaitlist(doctorId)`, `leaveWaitlist(doctorId)`, `isOnWaitlist(doctorId)`, `countWaitlist(doctorId)`** · issue #25
Merr: mjekun, plus pacienti nga sesioni. Kthen: `'ok'` ose `'not-allowed'` për dy të parat, pastaj po/jo dhe numrin.
Rregulla: në listë hyn vetëm pacienti dhe vetëm te mjeku i verifikuar, një herë për mjek. Hyrja vlen 30 ditë; hyrja e dytë e zgjat. Kur lirohet një orë që mund të caktohet (anulim nga cilado palë, zhvendosje ose fshirje llogarie), njoftohen të gjithë në listë, një herë për orë, përveç pacientit që e liroi. Orën e merr ai që e cakton i pari, dhe caktimi e heq nga lista. Lista njoftohet edhe kur mjeku s'kishte asnjë orë të lirë në 7 ditët që tregon aplikacioni dhe tani ka: orar i ri, kohë e mbyllur që hiqet, ose një ditë e re. Këtë e kontrollon një punë çdo 5 minuta, nga ora 8:00 deri në 20:59, një herë për çdo hapje. Ora që e anulon vetë mjeku nuk ofrohet. Mjeku sheh vetëm numrin, jo emrat.

**`setAppointmentStatus(id, status)`** · MVP 13
Merr: id dhe `'arrived'`, `'noshow'` ose `'done'`. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm mjeku i vet. `booked` → `arrived` ose `noshow`; `arrived` → `done`; `noshow` → `arrived` vetëm ditën e vizitës, për pacientin që vonohet. Asnjë kalim tjetër.

**`listDoctorAppointments(doctorId, from, to)`** · MVP 13
Merr: mjekun (nga sesioni) dhe intervalin [`from`, `to`). Kthen: terminet, më të hershmit të parët, pa të anuluarat.
Rregulla: mjeku sheh vetëm terminet e veta. Emri i pacientit dhe arsyeja shfaqen vetëm te mjeku i atij termini. Mjeku i pezulluar merr listë bosh derisa admini ta rikthejë.

**`listEarlierVisits(appointmentId)`** · MVP 13
Merr: id e një termini. Kthen: vizitat `done` të të njëjtit person te i njëjti mjek, në vitin para atij termini, më të rejat të parat.
Rregulla: vetëm mjeku i atij termini, sa kohë profili është i miratuar; të tjerët marrin listë bosh. ID-ja e llogarisë nuk i jepet mjekut. Një llogari mund të caktojë për disa persona, prandaj vizitat e saj dhe të secilit person nuk përzihen: personi tjetër gjendet me emër, pa dalluar shkronjat e mëdha. Emri i shkruar ndryshe tregon më pak, kurrë vizitat e dikujt tjetër.

**`listPatientAppointments(patientId)`** · MVP 7, 8
Merr: pacientin. Kthen: terminet e tij me mjekun, më të hershmit të parët. I anuluari ka `cancelledBy` (`patient`, `doctor`, `profile` kur mjeku u pezullua ose u largua; mungon kur nuk dihet) dhe, kur e anuloi mjeku, `cancelReason`. Te “Të miat” qëndron derisa të kalojë dita, pastaj te historiku.

## Llogaria

**`signIn({ email, password, role? })`** · MVP 1
Merr: email, fjalëkalim dhe, nëse jepet, rolin e zgjedhur te ekrani i parë. Kthen: `{ ok: true, user }` (`id`, `role`, `name`, `email`, `linkedId`) ose `{ ok: false, reason: 'invalid' }`.
Rregulla: Supabase Auth me email + fjalëkalim. Mesazhi është i njëjtë për email të gabuar dhe fjalëkalim të gabuar. Nëse jepet `role`, roli i profilit duhet të përputhet, përndryshe `invalid`. `linkedId` është barnatorja ose mjeku që llogaria e menaxhon. Barnatoret dhe mjekët e paverifikuar hyjnë, por profili shfaqet "Në verifikim" (MVP 9), ose "Refuzuar" me arsyen. Rolet: `patient`, `pharmacy`, `doctor`, `admin`.

**`register({ name, email, password })`** · MVP 1 (pacienti); 9 më vonë
Merr: emrin, email-in, fjalëkalimin. Kthen: `{ ok: true, user }` ose `{ ok: false, reason }` me `'missing-name'`, `'invalid-email'`, `'weak-password'` (nën 6 shenja, `MIN_PASSWORD_LENGTH`) ose `'email-taken'`.
Rregulla: email-i është unik, pa dallim shkronjash. Krijon profilin me rolin `patient`. Regjistrimi i barnatores dhe i mjekut, me licencën, është te seksioni "Regjistrimi me licencë dhe admini". Kujdes: email-i i integruar i Supabase dërgon vetëm 2 në orë (shih seksionin 2 të PROPOZIMI-001).

**`requestPasswordReset(email)`** · MVP 1 ("Kam harruar fjalëkalimin")
Merr: email-in. Kthen: `{ ok: true }` ose `{ ok: false, reason: 'invalid-email' }` kur email-i nuk ka formën e duhur.
Rregulla: kthen `ok` për çdo email me formë të saktë, qoftë me llogari ose pa, që askush të mos zbulojë kush ka llogari. Supabase dërgon një lidhje (`resetPasswordForEmail`) që hapet te aplikacioni dhe lejon fjalëkalimin e ri. Kujdes me kufirin prej 2 email-esh në orë të dërguesit të integruar (seksioni 2 i PROPOZIMI-001). Demo: nuk dërgohet asgjë.

**`signOut()`** · MVP 1
Merr: asgjë. Kthen: asgjë. Mbyll sesionin.

**`getDemoAccount(role)`** · vetëm demo
Kthen llogarinë test të një roli (emri, email-i, fjalëkalimi) për butonin "Plotëso llogarinë test". Nuk ka nevojë për backend: del kur të bëhet login-i i vërtetë.

## Regjistrimi me licencë dhe admini

Barnatoret dhe mjekët regjistrohen me licencë; profili i tyre mbetet **"Në verifikim"** (`pending`) dhe nuk shfaqet te pacientët derisa admini ta miratojë (MVP 9, 14). Profili ka një nga tri gjendjet: `pending`, `verified`, `rejected` (`VerificationStatus`). Admini është roli i katërt (`admin`); llogaria e tij krijohet nga ekipi, jo nga regjistrimi.

**`registerPharmacy(input)`** · MVP 9
Merr: `responsible` (farmacisti përgjegjës, personi që hyn), `email`, `password`, `pharmacyName`, `address`, `phone`, `licenseNumber`, `licenseFile`. Kthen: `{ ok: true, user }` (me `linkedId` = barnatorja e re) ose `{ ok: false, reason }` me `'missing-name'`, `'invalid-email'`, `'weak-password'`, `'email-taken'`, `'missing-details'` (emri ose adresa bosh) ose `'missing-license'` (numri ose skedari mungon).
Rregulla: në një transaksion krijon llogarinë, profilin e barnatores (`pending`) dhe rreshtin e licencës (numri, skedari, kush e dorëzoi, kur). Personi hyn menjëherë, por profili nuk del te kërkimi, te kujdestaret, as te kërkesat "Po kërkoj" derisa të miratohet. Admini njoftohet (shih njoftimet).

**`registerDoctor(input)`** · MVP 9
Merr: `name`, `email`, `password`, `specialty`, `clinic`, `address`, `phone`, `price` (opsionale, 20 € nëse mungon), `licenseNumber`, `licenseFile`. Kthen: si `registerPharmacy`.
Rregulla: njësoj; mjeku nuk del te `listDoctors` derisa të miratohet.

**`attachLicense(kind)`** · MVP 9, vetëm demo
Merr: `'pharmacy'` ose `'doctor'`. Kthen: `{ fileName }`. Demo: nuk ngarkon asgjë, kthen një emër skedari sikur personi të kishte zgjedhur foto. Me Supabase: ngarkon skedarin e zgjedhur në një bucket Storage **privat** dhe kthen rrugën e tij; vetëm admini dhe pronari e lexojnë.

**`listVerifications(status?)`** · MVP 14
Merr: `'pending'` (parazgjedhje), `'verified'`, `'rejected'` ose `'suspended'`. Kthen: regjistrimet (`kind`, `id`, emri, adresa ose specializimi, numri i licencës, skedari, përgjegjësi, kur u dorëzua, kur u vendos, arsyeja e refuzimit, dhe `suspendedBefore` = `{ name, reason, at }` kur licenca me të njëjtin numër është pezulluar te një profil tjetër, dhe `refusedBefore` = `{ reason, at }` kur licenca në pritje është ridërguar pas një refuzimi). Në pritje: më të vjetrat të parat. Të vendosura: vendimi i fundit i pari.
Rregulla: vetëm admini.

**`getVerification(kind, id)`** · MVP 14
Merr: llojin dhe id. Kthen: një regjistrim ose `null`.

**`approveVerification(kind, id, checks)`** · MVP 14
Merr: llojin, id dhe `checks` = `{ registry, address }`: admini konfirmon që licenca përputhet me regjistrin zyrtar (AKPPM për barnatoret, Oda e Mjekëve për mjekët) dhe që adresa u kontrollua. Kthen: `'ok'`, `'not-allowed'`, `'needs-location'`, `'needs-license'` ose `'license-changed'`.
Rregulla: vetëm admini, vetëm nga `pending`, dhe të dy kontrollet duhet të jenë `true`. Vendndodhja në hartë duhet të jetë konfirmuar më parë me `setProfileLocation`; ndryshe kthen `'needs-location'` dhe nuk ndryshon asgjë. Kështu asnjë ofrues nuk del publik me qendrën e qytetit si vendndodhje. Skedari i licencës duhet të jetë ngarkuar; ndryshe kthen `'needs-license'`. Miratimi vlen vetëm për skedarin që `getLicenseFile` ia dha adminit i pari: nëse pronari e ka ndërruar ndërkohë, edhe kur ekrani e ka lexuar vetë të riun, ose skedari nuk u hap fare, kthen `'license-changed'`, asgjë nuk ndryshon dhe admini e hap kërkesën përsëri. Profili bëhet `verified` dhe `decidedAt = tani`. Pronari njoftohet. `getVerification` dhe `listVerifications` kthejnë `locationConfirmed` dhe pikën (`latitude`, `longitude`): të konfirmuarën, ose atë të dërguar gjatë regjistrimit si sugjerim.

**`rejectVerification(kind, id, reason)`** · MVP 14
Merr: llojin, id dhe arsyen (e detyrueshme). Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm admini, vetëm nga `pending`. Profili bëhet `rejected`; arsyen e sheh pronari te profili i vet. Pronari njoftohet.

**`suspendProvider(kind, id, reason)`**
Merr: llojin, id dhe arsyen (e detyrueshme, deri 500 shenja). Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm admini, vetëm nga `verified`. Profili bëhet `suspended` dhe nuk shfaqet, nuk rezervohet dhe nuk caktohet më. Rezervimet `pending`/`confirmed` dhe terminet e ardhshme anulohen dhe pacientët njoftohen, pa arsyen. Pronari hyn ende dhe e sheh arsyen (`license.note`). Shënohet te `audit_logs`. Pacientët nuk pezullohen: admini nuk ka listë pacientësh.

**`restoreProvider(kind, id)`**
Merr: llojin dhe id. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: vetëm admini, vetëm nga `suspended`. Profili bëhet përsëri `verified`; çka u anulua mbetet e anuluar. Pronari njoftohet.

**`getAdminSummary()`** · MVP 14
Kthen: `pendingPharmacies`, `pendingDoctors`, `activePharmacies`, `activeDoctors`, `openRequests`, `medicines`. Numra të thjeshtë, pa të dhëna pacientësh.

## Katalogu i barnave (admini)

**`addMedicine(input)`** · MVP 15
Merr: `name`, `strength`, `form`, `rx`, `aliases`. Kthen: `{ ok: true, medicine }` ose `{ ok: false, reason }` me `'missing-name'` ose `'duplicate'`.
Rregulla: vetëm admini. E njëjta ndërthurje emër + doza, pa dallim shkronjash, hapësirash e pikash ("Augmentin 1 g" = "augmentin 1g"), nuk futet dy herë: katalogu është i përbashkët, që emri të shkruhet njësoj kudo. Për kërkimin në databazë: unique mbi emrin dhe dozën e normalizuar.

**`updateMedicine(id, input)`** · MVP 15
Merr: id dhe fushat e reja. Kthen: si `addMedicine`, plus `'not-found'`.

**`removeMedicine(id)`** · MVP 15
Merr: id. Kthen: `'ok'`, `'not-found'` ose `'in-use'`.
Rregulla: vetëm admini. Një bar që një rezervim ose kërkesë e përmend, ose që ndonjë barnatore e ka ende në raft, nuk fshihet (`'in-use'`): historiku i pacientëve duhet të mbetet i lexueshëm.

## Njoftimet brenda aplikacionit

MVP 8. Çdo njeri ka listën e vet. Push-i në telefon vjen me backend-in (Expo Push nga një Edge Function); për ta, çdo rresht i listës duhet të dërgohet edhe si push. Njoftimi shkruhet në të njëjtin transaksion me ngjarjen që e shkakton.

**Kush është marrësi (`recipientId`):** për pacientin dhe adminin, id e llogarisë; për barnatoren dhe mjekun, id e barnatores ose e mjekut që llogaria menaxhon (`linkedId`). Me Supabase është thjesht `auth.uid()` (ose pronari i profilit) dhe argumenti zhduket nga funksionet; `recipientOf(user)` e merr nga llogaria vetëm për demon.

**`listNotifications(recipientId)`** · MVP 8
Merr: marrësin (nga sesioni). Kthen: njoftimet e tij, më të rejat të parat: `id`, `kind` (`reservation`, `request`, `appointment`, `verification`, `info`), `title`, `body`, `at`, `read`, `route` (ekrani ku të çon).
Rregulla: vetëm i zoti i sheh. RLS: `recipient_id = auth.uid()` ose pronari i profilit.

**`getUnreadCount(recipientId)`** · MVP 8
Kthen: sa janë pa lexuar, për pikën te zilja. Një thirrje e lehtë.

**`markNotificationRead(id)`** · MVP 8
Kthen: `'ok'` ose `'not-allowed'`. Vetëm i zoti e shënon të lexuar.

**`markAllNotificationsRead(recipientId)`** · MVP 8
Shënon të gjitha të lexuara. Kthen asgjë.

**`recipientOf(user)`** · vetëm demo
Kthen marrësin e një llogarie (shih më sipër). Del kur të bëhet login-i i vërtetë.

**Cilat ngjarje shkruajnë njoftim** (demo sot; me Supabase trigger-at ose funksionet SQL që i bëjnë ndryshimet):

| Ngjarja | Marrësi | Teksti |
|---|---|---|
| `reserve` | barnatorja | "Rezervim i ri" |
| `confirmReservation` | pacienti | "Rezervimi u konfirmua", me kodin dhe orën deri kur merret |
| `rejectReservation` | pacienti | "Rezervimi u refuzua" |
| `cancelReservation` | pala tjetër (barnatorja ose pacienti) | "Rezervimi u anulua" |
| `handOverReservation` | pacienti | "Bari u dorëzua" |
| `expireReservations` | pacienti dhe barnatorja | "Rezervimi skadoi" |
| `broadcastRequest` | çdo barnatore e verifikuar afër | "Kërkesë e re" |
| `answerRequest` "E kemi" (herën e parë) | pacienti | "E kemi!" |
| `bookAppointment` | mjeku dhe pacienti | "Termin i ri" / "Termini u caktua" |
| `rescheduleAppointment` | mjeku | "Termini u zhvendos", me orën e vjetër dhe të re |
| `cancelAppointment` | mjeku | "Termini u anulua" |
| `cancelAppointmentByDoctor` | pacienti | "Mjeku e anuloi terminin", me orën dhe arsyen; hap mjekun për të zgjedhur orë tjetër |
| lirohet një orë | të gjithë në listën e pritjes së mjekut, përveç atij që e liroi | "U lirua një orë", me ditën dhe orën |
| mjeku hap orë pasi s'kishte asnjë | të gjithë në listën e pritjes së mjekut | "Ka orë të lira", me orën e parë; së paku 6 orë pas njoftimit të fundit për atë mjek |
| `registerPharmacy` / `registerDoctor` | admini | "Verifikim i ri" |
| `resubmitLicense` | admini | "Verifikim i ri", me emrin e profilit |
| `approveVerification` / `rejectVerification` | pronari i profilit | "Profili u miratua" / "Verifikimi u refuzua", me arsyen |
| `suspendProvider` | pronari i profilit dhe pacientët me rezervim ose termin | "Profili u pezullua", me arsyen / "Rezervimi u anulua" ose "Termini u anulua" |
| `restoreProvider` | pronari i profilit | "Profili u rikthye" |
| `removeDoctorPhoto` nga admini | mjeku | "Fotografia u hoq" |

## Vendndodhja

Sot aplikacioni e llogarit vetë distancën. Kërkon lejen e lokacionit (`expo-location`, vetëm kur aplikacioni është i hapur), merr pozitën e telefonit dhe e krahason me koordinatat demo të çdo barnatoreje e mjeku (`src/data/geo.ts`, me formulën haversine te `src/lib/location.ts`). Nëse pacienti nuk e lejon, listat maten nga qendra e Mitrovicës dhe ekrani e thotë këtë.

Me backend-in kjo kalon te serveri:

- **Barnatoret dhe mjekët kanë koordinata në databazë.** Një kolonë `location geography(Point, 4326)` (PostGIS) te barnatoret dhe te mjekët, me indeks GiST. Koordinatat vendosen kur barnatorja ose mjeku regjistrohet (adresa e verifikuar nga admini).
- **`nearby_pharmacies(lat, lng, medicine_id?, radius_km?)`** kthen barnatoret e verifikuara me `distance_km` të llogaritur me `ST_Distance` dhe të renditura sipas tij, me `qty` të lirë nëse jepet `medicine_id`. Njëlloj për mjekët (`nearby_doctors`). Kjo zëvendëson `pharmaciesWithMedicine`, `listOnDutyPharmacies` dhe `listDoctors` në pjesën e distancës dhe të renditjes.
- **Aplikacioni dërgon pozitën si parametra** (`lat`, `lng`) dhe nuk e ruan te serveri. `km` te `Pharmacy` dhe `Doctor` bëhet `distanceKm`, e llogaritur nga ajo thirrje. Atëherë `distanceKm`, `sortByDistance` dhe `src/data/geo.ts` fshihen.
- **Hartën** e ushqen e njëjta thirrje: kthen edhe `latitude` e `longitude` të barnatores, që aplikacioni i vendos si shënjues (`react-native-maps`).
- Rrezja e "Po kërkoj këtë bar" (5 km) llogaritet po me `ST_DWithin` nga pozita e pacientit në çastin e kërkesës.

## Ndihmëset dhe lajmet (pa backend)

Këto janë te `api.ts` që ekranet të importojnë nga një vend, por nuk lexojnë asnjë të dhënë nga databaza:

- **`HOLD_MS`**: 2 orë, më së shumti sa mbahet një rezervim i konfirmuar. Duhet të përputhet me backend-in.
- **`SLOT_OPTIONS`**: gjatësitë e terminit që mjeku mund t'i zgjedhë (15, 20, 30, 45, 60 minuta). Duhet të përputhet me kontrollin në `setWorkingHours`.
- **`startOfDay(t?)`**: mesnata vendore e një ore.
- **`isOpenReservation(r)`**: `pending` ose `confirmed`.
- **`ROLE_LABEL`**, **`looksLikeEmail(text)`**, **`MIN_PASSWORD_LENGTH`**: emrat e roleve dhe kontrolli i formës së fjalëkalimit e email-it.
- **`onDataChange(listener)`**: njofton aplikacionin kur të dhënat mund të kenë ndryshuar (MVP 8). Me Supabase: Realtime + një thirrje pas çdo ndryshimi.
- **`NEWS_SOURCES`**, **`SCOPE_LABEL`**, **`useNews()`**: lajmet lexohen drejtpërdrejt nga RSS-i i burimeve (`src/data/news.ts`). Nuk janë pjesë e MVP-së së backend-it; më vonë mund t'i marrë një Edge Function.

## Pyetje për Hatën

1. Distanca: sot e llogarit aplikacioni (shih "Vendndodhja"). Propozimi ynë është që backend-i ta kthejë nga pozita e pacientit (`nearby_pharmacies()`). A e pranon Hata?

   **Përgjigje (propozim, për rishikim nga Hata):** PostGIS e llogarit distancën në server. `nearby_pharmacies` dhe listat përdorin koordinatat e kërkimit ose qendrën e Mitrovicës kur mungojnë. Ofruesi pa koordinata të konfirmuara matet nga qendra dhe s’ka shënjues në hartë.

2. Kodi i marrjes: e kontrollon serveri te `handOverReservation`, apo mjafton që barnatorja ta gjejë rezervimin me kodin nga lista e saj?

   **Përgjigje (propozim, për rishikim nga Hata):** `find_reservation_by_code` kërkon kodin te rezervimet e konfirmuara dhe të paskaduara të barnatores së kyçur. `hand_over_reservation(p_id, p_code)` e kërkon kodin dhe e kontrollon gjithmonë: pa kod, me kod bosh ose të gabuar kthen `'not-allowed'`. Serveri kontrollon edhe barnatoren, statusin, afatin dhe stokun. **Vendosur (17 dhjetor 2026):** lista e barnatores nuk i kthen më kodet, dhe ekrani përdor `find_reservation_by_code`. Kështu dorëzimi provon që pacienti e tregoi kodin.

3. "E kemi" që vendos stok 1: e mbajmë edhe në backend, apo barnatorja e përditëson stokun vetë?

   **Përgjigje (propozim, për rishikim nga Hata):** Po. `answer_request` e ngre stokun fizik nga 0 në 1 për përgjigjen `has` dhe shton një hyrje `request` në historik, në të njëjtin transaksion. Stoku pozitiv mbetet siç është.

## Funksionet e shtuara

**`setDataLocation(coords)`**
Merr: koordinatat ose `null`. Kthen: asgjë.
Rregulla: Rifreskon listat me origjinën e re. Pa koordinata përdoret qendra e Mitrovicës.

**`listPharmacyAvailability(pharmacyId)`**
Merr: id e barnatores. Kthen: barnat me `qty` të lirë dhe `updatedAt` kur ka.
Rregulla: Vetëm barnatore aktive dhe të verifikuara. Copat e mbajtura zbriten.

**`adjustStock(pharmacyId, medId, delta, by?)`**
Merr: barnatoren, barin dhe një ndryshim të plotë me shenjë. Kthen: sasinë e ruajtur.
Rregulla: Ndryshimi zbatohet mbi stokun aktual. Sasia s’bie nën copat e mbajtura. Në Supabase emri vjen nga sesioni.

**`setOnDuty(pharmacyId, onDuty)`**
Merr: barnatoren dhe gjendjen e kujdestarisë. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Vetëm farmacisti pronar i barnatores aktive.

**`updatePharmacyContact(pharmacyId, contact)`**
Merr: barnatoren, telefonin dhe orarin. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Vetëm farmacisti pronar. Telefoni deri 40 shenja dhe orari deri 120.

**`findReservationByCode(pharmacyId, code)`**
Merr: barnatoren dhe kodin 4-shifror. Kthen: rezervimin ose `null`.
Rregulla: Vetëm barnatorja pronare dhe e verifikuar, për rezervim të konfirmuar që ende s’ka skaduar. Pas 10 kodeve të gabuara në 15 minuta hedh `DataError('too-many-attempts')`.

**`pickupQrPayload(reservation)`**
Merr: `id` dhe `pickupToken`. Kthen: tekstin `mjeku:pickup:<id>:<pickupToken>`, ose `null` kur mungon.
Rregulla: `pickupToken` e merr vetëm pacienti, pas konfirmimit. QR-ja nuk e mban kodin 4-shifror, sepse serveri s’do ta dallonte skanimin nga shkrimi dhe kufiri i provave do të anashkalohej.

**`parsePickupQr(text)`**
Merr: tekstin e skanuar. Kthen: `{ id, code }` ose `null`.
Rregulla: Kontrollon formatin. `code` është çelësi i gjatë i QR-së: dërgoje te `handOverReservation(id, code)`, jo te `findReservationByCode`. Dorëzimin e autorizon serveri.

**`findMedicineByBarcode(barcode)`**
Merr: barkodin si tekst. Kthen: barin përkatës ose `null`.
Rregulla: Kërkim i saktë me 8–14 shifra.

**`addMedicineBarcode(medicineId, barcode)`**
Merr: barin dhe barkodin. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Vetëm admini. Barkodi ka 8–14 shifra dhe i përket vetëm një bari.

**`listFavorites()`**
Merr: asgjë. Kthen: të preferuarat, më të rejat të parat.
Rregulla: Llogaria sheh listën e vet. Mysafiri i mban përkohësisht në kujtesë.

**`setFavorite(kind, targetId, on)`**
Merr: llojin (`medicine`, `pharmacy`, `doctor`), id dhe gjendjen. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Për shtim, bari duhet të ekzistojë dhe ofruesi të jetë aktiv e i verifikuar.

**`listRecentSearches()`**
Merr: asgjë. Kthen: deri 10 kërkime, më të rejat të parat.
Rregulla: Llogaria sheh listën e vet. Mysafiri i mban në kujtesë.

**`addRecentSearch(query)`**
Merr: tekstin e kërkimit. Kthen: `'ok'` ose `'not-allowed'` për tekst bosh.
Rregulla: Deri 160 shenja. Një kërkim i përsëritur kalon në krye dhe mban vetëm një vend.

**`clearRecentSearches()`**
Merr: asgjë. Kthen: asgjë.
Rregulla: Zbraz listën e llogarisë ose të mysafirit.

**`addTimeOff(doctorId, start, end, note?)`**
Merr: mjekun, intervalin në milisekonda dhe shënimin opsional. Kthen: `{ ok: true, id }` ose `{ ok: false, reason }`.
Rregulla: Vetëm mjeku i vet. Një bllokim që prek termine aktive kthen `has-appointments`. Bllokimi heq orët përkatëse nga orët e lira.

**`removeTimeOff(id)`**
Merr: id e bllokimit. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Vetëm mjeku i vet. Orët rishfaqen kur i lejon orari dhe s’ka termin tjetër.

**`listTimeOff(doctorId, from, to)`**
Merr: mjekun dhe intervalin. Kthen: bllokimet që prekin intervalin.
Rregulla: Vetëm mjeku i vet.

**`registerPushToken(token, platform)`**
Merr: token-in dhe `ios`, `android` ose `web`. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Kërkon sesion dhe mban deri 10 token-ët më të rinj për llogari. Njoftimet e reja u dërgohen vetëm token-ëve të Expo-s (`ExponentPushToken[…]`) në `ios` dhe `android`.

**`unregisterPushToken(token)`**
Merr: token-in e pajisjes. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Vepron për llogarinë e kyçur.

**`deleteAccount()`**
Merr: asgjë. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Llogaria fshin veten dhe sesioni mbyllet. Skedarët e licencës hiqen manualisht. Historiku i stokut ruan emrin e farmacistit. Kur profili është i pezulluar, numri i licencës, emri i profilit, data dhe arsyeja ruhen 2 vjet, vetëm për adminin: ai i sheh kur dikush regjistrohet me të njëjtën licencë.

**`updatePassword(newPassword)`**
Merr: fjalëkalimin e ri. Kthen: `'ok'`, `'weak-password'` ose `'not-allowed'`.
Rregulla: Kërkon sesion, përfshi sesionin e rikuperimit. Minimumi i aplikacionit është 6 shenja.

**`uploadLicense(file)`**
Merr: emrin, tipin MIME dhe përmbajtjen. Kthen: `'ok'`, `'invalid-file'` ose `'not-allowed'`.
Rregulla: JPEG, PNG ose PDF, deri në 5 MiB. Lidh skedarin privat me licencën në pritje. I refuzuari përdor `resubmitLicense`.

**`resubmitLicense(number, file)`**
Merr: numrin e licencës (1 deri 100 shenja) dhe skedarin, si te `uploadLicense`. Kthen: `'ok'`, `'invalid-number'`, `'invalid-file'` ose `'not-allowed'`.
Rregulla: vetëm barnatorja ose mjeku i kyçur, dhe vetëm kur profili është `rejected`. Numri dhe skedari ndryshojnë bashkë, profili kthehet në `pending` dhe hyn në fund të radhës. Admini njoftohet. I pezulluari nuk e përdor dot. Skedari që u refuzua nuk pranohet përsëri. `'not-allowed'` vjen edhe kur licenca është dërguar tashmë (p.sh. prekja e dytë, ose përgjigjja e parë humbi): ngarkoje profilin përsëri para se të tregosh gabim.

**`setDoctorPhoto(photo, consent)`**
Merr: fotografinë e vogël katrore (`data`, `uri`; e përgatit `pickPhoto`) dhe pëlqimin. Kthen: `'ok'`, `'needs-consent'`, `'invalid-file'` ose `'not-allowed'`.
Rregulla: vetëm mjeku i miratuar, vetëm për vete. **Pa pëlqim nuk dërgohet asgjë**: serveri e shënon kohën e pëlqimit dhe vetëm atëherë jep vendin ku mund të ngarkohet skedari. JPEG ose PNG, deri në 512 KiB. Para dërgimit, `cleanPhoto` heq vendndodhjen (EXIF) dhe çdo gjë tjetër përveç vetë figurës. E reja zë vendin e së vjetrës, dhe skedari i vjetër fshihet. E shohin pacientët dhe mysafirët, vetëm derisa profili është `verified`.

**`removeDoctorPhoto(doctorId)`**
Merr: mjekun. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: mjeku e heq të vetën, edhe i pezulluar; admini heq një të papërshtatshme dhe mjeku njoftohet. Bashkë me fotografinë hiqet pëlqimi. Të njëjtën gjë bën `deleteAccount`.

**`setProfileLocation(kind, id, lat, lng)`**
Merr: llojin, id e ofruesit dhe koordinatat. Kthen: `'ok'` ose `'not-allowed'`.
Rregulla: Vetëm admini i kyçur. Konfirmon koordinatat dhe shënon veprimin në audit. Duhet thirrur para `approveVerification`.

**`restoreSession()`**
Merr: asgjë. Kthen: profilin e sesionit të ruajtur ose `null`.
Rregulla: Në demo kthen `null`. Në Supabase lexon profilin e sesionit dhe mund të hedhë `DataError`.

**`onSessionChange(listener)`**
Merr: funksion që pranon `User | null`. Kthen: funksion për heqjen e abonimit.
Rregulla: Në Supabase njofton për profilin aktiv ose daljen. Në demo nuk dërgon njoftime.

**`recipientOf(user)`**
Merr: përdoruesin. Kthen: `linkedId` kur ka, përndryshe `id`.
Rregulla: Kështu njoftimet e ofruesve lidhen me barnatoren ose mjekun.

**`DATA_SOURCE`** është `'demo'` ose `'supabase'`. Demo mbetet parazgjedhja.

**`DataError`** përmban një `DataErrorCode`: `limit-reached`, `too-many-attempts`, `code-blocked`, `not-signed-in`, `not-allowed`, `network`, `unknown`, `confirm-email` ose `pharmacy-closed`. Kufiri është 10 rezervime të reja dhe 10 kërkesa të reja për pacient në orë. Ekranet që shkruajnë ende nuk i kapin këto gabime kudo.

### Tipat e kontratës

Tipat e tjerë që eksporton `api.ts` për hyrjet, rezultatet dhe listat janë `Appointment`, `AppointmentStatus`, `BookResult`, `ConfirmResult`, `License`, `MedRequest`, `Medicine`, `DayHours`, `MedicineInput`, `MedicineWrite`, `RemoveMedicineResult`, `SetHoursResult`, `StockMovement`, `StockReason`, `AppNotification`, `NotificationKind`, `VerificationKind`, `WorkingHours`, `Reservation`, `ReservationStatus`, `ActionResult`, `HandOverResult`, `MedicineHit`, `PharmacyAvailability`, `ReserveInput`, `ReservationDetail`, `BroadcastInput`, `PatientRequest`, `PharmacyRequest`, `PatientSummary`, `PharmacySummary`, `StockLine`, `StockMovementDetail`, `DoctorListing`, `AppointmentDetail`, `BookInput`, `Credentials`, `SignInResult`, `RegisterInput`, `RegisterResult`, `RegisterProviderResult`, `RegisterPharmacyInput`, `RegisterDoctorInput`, `PasswordResetResult`, `VerificationItem`, `VerificationChecks`, `AdminSummary`, `PharmacyMedicineAvailability`, `PharmacyContact`, `FavoriteKind`, `Favorite`, `TimeOff`, `AddTimeOffResult`, `PushPlatform`, `UpdatePasswordResult`, `LicenseUpload`, `UploadLicenseResult`, `DataSource`, `Role`, `NewsItem`, `NewsScope`.
