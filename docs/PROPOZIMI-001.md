# Propozim: backend-i, login-i dhe MVP-ja e Mjeku-t

**Statusi:** i përditësuar pas komenteve të Hatës. Kur Hata e miraton PR-në, statusi bëhet **Pranuar**.
**Nga:** Genti · **Për:** Hata · **Data:** 6 nëntor 2026, përditësuar më 8 nëntor 2026

> **Si ta lexosh:** seksioni i parë përmbledh vendimet pas komenteve të Hatës te PR #1. Pjesa tjetër është propozimi i plotë, i përditësuar me këto vendime. Nëse diçka nuk të duket në rregull, shkruaj koment në PR.

## Vendimet pas diskutimit (8 nëntor 2026)

Hata e lexoi propozimin dhe u pajtua me qasjen. Pas komenteve të saj vendosëm:

1. **Hata e udhëheq projektin.** Ajo e planifikon punën dhe ka fjalën e fundit për vendimet teknike. Genti punon kryesisht në aplikacionin mobile dhe i rishikon PR-të. Të dy kontribuojmë në frontend dhe në backend sipas nevojës.
2. **Supabase për MVP-në**, me PostgreSQL, PostGIS, Auth, RLS, Realtime dhe Storage. Skema, logjika e biznesit dhe kontratat API projektohen që NestJS-i të mund të shtohet më vonë, pa e rindërtuar sistemin.
3. **Databaza ndryshon vetëm me migrime**, dhe operacionet kritike (rezervimet, stoku dhe terminet) kanë teste.
4. **Login-i: email-i para SMS-it.** Pacientët hyjnë me email + kod me 6 shifra, që Supabase e ka të gatshëm dhe falas. Hyrjen me telefon + SMS e shtojmë para lançimit, sepse kërkon ofrues SMS me pagesë. Mjekët dhe barnatoret hyjnë me email + fjalëkalim, me verifikim të licencës dhe miratim nga administratori.
5. **Rezervimin e barit e konfirmon barnatorja.** Rregullat janë te seksioni 3.
6. **Kërkimi i mjekëve dhe rezervimi i termineve mbeten në MVP.**
7. **Branch-et:** për momentin punojmë në `ui/hata` dhe `ui/genti`. Asgjë nuk shkon direkt në `main`; integrimi bëhet vetëm me PR dhe code review.
8. **Projektin Supabase e krijon Hata** në llogarinë e saj dhe e shton Gentin si bashkëpunëtor.
9. **170 use cases e ROADMAP.md mbeten vizioni i plotë i produktit**, ndërsa këtë semestër ndërtojmë vetëm MVP-në e seksionit 3.
10. **Hapi i parë:** PR-ja e parë e Hatës është vetë skema fillestare me RLS (migrimet). Skemën, rolet dhe rrjedhën e rezervimit i harmonizojmë në review-n e asaj PR-je, drejtpërdrejt në kod.

## Çfarë kemi deri tani

- **ROADMAP.md** (Hata, `ui/hata`): arkitektura, modeli i të dhënave, siguria dhe 170 use cases.
- **Aplikacioni Expo** (Genti, ende vetëm në laptopin e Gentit): hyrja për 3 rolet me llogari test; panelet e pacientit, të barnatores dhe të mjekut; kërkimi i barit, rezervimi me kod marrjeje, "Po kërkoj këtë bar", rezervimi i terminit te mjeku dhe lajmet. UI-ja është native: tab bar-i i sistemit, sheets nga poshtë, dridhje (haptics) dhe modaliteti i errët. Të dhënat janë demo dhe ruhen vetëm në memorie.
- **Bordi i dizajnit** (`design/mjeku-ui.html` në `ui/genti`): 42 ekrane për 4 role. [Hape në shfletues](https://gist.githack.com/VocaDev/0c9e28fd6ea42675c780e799428bb48e/raw/48882fb351766962d30b9b4a5f6d27631becf331/mjeku-ui.html)
- **Qëllimi:** deri në fund të semestrit, një prototip i shkëlqyeshëm me të dhëna demo, i gatshëm për lançim në treg.

ROADMAP.md është një punë e mirë dhe e menduar me seriozitet, sidomos pjesët për integritetin, sigurinë dhe privatësinë. Propozimi më poshtë e merr pjesën më të madhe të tij ashtu siç është; ndryshon kryesisht **kur** dhe **me çfarë** e ndërtojmë backend-in.

## 1. Backend-i

**Vendimi:** Supabase tani (PostgreSQL + PostGIS, Auth, RLS, Realtime, Storage, Edge Functions), me dizajnin e ROADMAP.md sipër tij. NestJS-i nuk hidhet poshtë: e shtojmë kur të ketë nevojë reale, prandaj skema dhe logjika projektohen që ai të mund të vendoset më vonë.

**Pse jo NestJS që në fillim.** Problemi nuk është NestJS-i, por koha. Me NestJS duhet t'i ndërtojmë vetë login-in, ruajtjen e skedarëve, realtime-in, serverin, Docker-in dhe deploy-in, para se të kemi diçka për ta treguar. Me dy veta, krahas lëndëve dhe punëve të tjera, rrezikojmë që në fund të semestrit të kemi një backend gjysmë të gatshëm dhe një aplikacion ende pa të dhëna reale.

| | Supabase | NestJS |
|---|---|---|
| Koha deri te demo | javë | muaj |
| Login me kod (email ose SMS) | gati | ndërtohet |
| PostGIS ("afër meje") | ✅ | ✅ |
| Realtime | gati | Socket.IO |
| Skedarët (receta, licenca) | gati | S3 + kod |
| Serveri | asnjë | VPS + Docker |
| Logjika e testueshme | më e vështirë | ✅ |
| Varësia nga ofruesi | pak | aspak |
| API për partnerë | më vonë | ✅ |

Arsyeja kryesore e ADR-001 te ROADMAP.md ("TypeScript si në frontend") vlen edhe këtu: Edge Functions shkruhen në TypeScript, ndërsa tipet e databazës për aplikacionin gjenerohen me një komandë.

### Si përkthehen modulet e ROADMAP.md në Supabase

| Moduli te ROADMAP.md | Në Supabase |
|---|---|
| Auth / Users, rolet | Supabase Auth + tabela `profiles` me rolin |
| Autorizimi sipas pronësisë (13.1) | politika RLS për çdo tabelë |
| Appointments / Availability | tabela + funksioni SQL `book_appointment()` me exclusion constraint |
| Inventory, Medicine requests | tabela + funksione SQL atomike; Realtime për kërkesat |
| Locations | PostGIS + funksioni `nearby_pharmacies()` |
| Notifications | Expo Push nga një Edge Function |
| Punët në sfond (skadimi i rezervimeve) | `pg_cron` |
| Document scanning / OCR | Storage privat + Edge Function |
| Audit | trigger-a që shkruajnë në `audit_logs` |

### Çfarë marrim nga ROADMAP.md pa ndryshim

- **Modelin e të dhënave** (seksioni 9), të shkurtuar për MVP-në.
- **Integritetin:** databaza vetë i ndalon rezervimet e dyfishta (`tstzrange` + `btree_gist`); stoku ndryshon në mënyrë atomike dhe me historik (`inventory_movements`); kohët ruhen në UTC; `audit_logs`; stoku shfaqet si "i raportuar", jo si garanci.
- **Sigurinë dhe privatësinë:** autorizim për çdo rresht, jo vetëm sipas rolit; pa diagnoza në MVP; AI/OCR vetëm sugjeron dhe përdoruesi konfirmon; SOS nuk premton ambulancë.
- **Funksionet native** (2.2) si listë për më vonë.
- **Testet atje ku dhemb më shumë:** rezervimet e njëkohshme dhe "a mund t'i shohë X të dhënat e Y-së".
- **Rregullat e Git-it** (seksioni 18) dhe vendimet e shkruara si ADR.

### Kur e shtojmë NestJS-in

Supabase në thelb është PostgreSQL, kështu që një shërbim NestJS + Prisma mund të vendoset më vonë mbi të njëjtën databazë, pa i zhvendosur të dhënat. E shtojmë kur:

- barnatoret duan ta lidhin sistemin e tyre të stokut me Mjeku-n (API për partnerë), ose
- logjika e biznesit bëhet shumë e madhe për funksione SQL dhe Edge Functions.

Kështu arkitektura e ROADMAP.md bëhet faza 2 e produktit, jo punë e humbur.

**Web-i:** ROADMAP.md propozon Next.js për adminin. Propozimi: fillimisht web-i del nga i njëjti kod Expo (Expo e eksporton edhe për web), ndërsa Next.js-in e shtojmë vetëm nëse paneli i adminit e kërkon.

## 2. Login-i

ROADMAP.md supozon email + fjalëkalim, ndërsa aplikacioni demo përdorte numrin e telefonit + kod.

**Vendimi:**

- **Pacientët:** email + kod me 6 shifra, pa fjalëkalim. Supabase e ka të gatshëm dhe falas, ndërsa ekrani i kodit në aplikacion mbetet i njëjtë. Para lançimit shtojmë edhe hyrjen me telefon + SMS, që është më e lehtë për të moshuarit, por kërkon një ofrues SMS (Twilio, MessageBird ose Vonage) që paguhet për çdo mesazh.
- **Barnatoret dhe mjekët:** email + fjalëkalim, sepse janë llogari profesionale. Profili i tyre publikohet vetëm pasi administratori e verifikon licencën dhe e miraton.
- **Kujdes me email-in:** dërguesi i integruar i Supabase-it është vetëm për testim. Ai dërgon vetëm te adresat e ekipit tonë dhe vetëm 2 email-e në orë. Për zhvillim dhe për demon mjafton, ndërsa para përdoruesve të vërtetë lidhim një shërbim email-i (SMTP) tonin.
- **Për demon:** llogari test, si tani.

## 3. MVP-ja deri në fund të semestrit

Kërkimi i mjekut dhe rezervimi i terminit ekzistojnë tashmë në Kosovë (GjejeMjekun, iDoktori, DuDok e të tjerë). Ajo që s'e bën askush është **stoku i barnave nëpër barnatore** dhe **"Po kërkoj këtë bar"**. Prandaj kjo është pjesa që na dallon, ndërsa mjekët dhe terminet mbeten në MVP në një formë të thjeshtë.

**Pacienti**

1. Hyrja me email + kod
2. Kërkimi i barit (emri tregtar ose gjenerik) dhe barnatoret afër që e kanë
3. Rezervimi i barit me kod marrjeje, i konfirmuar nga barnatorja
4. "Po kërkoj këtë bar": kërkesa shkon te barnatoret afër, ato përgjigjen "E kemi / Nuk e kemi"
5. Barnatoret kujdestare tani
6. Kërkimi i mjekut sipas specializimit dhe distancës
7. Rezervimi dhe anulimi i terminit, pa rezervime të dyfishta
8. "Të miat" (rezervimet, kërkesat, terminet) + njoftimet push

**Barnatorja**

9. Regjistrimi dhe verifikimi i licencës
10. Kërkesat e pacientëve: "E kemi / Nuk e kemi"
11. Rezervimet: konfirmimi, përgatitja dhe dorëzimi me kod
12. Stoku: përditësimi i sasive, me historik

**Mjeku**

13. Orari i punës dhe terminet e ditës (Erdhi / Nuk erdhi / Përfundo)

**Admini**

14. Verifikimi i barnatoreve dhe i mjekëve
15. Katalogu i barnave

**Rregullat e rezervimit të barit** (propozim; Hata i finalizon në skemë):

1. Pacienti rezervon, dhe rezervimi pret konfirmimin e barnatores.
2. Barnatorja e konfirmon ose e refuzon, p.sh. kur nuk e ka më.
3. Kur barnatorja e konfirmon, ajo copë mbahet për pacientin dhe nuk shfaqet më e lirë për të tjerët. 2 orët fillojnë nga konfirmimi.
4. Pacienti mund ta anulojë deri në dorëzim, dhe atëherë copa kthehet në stok.
5. Kur bari dorëzohet me kod, del përfundimisht nga stoku.
6. Nëse bari nuk merret brenda 2 orëve, rezervimi skadon vetë (`pg_cron`) dhe copa kthehet në stok.

**Nëse mbetet kohë:** skanimi i barkodit (nga MVP-ja e ROADMAP.md), leximi i recetës me AI (vetëm sugjerim + konfirmim) dhe lajmet.

**Jo këtë semestër:** video-konsultat, wearables, Medical ID, llogaritë familjare (përveç "Për kë?"), Live Queue, Smart Waitlist, Redis/BullMQ, Docker, staging/production.

## 4. Si punojmë

- **Hata e udhëheq projektin:** planifikon punën në GitHub dhe vendos për arkitekturën dhe backend-in.
- **Ndarja e punës:** Hata merr shtresën e të dhënave dhe backend-in: skemën, RLS-në, funksionet SQL dhe Edge Functions, migrimet dhe të dhënat demo për Kosovën. Genti merr aplikacionin mobile dhe lidhjen e tij me Supabase, dhe i rishikon PR-të. Të dy kontribuojmë edhe në pjesën tjetër kur duhet.
- **`main` mbrohet:** ndryshimet hyjnë vetëm me PR dhe code review. Ky është rregulli nr. 1 te seksioni 18 i ROADMAP.md.
- **Branch-et:** për momentin punojmë në `ui/hata` dhe `ui/genti` dhe hapim PR drejt `main`. Kur puna të rritet, mund të kalojmë te branch-e të shkurtra për çdo funksionalitet.
- **Projekti Supabase:** e krijon Hata në llogarinë e saj dhe e shton Gentin, sepse plani falas i Gentit i ka zënë të dyja projektet aktive. Projektet falas pezullohen pas një jave pa përdorim, kështu që e zgjojmë para çdo demoje.
- **Databaza ndryshon vetëm me migrime** (Supabase CLI), asnjëherë me dorë në dashboard.
- **Teste për operacionet kritike:** rezervimet e njëkohshme, stoku dhe të drejtat sipas rolit.
- **Para çdo PR:** `npx tsc --noEmit` dhe `npx expo lint`.
- **Sekretet nuk hyjnë kurrë në repo:** vetëm `.env.local`, ndërsa `.env.example` mban vlera shembull.

## 5. Pyetjet e versionit të parë

Pyetjet e versionit të 6 nëntorit morën përgjigje në komentin e Hatës te PR #1, dhe vendimet që dolën prej tyre janë në krye të këtij dokumenti.

## Hapat e ardhshëm

1. Hata e miraton këtë PR, e bëjmë merge, dhe dokumenti kalon në statusin **"Pranuar"**. Tabela e ADR-ve te ROADMAP.md përditësohet me këto vendime.
2. Hata krijon projektin Supabase dhe e shton Gentin. PR-ja e saj e parë: migrimet fillestare (PostGIS, skema bazë, RLS) dhe testet për rezervimet. Skemën dhe rregullat i harmonizojmë në review-n e saj.
3. Genti e kalon hyrjen e aplikacionit demo në email dhe, pasi skema të bëhet merge, e lidh aplikacionin me Supabase në vend të të dhënave demo.
4. Hata e ndan MVP-në në issues në GitHub dhe e cakton renditjen.
