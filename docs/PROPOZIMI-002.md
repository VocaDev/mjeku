# Propozimi 002: plani i plotë deri te Mjeku 1.0

**Statusi:** Hata u përgjigj më 25 dhjetor 2026. Vlen kur bashkohet ky PR.
**Nga:** Genti · **Për:** Hata · **Data:** 25 dhjetor 2026
**Qëllimi:** Mjeku 1.0 i përfunduar brenda janarit 2027: një aplikacion, një backend, një plan.

**Si ta lexosh:** pikat 1–2 janë vendimi, pikat 3–6 janë gjithçka që duhet ndërtuar, pika 7 është radha me pronarët, pika 10 janë vendimet pas përgjigjeve të Hatës.

## 1. Vendimi

1. **Një aplikacion:** Expo, në rrënjën e kësaj repoje. Nga i njëjti kod dalin iOS, Android dhe web.
2. **Një backend:** Supabase, siç u vendos te [Propozimi 001](PROPOZIMI-001.md).
3. **v16 (PR #15) është burimi i funksioneve të reja.** I ndërtojmë në Expo një nga një.
4. **PR #15 mbyllet pa u bashkuar.** Dega mbetet në repo si referencë.

`MJEKU-V16-REVIEW.md` rekomandon pothuajse të njëjtën gjë: `mjeku-v16/` mbetet tani në repo si referencë dhe demo, pastaj bartja bëhet ekran pas ekrani, me një backend dhe një aplikacion. Ndryshimi i vetëm këtu: dosja nuk hyn në `main`, por mbetet në degën e vet.

**Pse Expo dhe jo v16 si bazë**

| | Expo + Supabase | v16 |
|---|---|---|
| Në telefon | ekrane native | faqe web brenda Capacitor-it |
| Qasja në të dhëna | rregulla për çdo rresht në databazë (RLS) | kontrolle në kodin e serverit |
| Terminet | brenda orarit të mjekut, pa mbivendosje | pranon çdo orë të ardhshme të pabllokuar; ndalon vetëm dy termine me të njëjtën orë fillimi |
| Rezervimi i barit | mbahet 2 orë, pastaj skadon | mbahet pa afat |
| Serveri | pa server tonin | server Express që e mirëmbajmë vetë |

v16 është më përpara te raporti i vizitës, QR-ja, lista e pritjes dhe lidhja mes mjekut, pacientit dhe barnatores. Pikërisht këto i marrim.

**Çfarë ndryshon nga Propozimi 001**
- MVP-ja zgjerohet. Propozimi 001 e la "Smart Waitlist" jashtë këtij semestri dhe tha "pa diagnoza në MVP".
- Atje Hata merr backend-in dhe Genti aplikacionin. Këtu secili merr funksione të plota, nga databaza deri te ekrani.

## 2. Kur quhet i përfunduar

Mjeku 1.0 është gati kur plotësohen të gjitha:

1. Çdo funksion te pika 3 punon me Supabase, jo vetëm me të dhëna demo.
2. Çdo ekran ka dizajnin e ri, në dritë dhe në errësirë.
3. Çdo rrjedhë te pika 8 kalon në një iPhone dhe në një Android të vërtetë.
4. CI-ja është e gjelbër dhe nuk ka gabime bllokuese të hapura.
5. Privatësia, kushtet dhe fshirja e llogarisë janë brenda aplikacionit.
6. Aplikacioni instalohet nga të tjerët, jo vetëm nga ne të dy.

Publikimi në App Store dhe Google Play është hap i veçantë, sepse nuk varet vetëm nga kodi (pika 9).

## 3. Funksionet

**Gati** = punon sot në modalitetin demo. **Ekrani** = funksioni i të dhënave ekziston, mungon ekrani. **E re** = mungojnë edhe logjika, edhe ekrani. **Rregullim** = ekziston, por duhet përmirësuar.

### 3.1 Pacienti

| Funksioni | Gjendja | Pronari |
|---|---|---|
| Shfletim pa llogari, hyrja vetëm kur duhet | Gati | – |
| Kërkimi i barit, barnatoret afër, harta, kujdestaret | Gati | – |
| Rezervimi 2-orësh dhe "Po kërkoj këtë bar" | Gati | – |
| Mjekët, terminet, kalendari, lajmet, njoftimet brenda aplikacionit | Gati | – |
| Informacioni i barit, "Të ruajturat", njoftimi kur kthehet në stok | Gati te #11 | – |
| Kërkimet e fundit | Ekrani | Genti |
| Faqja e barnatores: orari, telefoni, udhëzimet, barnat | Ekrani | Genti |
| Mjekët dhe barnatoret e preferuara | Ekrani | Genti |
| "Përditësuar para…" te stoku | Ekrani | Genti |
| QR për marrjen e barit | Ekrani | Genti |
| Kërkimi i barit me barkod | Ekrani | Genti |
| Kujtesat për barnat | E re | Genti |
| Ndryshimi i terminit pa e anuluar vetë | E re | Hata |
| Lista e pritjes kur mjeku s'ka orë | E re | Hata |
| Raporti i vizitës | E re | Hata |
| Barnat e rekomanduara nga mjeku, me rezervim | E re | Hata |

### 3.2 Barnatorja

| Funksioni | Gjendja | Pronari |
|---|---|---|
| Kërkesat, rezervimet, dorëzimi me kod, stoku, historiku | Gati | – |
| Skanimi i QR-së te dorëzimi | Ekrani | Genti |
| Pranimi i mallit me barkod | Ekrani | Genti |
| Ndryshimi ±1 i stokut pa e mbishkruar tjetrin | Ekrani | Genti |
| Ndezja e kujdestarisë, telefoni dhe orari | Ekrani | Genti |
| Skadimi i rezervimit që s'konfirmohet, pas 60 minutash, me njoftim dhe barnatoren tjetër më afër | E re | Hata |

### 3.3 Mjeku

| Funksioni | Gjendja | Pronari |
|---|---|---|
| Dita, java, orari, "Erdhi / Nuk erdhi / Përfundo" | Gati | – |
| Bllokimi i një intervali ose i një dite | Ekrani | Hata |
| Anulimi i terminit nga mjeku, me njoftim për pacientin | E re | Hata |
| Plotësimi i raportit pas vizitës | E re | Hata |
| Zgjedhja e barnave për pacientin | E re | Hata |
| Sa pacientë presin për një orë të lirë | E re | Hata |
| Fotografia e mjekut, me pëlqimin e tij | E re | Genti |

### 3.4 Admini

| Funksioni | Gjendja | Pronari |
|---|---|---|
| Verifikimi, konfirmimi i vendndodhjes, katalogu | Gati | – |
| Shikimi i dokumentit të licencës | E re | Hata |
| Barkodet te katalogu | Ekrani | Genti |
| Koordinatat pranohen vetëm brenda Kosovës, edhe me presje | Rregullim | Genti |
| Pezullimi i një llogarie | E re | Hata |

### 3.5 Llogaria, për të gjitha rolet

| Funksioni | Gjendja | Pronari |
|---|---|---|
| Regjistrimi, hyrja, dalja | Gati | – |
| Konfirmimi i email-it | Ekrani | Hata |
| Fjalëkalimi i ri nga linku në email | Ekrani | Hata |
| Ngarkimi i licencës dhe ridorëzimi pas refuzimit | Ekrani + e re | Hata |
| Ndryshimi i emrit dhe i telefonit | E re | Genti |
| Fshirja e llogarisë | Ekrani | Hata |

### 3.6 Si i ndërtojmë pesë funksionet nga v16

**QR për marrjen e barit.** Pacienti e hap te `patient/reservation/[id].tsx` pas konfirmimit, barnatorja e skanon te `pharmacy/handover.tsx`. Kodi me 4 shifra mbetet si rrugë e dytë. Gati: `pickupQrPayload`, `parsePickupQr`, `handOverReservation`. Burimi: `web/live/phone.js`.

**Raporti i vizitës.** Tabela `visit_reports`, e lidhur me `appointments`: ankesa, vlerësimi, plani, matjet. E lexojnë vetëm pacienti dhe mjeku i asaj vizite, dhe çdo lexim nga mjeku shënohet te `audit_logs`. Nisim me pak specializime (mjekësi familjare dhe pediatri), pa kode diagnoze. Nuk hapet për përdorues të vërtetë para kontrollit ligjor (pika 6.3). Në ekran shkruan që nuk është dokument zyrtar. Burimi: `web/live/reports.js`, `web/demo/specialties.js`.

**Testet e v16** (`mjeku-v16/test/v16.test.js`, `flow.test.js`) i përdorim si listë rastesh për testet SQL, kur bartim një funksion.

**Lista e pritjes.** Tabela `waitlist` dhe një trigger kur anulohet një termin. Njoftimi shkon te të gjithë në listë, termini i takon atij që e rezervon i pari. Burimi: `wait16` te `server/v16.js`.

**Kujtesat për barnat.** Njoftime lokale me `expo-notifications`, vetëm në iOS dhe Android. Orari ruhet vetëm në telefon, pra s'duhet tabelë e re. Burimi: faqja "Terapia" te `web/live/smart.js`.

**Barnat e rekomanduara nga mjeku.** Tabela `visit_medicines`. Pacienti e hap listën, sheh cila barnatore afër e ka secilin bar dhe e rezervon. Nuk quhet recetë elektronike: për barnat me recetë, pacienti e merr recetën me vete. Burimi: `prescribe` dhe `approve` te `server/routes.js`.

## 4. UI/UX

Drejtimi është "Banaku": i qetë, i saktë, me barin në qendër. Pamjet para dhe pas janë te [`design/v3/mockups.html`](../design/v3/mockups.html), rregullat e plota te [`design/v3/PLAN.md`](../design/v3/PLAN.md).

**Rregullat për çdo ekran**
- Lista me vija në vend të kartave, pa shirita anësorë.
- Statusi është një fjalë me ngjyrë, jo kapsulë.
- Një veprim kryesor i mbushur për ekran. E gjelbër për barnat, blu për mjekët.
- Paketimi i vizatuar i barit pranë çdo emri bari.
- Shkronja e sistemit, tekst kryesor 17, butona së paku 44 të lartë.
- Çdo ekran ka katër gjendje: po ngarkohet, bosh, gabim, pa internet. Asnjë ekran i zbrazët pa shpjegim.
- Leja për vendndodhje, kamerë dhe njoftime kërkohet vetëm kur përdoruesi e prek funksionin.
- Punon me tekst 130%, me lexues ekrani dhe me lëvizjet e fikura.

**Nga v16 marrim edhe:** "Në fokus", një rresht në krye të ballinës me veprimin e radhës për atë rol, dhe numrat e shpejtë të barnatores e të mjekut si rreshta me vlerë djathtas. Skanimi vendoset në krye të ekranit, jo si buton qendror, sepse shiriti native i poshtëm nuk e mbështet.

**Radha e ekraneve** (Genti)

| Karta | Çfarë | Kur |
|---|---|---|
| 1 | Ngjyrat, shkronjat dhe komponentët e rinj | E para, i bllokon të tjerat |
| 2 | Kreu i pacientit, bileta, "Të miat" | Pas kartës 1 dhe #11 |
| 3 | Mjekët dhe rezervimi i terminit | Pas kartës 1 |
| 4 | Barnatorja: sot, rezervimet, dorëzimi | Pas kartës 1 |
| 5 | Stoku | Pas kartës 1 |
| 6 | Mjeku: dita, java, orari | Pas kartës 1 |
| 7 | Hyrja, profili i pacientit dhe i barnatores, njoftimet, lajmet | Pas kartës 1 dhe #11 |
| 8 | Admini | Pas kartës 1 |
| 9 | Faqja e barit, harta, rezervimi, "Të ruajturat" | Pas kartës 1 dhe #11 |

**Që të mos përplasemi:** për një skedar, karta e dizajnit bashkohet para se tjetri ta prekë atë. Kjo vlen sidomos për `register.tsx`, `ProfileScreen.tsx`, `admin/verification.tsx`, `patient/doctor/[id].tsx` dhe ekranet e mjekut. Hata i nis këto punë nga databaza, derisa kartat 6–8 të hyjnë në `main`.

Ekranet e reja të pikës 3 ndërtohen drejtpërdrejt me komponentët e kartës 1, që të mos i dizajnojmë dy herë.

## 5. Backend-i

| Puna | Pse | Pronari |
|---|---|---|
| Migrimet te projekti Supabase | Projekti u krijua më 25 dhjetor (Frankfurt), databaza është ende bosh | Hata |
| Kufi për provat e kodit të marrjes | Sot barnatorja mund të provojë kode pa kufi. Për rezervimet dhe kërkesat kufiri ekziston: 5 të hapura, 10 në orë | Hata |
| Tabelat e reja të pikës 3, me RLS dhe teste SQL | Raporti, pritja, barnat nga mjeku | Hata |
| Edge Function që dërgon push | Njoftimet kur aplikacioni është i mbyllur | Hata |
| SMTP për email-et e llogarisë, para konfirmimit dhe fjalëkalimit të ri | Email-i i Supabase është vetëm për testim | Hata |
| Klienti në aplikacion: `supabase-js`, `expo-sqlite`, ruajtja e sesionit | Kalimi nga demo te Supabase | Genti |
| Regjistrimi i pajisjes për push pas hyrjes, dhe hapja e ekranit të duhur nga njoftimi | Sot regjistrohet vetëm te njoftimet e stokut | Genti |
| Gabimet e serverit dhe puna pa internet në çdo ekran | `DataError` s'përdoret ende në asnjë ekran | Genti |
| Kopje rezervë dhe një provë rikthimi | Para përdoruesve të vërtetë | Hata |

`supabase/config.toml` është për CI dhe punë lokale. Nuk dërgohet kurrë te projekti i vërtetë, sepse aty konfirmimi i email-it është i fikur.

**Paketat që shtohen:** `@supabase/supabase-js`, `expo-sqlite`, `expo-camera`, `react-native-svg`, `react-native-qrcode-svg`, `expo-document-picker`, `expo-image-picker`.

## 6. Përmbajtja, siguria dhe ligji

1. **Katalogu i barnave (Genti).** Demo ka vetëm pak barna. Na duhet lista e barnave të autorizuara në Kosovë. Kontrollojmë çfarë publikon AKPPM-ja dhe a lejohet ta përdorim.
2. **Tekstet e barnave (Genti gjen farmacistin).** I lexon një farmacist para përdoruesve të vërtetë.
3. **Të dhënat shëndetësore (Hata).** Raporti i vizitës kërkon pëlqim të qartë, qasje të kufizuar dhe afat ruajtjeje. E kontrollojmë me ligjin e Kosovës për mbrojtjen e të dhënave personale.
4. **Privatësia dhe kushtet (Genti i shkruan, Hata i kontrollon).** Të lexueshme në aplikacion dhe në një faqe publike, bashkë me formularin për fshirjen e llogarisë.
5. **Repoja është publike (të dy).** Pa sekrete, pa të dhëna të njerëzve të vërtetë, pa fjalëkalime të provës. GitGuardian bëhet kontroll i detyrueshëm pasi t'i mbyllim alarmet e rreme.
6. **Demoja e v16 (Hata).** Mbetet aktive gjatë bartjes. Pas 6 janarit mbyllen shërbimi në Render dhe databaza në Neon.

## 7. Radha dhe ndarja e punës

| Faza | Hata | Genti | Mbaron kur |
|---|---|---|---|
| 0. Marrëveshja | Përgjigjet (u kryen) | Bashkimi i #11, hapja e issue-ve | Ky PR bashkohet |
| 1. Themeli | Migrimet te Supabase, kufiri i kodit, skadimi i pakonfirmuar | Karta 1, klienti Supabase | Hyrja punon me Supabase |
| 2. Ekranet | SMTP, llogaria (3.5), bllokimi i orarit, licenca | Kartat 2–9 | Çdo ekran ka dizajnin e ri |
| 3. Funksionet | Raporti, barnat nga mjeku, lista e pritjes, ndryshimi dhe anulimi i terminit | QR, barkodi, faqja e barnatores, kujtesat, rreshtat e tjerë të Gentit te pika 3 | Pika 3 është e gjitha "Gati" |
| 4. Bota reale | Push, kopja rezervë, pëlqimi | Gabimet, pa internet, katalogu, privatësia | Punon pa të dhëna demo |
| 5. Prova | Teston punën e Gentit | Teston punën e Hatës | Pika 8 kalon |
| 6. Dalja | Vendimi për pikën 9 | Build-et dhe materialet | Të tjerët e instalojnë |

Hata mbetet udhëheqëse e projektit dhe ka fjalën e fundit për vendimet teknike. Secili e rishikon punën e tjetrit.

**Nëse koha nuk mjafton,** heqim nga fundi: kërkimi me barkod, pezullimi i llogarisë, të preferuarat, fotografia e mjekut. Rezervimi, stoku, terminet, llogaria dhe siguria nuk hiqen.

## 8. Prova para se ta quajmë të përfunduar

Çdo rrjedhë provohet në iPhone dhe në Android, me tri llogari të hapura njëkohësisht:

1. Pacienti kërkon një bar, e rezervon, barnatorja e konfirmon, dorëzimi kryhet me QR dhe me kod.
2. Kodi i gabuar refuzohet. Rezervimi skadon pas 2 orësh dhe kutia kthehet në stok.
3. "Po kërkoj këtë bar": dy barnatore përgjigjen, pacienti rezervon te njëra.
4. Bari i ruajtur kthehet në stok dhe njoftimi vjen me aplikacionin e mbyllur.
5. Pacienti cakton termin, që vlen menjëherë. Mjeku shënon "Erdhi", shkruan raportin, zgjedh barnat dhe shtyp "Përfundo vizitën". Pacienti i rezervon barnat.
6. Një termin anulohet dhe lista e pritjes njoftohet.
7. Barnatorja e re regjistrohet, ngarkon licencën, admini e verifikon, barnatorja del në kërkim.
8. Fjalëkalimi i harruar, ndërrimi i llogarisë dhe fshirja e llogarisë.
9. Pa internet, me vendndodhjen e refuzuar dhe me njoftimet e refuzuara.
10. Askush nuk sheh të dhënat e tjetrit (testet SQL dhe një provë me dorë).

Pastaj të dy bëjmë një pilot të vogël me disa njerëz jashtë ekipit dhe, nëse pranojnë, një barnatore dhe një mjek.

## 9. Dalja te përdoruesit

- **Prova:** Android instalohet me një link (APK nga EAS). iPhone-i kërkon llogari zhvilluesi me pagesë për TestFlight; deri atëherë përdorim Expo Go.
- **Google Play dhe App Store:** të dy i trajtojnë aplikacionet shëndetësore si fushë të veçantë. [Google](https://support.google.com/googleplay/android-developer/answer/13634885) kërkon llogari organizate, [Apple](https://developer.apple.com/app-store/review/guidelines/) thotë se duhet ta dorëzojë një person juridik (5.1.1 ix). Pra na duhet një biznes ose një institucion që e publikon.
- **Google** kërkon edhe deklaratën për aplikacionet shëndetësore dhe një [link publik për fshirjen e llogarisë](https://support.google.com/googleplay/android-developer/answer/13327111).
- **Mungojnë ende:** identifikuesit e aplikacionit te `app.json`, projekti EAS, pamjet dhe tekstet për dyqanet.

## 10. Vendimet pas përgjigjeve të Hatës (25 dhjetor 2026)

1. **Një aplikacion në Expo, një backend në Supabase.** Hata pajtohet. PR #15 mbyllet pa u bashkuar.
2. **Raporti i vizitës hyn në 1.0,** i kufizuar siç shkruhet te 3.6. Kontrollin ligjor e merr Hata.
3. **Ndarja e punës** mbetet sipas funksioneve. Push-in e bëjmë bashkë: Hata funksionin në Supabase, Genti regjistrimin e pajisjes dhe hapjen e ekranit.
4. **Projekti Supabase** u krijua nga Hata, në Frankfurt.
5. **Rezervimi i pakonfirmuar** skadon pas 60 minutash. Ai nuk mban kuti, pra stoku nuk ndryshon.
6. **Dizajni "Banaku"** u pranua, me shtesat nga v16 te pika 4.
7. **Publikuesi** është ende i hapur: pyesim universitetin dhe shohim nëse ndonjë barnatore ose klinikë partnere do ta publikonte.
8. **Shtesat:** pajisjet e kyçura pas 1.0, kufiri i kodit në fazën 1, GitGuardian i detyrueshëm pas alarmeve të rreme.

## 11. Rregullat që të mos ndahemi prapë

1. **Issue para kodit.** Çdo rresht i pikës 3 bëhet një issue me një pronar. Nëse nuk ka issue, nuk e nisim.
2. **Asnjë aplikacion ose backend i dytë.** Idetë e reja provohen në një degë të këtij aplikacioni.
3. **PR të vogla,** një funksion për PR, të nisura nga `main`-i i fundit.
4. **Tjetri e shqyrton PR-në brenda 2 ditësh.** Nëse s'mundet, e shkruan në PR.
5. **Databaza ndryshon vetëm me migrime,** dhe CI-ja duhet të kalojë para bashkimit.
6. **Një bisedë e shkurtër çdo javë:** çfarë u krye, çfarë vjen, çfarë na pengon.

## 12. Pas versionit 1.0

ROADMAP.md me 170 use cases mbetet vizioni i plotë. Këto nuk hyjnë në 1.0:

- **Më vonë:** mesazhet, shërbimet dhe harta e mjekëve, ndarja e dosjes me mjekun, çmimet e barnave, llogaritë familjare, radha live, widget-et, hyrja biometrike, serbishtja dhe anglishtja. Nga v16 edhe: lista e pajisjeve të kyçura, dosja shëndetësore, ditari, detyrat mes profesionistëve, seritë dhe skadimi i stokut, shpenzimet, diktimi, historiku i hyrjeve dhe raporti në PDF.
- **Vetëm me këshillë mjekësore dhe ligjore:** SOS dhe Medical ID, sugjerimet me AI, leximi i recetës, video-konsultat, receta elektronike, vulat dhe nënshkrimet, faturat, transferimet mes barnatoreve.
- **Nuk i marrim nga v16:** matjet nga ora demo, sepse ruhen pa shenjë që janë demo, dhe kontrollin e alergjive, sepse mund të japë siguri të rreme.
