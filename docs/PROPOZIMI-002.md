# Propozimi 002: një aplikacion, një backend, një plan

**Statusi:** Për diskutim. Vlen pasi ta miratojmë të dy.
**Nga:** Genti · **Për:** Hata · **Data:** 24 dhjetor 2026

Kemi dy versione të Mjeku-t: aplikacionin Expo me Supabase dhe v16 (PR #15). Të dyja mbulojnë të njëjtat role. Ky dokument propozon si i bëjmë një, pa e humbur punën e askujt.

## 1. Vendimi

1. **Një aplikacion:** Expo, në rrënjën e kësaj repoje. Nga i njëjti kod dalin iOS, Android dhe web.
2. **Një backend:** Supabase, siç u vendos te [Propozimi 001](PROPOZIMI-001.md).
3. **v16 është burimi i funksioneve të reja.** I ndërtojmë në Expo një nga një, sipas pikës 3.
4. **PR #15 mbyllet pa u bashkuar.** Dega mbetet në repo si referencë.

`MJEKU-V16-REVIEW.md` rekomandon pothuajse të njëjtën gjë: `mjeku-v16/` mbetet tani në repo si referencë dhe demo, pastaj bartja bëhet ekran pas ekrani, me një backend dhe një aplikacion. Ndryshimi i vetëm këtu: dosja nuk hyn në `main`, por mbetet në degën e vet.

**Çfarë ndryshon nga Propozimi 001**
- Raporti, lista e pritjes, kujtesat dhe barnat nga mjeku e zgjerojnë MVP-në. Propozimi 001 e la "Smart Waitlist" jashtë këtij semestri dhe tha "pa diagnoza në MVP".
- Ndarja e punës: atje Hata merr backend-in dhe Genti aplikacionin. Këtu secili merr funksione të plota (pika 5).

**Pse Expo dhe jo v16 si bazë**

| | Expo + Supabase | v16 |
|---|---|---|
| Në telefon | ekrane native | faqe web brenda Capacitor-it |
| Qasja në të dhëna | rregulla për çdo rresht në databazë (RLS) | kontrolle në kodin e serverit |
| Terminet | brenda orarit të mjekut, pa mbivendosje | pranon çdo orë të ardhshme të pabllokuar; ndalon vetëm dy termine me të njëjtën orë fillimi |
| Rezervimi i barit | mbahet 2 orë, pastaj skadon | mbahet pa afat |
| Serveri | pa server tonin | server Express që e mirëmbajmë vetë |

v16 është më përpara te raporti i vizitës, QR-ja, lista e pritjes dhe lidhja mes mjekut, pacientit dhe barnatores. Pikërisht këto i marrim.

## 2. Çfarë bëjmë me PR-të e hapura

| Radha | PR | Çfarë sjell |
|---|---|---|
| 1 | #13 | Kontrollet automatike për çdo PR |
| 2 | #14 | Vendndodhja e pacientit dhe udhëzimet në qytetin e duhur |
| 3 | #9 | Ridizajni, i përditësuar me `main` |
| 4 | #11 | Informacioni i barit, "Të ruajturat" dhe njoftimet |
| – | #15 | Mbyllet, dega ruhet si referencë |

Pas kësaj, `main` është e vetmja bazë. Çdo punë e re nis prej saj.

## 3. Çfarë marrim nga v16

Renditja është sipas vlerës për përdoruesin dhe punës që kërkon.

### 3.1 QR për marrjen e barit
- **Pacienti:** QR-ja shfaqet te `patient/reservation/[id].tsx`, pasi barnatorja e konfirmon rezervimin.
- **Barnatorja:** e skanon te `pharmacy/handover.tsx`. Kodi me 4 shifra mbetet si rrugë e dytë.
- **Gati tashmë:** `pickupQrPayload`, `parsePickupQr`, `handOverReservation(id, code)`.
- **Duhet:** `expo-camera`, `react-native-svg`, `react-native-qrcode-svg`, dhe kufiri i provave të kodit (pika 4).
- **Nga v16:** `web/live/phone.js`.

### 3.2 Raporti i vizitës
- **Mjeku:** pas vizitës plotëson ankesën, vlerësimin, planin dhe matjet. Nisim me pak specializime, me shabllonet nga v16.
- **Pacienti:** e lexon te "Të miat".
- **Databaza:** tabela `visit_reports`, e lidhur me `appointments`. E lexojnë vetëm pacienti dhe mjeku i asaj vizite, dhe çdo lexim nga mjeku shënohet te `audit_logs`.
- **Shënim në ekran:** nuk është dokument zyrtar. Pa vula dhe pa nënshkrime.
- **Nga v16:** `web/live/reports.js`, `web/demo/specialties.js`, `server/v16.js`.
- **Kërkon vendim:** Propozimi 001 thotë "pa diagnoza në MVP" (pyetja 2).

### 3.3 Lista e pritjes
- **Pacienti:** kur mjeku s'ka orë të lira, shtyp "Më njofto kur lirohet një termin".
- **Databaza:** tabela `waitlist` dhe një trigger kur anulohet një termin. Njoftimi shkon te të gjithë në listë, dhe termini i takon atij që e rezervon i pari.
- **Nga v16:** `wait16` te `server/v16.js`, anulimi te `server/routes.js`.

### 3.4 Kujtesat për barnat
- **Pacienti:** zgjedh barin, orën dhe ditët. Telefoni e njofton pa pasur nevojë ta ketë aplikacionin hapur. Këtë e provojmë në telefon të vërtetë.
- **Si:** njoftime lokale me `expo-notifications` (vjen me #11), vetëm në iOS dhe Android. Orari ruhet vetëm në telefon, pra nuk na duhet tabelë e re.
- **Nga v16:** faqja "Terapia" te `web/live/smart.js`. Atje kujtesa punon vetëm sa faqja është e hapur.

### 3.5 Barnat e rekomanduara nga mjeku
- **Mjeku:** pas vizitës zgjedh barna nga katalogu, me një shënim të shkurtër.
- **Pacienti:** e hap listën dhe me një prekje sheh cila barnatore afër e ka secilin bar, pastaj e rezervon.
- **Databaza:** tabela `visit_medicines`, e lidhur me `appointments` dhe `medicines`.
- **Kufiri:** nuk quhet recetë elektronike. Për barnat me recetë, pacienti e merr recetën me vete, si tani.
- **Nga v16:** `prescribe` dhe `approve` te `server/routes.js`.

### Më vonë
Skanimi i barkodit për stokun, shërbimet e mjekut, harta e mjekëve, mesazhet, ndarja e dosjes me mjekun, çmimet.

### Nuk i marrim
- Matjet nga ora demo, sepse ruhen pa shenjë që janë demo, njësoj si ato reale.
- Kontrolli i alergjive dhe QR-ja emergjente, sepse mund të japin siguri të rreme.
- Vulat, nënshkrimet, certifikatat dhe faturat, sepse kërkojnë shqyrtim ligjor.
- Transferimet e stokut mes barnatoreve, derisa ta dimë çfarë lejon ligji.

## 4. Para se të hyjnë përdorues të vërtetë

1. **Kufi për provat e kodit të marrjes.** Sot një barnatore mund të provojë kode pa kufi.
2. **Projekti Supabase** në llogarinë e Hatës, me Gentin si bashkëpunëtor, siç u vendos te Propozimi 001.
3. **Dërgimi i njoftimeve push** nga një Edge Function.
4. **Privatësia:** pëlqimi, kushtet dhe fshirja e llogarisë nga aplikacioni.
5. **Prova në telefon të vërtetë**, iPhone dhe Android, për të katër rolet.

## 5. Ndarja e punës

Secili merr funksione të plota, nga databaza deri te ekrani. Kështu Hata e bart vetë në Expo atë që e ka menduar te v16.

| | Hata | Genti |
|---|---|---|
| Baza | Projekti Supabase, kufiri i kodit, push | Bashkimi i #9 dhe #11, dizajni i ri |
| Funksionet | Raporti i vizitës, lista e pritjes, barnat nga mjeku | QR-ja, kujtesat për barnat |
| Kontrolli | Rishikon PR-të e Gentit | Rishikon PR-të e Hatës |

Hata mbetet udhëheqëse e projektit dhe ka fjalën e fundit për vendimet teknike.

**Radha:** PR-të e hapura → Supabase dhe kufiri i kodit → QR-ja dhe lista e pritjes → raporti dhe barnat nga mjeku → kujtesat → prova në telefon.

## 6. Rregullat që të mos ndahemi prapë

1. **Issue para kodit.** Çdo funksion ka një issue me një pronar. Nëse s'ka issue, nuk e nisim.
2. **Asnjë aplikacion ose backend i dytë.** Idetë e reja provohen në një degë të këtij aplikacioni.
3. **PR të vogla,** një funksion për PR, të nisura nga `main`-i i fundit.
4. **Tjetri e shqyrton PR-në brenda 2 ditësh.** Nëse s'mundet, e shkruan në PR.
5. **Databaza ndryshon vetëm me migrime,** dhe CI-ja duhet të kalojë para bashkimit.
6. **Një bisedë e shkurtër çdo javë:** çfarë u krye, çfarë vjen, çfarë na pengon.

## 7. Pyetjet për Hatën

1. A pajtohesh me një aplikacion në Expo dhe një backend në Supabase, me v16 si referencë?
2. A e zgjerojmë MVP-në me këto pesë funksione, përfshirë raportin e vizitës, edhe pse Propozimi 001 thotë "pa diagnoza në MVP"?
3. A pajtohesh me ndarjen e punës, apo do të ndryshosh diçka?
4. A e ke krijuar projektin Supabase?
5. Pas sa kohe skadon një rezervim që barnatorja s'e konfirmon? Te PR #10 propozove 30–60 minuta.
6. A mungon këtu diçka nga v16 që për ty është e rëndësishme?
