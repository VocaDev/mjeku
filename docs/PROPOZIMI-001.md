# Propozim: backend-i, login-i dhe MVP-ja e Mjeku-t

**Statusi:** propozim, për t'u diskutuar para se të nisim zhvillimin
**Nga:** Genti · **Për:** Hata · **Data:** 6 nëntor 2026

> **Si ta lexosh:** lexoje me qetësi dhe shkruaj komente në PR te çdo pikë ku nuk pajtohesh ose ku ke një ide tjetër. Kur të biem dakord për të gjitha pikat, e shënojmë si vendim të pranuar dhe vetëm atëherë nisim zhvillimin e vërtetë.

## Çfarë kemi deri tani

- **ROADMAP.md** (Hata, `ui/hata`): arkitektura, modeli i të dhënave, siguria dhe 170 use cases.
- **Aplikacioni Expo** (Genti, `ui/genti`): hyrja për 3 rolet me llogari test; panelet e pacientit, të barnatores dhe të mjekut; kërkimi i barit, rezervimi me kod marrjeje, "Po kërkoj këtë bar", rezervimi i terminit te mjeku dhe lajmet. UI-ja është native: tab bar-i i sistemit, sheets nga poshtë, dridhje (haptics) dhe modaliteti i errët. Të dhënat janë demo dhe ruhen vetëm në memorie.
- **Bordi i dizajnit** (`design/mjeku-ui.html` në `ui/genti`): 42 ekrane për 4 role. [Hape në shfletues](https://gist.githack.com/VocaDev/0c9e28fd6ea42675c780e799428bb48e/raw/48882fb351766962d30b9b4a5f6d27631becf331/mjeku-ui.html)
- **Qëllimi:** deri në fund të semestrit, një prototip i shkëlqyeshëm me të dhëna demo, i gatshëm për lançim në treg.

ROADMAP.md është një punë e mirë dhe e menduar me seriozitet, sidomos pjesët për integritetin, sigurinë dhe privatësinë. Propozimi më poshtë e merr pjesën më të madhe të tij ashtu siç është; ndryshon kryesisht **kur** dhe **me çfarë** e ndërtojmë backend-in.

## 1. Backend-i

**Propozimi:** Supabase tani (PostgreSQL + PostGIS, Auth, RLS, Realtime, Storage, Edge Functions), me dizajnin e ROADMAP.md sipër tij. NestJS-i nuk hidhet poshtë: e shtojmë kur të ketë nevojë reale.

**Pse jo NestJS që në fillim.** Problemi nuk është NestJS-i, por koha. Me NestJS duhet t'i ndërtojmë vetë login-in, ruajtjen e skedarëve, realtime-in, serverin, Docker-in dhe deploy-in, para se të kemi diçka për ta treguar. Me dy veta, krahas lëndëve dhe punëve të tjera, rrezikojmë që në fund të semestrit të kemi një backend gjysmë të gatshëm dhe një aplikacion ende pa të dhëna reale.

| | Supabase | NestJS |
|---|---|---|
| Koha deri te demo | javë | muaj |
| Login me kod SMS | gati | ndërtohet |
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

ROADMAP.md supozon email + fjalëkalim, ndërsa aplikacioni tani përdor numrin e telefonit + kod me SMS.

**Propozimi:**

- **Pacientët:** telefon + kod me SMS. Është më e lehtë për të moshuarit dhe s'ka fjalëkalim për ta harruar.
- **Barnatoret dhe mjekët:** email + fjalëkalim, sepse janë llogari profesionale që verifikohen me licencë.
- **Për demon:** kode test, si tani. SMS-të reale kushtojnë për çdo mesazh, prandaj ofruesin e zgjedhim para lançimit.

## 3. MVP-ja deri në fund të semestrit

Kërkimi i mjekut dhe rezervimi i terminit ekzistojnë tashmë në Kosovë (GjejeMjekun, iDoktori, DuDok e të tjerë). Ajo që s'e bën askush është **stoku i barnave nëpër barnatore** dhe **"Po kërkoj këtë bar"**. Prandaj propozoj që MVP-ja të nisë nga barnatoret, ndërsa pjesën e mjekëve ta mbajmë të thjeshtë.

**Pacienti**

1. Hyrja me telefon + kod
2. Kërkimi i barit (emri tregtar ose gjenerik) dhe barnatoret afër që e kanë
3. Rezervimi i barit me kod marrjeje (mbahet 2 orë)
4. "Po kërkoj këtë bar": kërkesa shkon te barnatoret afër, ato përgjigjen "E kemi / Nuk e kemi"
5. Barnatoret kujdestare tani
6. Kërkimi i mjekut sipas specializimit dhe distancës
7. Rezervimi dhe anulimi i terminit, pa rezervime të dyfishta
8. "Të miat" (rezervimet, kërkesat, terminet) + njoftimet push

**Barnatorja**

9. Regjistrimi dhe verifikimi i licencës
10. Kërkesat e pacientëve: "E kemi / Nuk e kemi"
11. Rezervimet: përgatitja dhe dorëzimi me kod
12. Stoku: përditësimi i sasive, me historik

**Mjeku**

13. Orari i punës dhe terminet e ditës (Erdhi / Nuk erdhi / Përfundo)

**Admini**

14. Verifikimi i barnatoreve dhe i mjekëve
15. Katalogu i barnave

**Nëse mbetet kohë:** skanimi i barkodit (nga MVP-ja e ROADMAP.md), leximi i recetës me AI (vetëm sugjerim + konfirmim) dhe lajmet.

**Jo këtë semestër:** video-konsultat, wearables, Medical ID, llogaritë familjare (përveç "Për kë?"), Live Queue, Smart Waitlist, Redis/BullMQ, Docker, staging/production.

## 4. Si punojmë

- **`main` mbrohet:** ndryshimet hyjnë vetëm me PR dhe një miratim. Ky është rregulli nr. 1 te seksioni 18 i ROADMAP.md; GitHub-i vetëm e zbaton.
- **Branch-et:** për çdo funksionalitet një branch i shkurtër (p.sh. `feat/db-schema`) dhe një PR i vogël. `ui/hata` dhe `ui/genti` mbesin për eksperimente.
- **Ndarja e punës (propozim):** Hata merr shtresën e të dhënave: skemën, RLS-në, funksionet SQL, migrimet dhe të dhënat demo për Kosovën. Genti merr aplikacionin, lidhjen e tij me Supabase dhe rishikimin e PR-ve. Nëse të tërheq më shumë UI-ja, e ndërrojmë.
- **Projekti Supabase:** plani falas lejon 2 projekte aktive dhe Genti i ka zënë të dyja me projekte të tjera. Prandaj propozoj që projektin Mjeku ta krijosh ti në llogarinë tënde dhe ta shtosh Gentin si anëtar. Projektet falas pezullohen pas një jave pa përdorim, kështu që e zgjojmë para çdo demoje.
- **Databaza ndryshon vetëm me migrime** (Supabase CLI), asnjëherë me dorë në dashboard.
- **Para çdo PR:** `npx tsc --noEmit` dhe `npx expo lint`.
- **Sekretet nuk hyjnë kurrë në repo:** vetëm `.env.local`, ndërsa `.env.example` mban vlera shembull.

## 5. Pyetjet për ty

Përgjigju me koment në PR (ose direkt në këtë skedar):

1. Çfarë ke ndërtuar më parë në backend (NestJS, Supabase, Firebase, tjetër)? Kjo ndikon drejtpërdrejt te vendimi.
2. **Backend-i:** Supabase tani dhe NestJS kur të ketë nevojë, apo NestJS që nga dita e parë? Pse?
3. **Login-i:** telefon + kod për pacientët dhe email për profesionistët, të duket në rregull?
4. **MVP-ja:** çfarë do të shtoje ose do të hiqje nga lista?
5. **Ndarja e punës:** shtresa e të dhënave për ty dhe aplikacioni për Gentin, apo ndryshe?
6. **Supabase:** a e krijon ti projektin në llogarinë tënde?

## Pasi të biem dakord

1. Ky dokument kalon në statusin **"Pranuar"** dhe tabela e ADR-ve te ROADMAP.md përditësohet.
2. Hata krijon projektin Supabase; migrimi i parë: PostGIS, skema bazë dhe RLS.
3. Genti e lidh aplikacionin me Supabase, në vend të të dhënave demo në memorie.
4. Për çdo pikë të MVP-së hapim një issue në GitHub.
