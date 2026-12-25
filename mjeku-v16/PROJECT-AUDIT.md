# Auditimi i projektit Mjeku (Faza 01)

Data: 22 dhjetor 2026. Burimi: `Mjeku-Fullstack.zip`, nxjerrë te `C:\Users\nistr\Mjeku-Fullstack\Mjeku`. Kopja origjinale ruhet te `..\_backup\`. Projekti nuk ka Git.

## Çfarë ka projekti

| Pjesa | Gjendja | Prova |
|---|---|---|
| Server Express 5 (`server/`) | Punon. ~250 rreshta. Sesione me cookie `httpOnly`/`SameSite=Strict` në web dhe token Bearer në Capacitor, `helmet`, kufizim kërkesash vetëm për `/api/auth`, gabime të centralizuara. | `npm test` |
| Databaza (`sql/`) | PostgreSQL ose PGlite (PostgreSQL në proces, dosja `./data`). 11 tabela, foreign keys, CHECK, indekse unike për orarin e mjekut dhe pacientit. | `npm test`, PostgreSQL 17 |
| Rrjedha pacient → mjek → barnatore | Punon: termin, konfirmim, raport tekst, recetë me disa artikuj, oferta e barnatores më të afërt me stok të plotë, miratim atomik me `FOR UPDATE`, gati, dorëzim, njoftime brenda aplikacionit, mesazhe, ditar privat. | `test/flow.test.js` (përfshi dy miratime njëkohësisht) |
| Web i lidhur (`web/`) | Një faqe pa framework, shqip, PWA me service worker vetëm për ndërfaqen. | `test/ui.test.js` (jsdom) |
| Prototipi v16 (`web/demo/`) | I veçuar dhe pa backend. Të dhënat ruhen në `localStorage`. | Hapet te `/demo/` |
| Android dhe iOS (`android/`, `ios/`) | Projekte Capacitor 8, me kopje të `web/` brenda. | Pa build: në këtë kompjuter mungon Android SDK. iOS kërkon Mac. |
| Docker | `Dockerfile` dhe `compose.yaml` me PostgreSQL 18. | Nuk u ndërtua në këtë fazë. |

## Prototipi v16 (`web/demo/`)

- **Vizitori:** Ballina, Mjekët, Barnat, Harta, Lajmet.
- **Mjeku Smart**, me tri skeda për secilin rol:
  - Pacienti: Dosja ime, Terapia, Kujdesi, Shpenzimet.
  - Mjeku: Radha, Dosja, Kërkesat, Analiza.
  - Barnatorja: Furnizimi, Seritë, Porositë, Financat.
- Raportet sipas specializimit (`specialties.js`, `reports.js`), dokumentet e barnatores (`pharmacy.js`) dhe katalogu ilustrues i barnave (`meds.js`).
- **Harta:** Leaflet me 1 254 vende nga OpenStreetMap (ODbL), dhe 38 komunat në `mobile.js`.
- **API të shfletuesit:** kamera dhe barkodi me ZXing, diktim me `SpeechRecognition`, GPS, vibrim, ndarje, printim në PDF me `window.print`.
- **Ruajtja:** gjithçka në `localStorage` (`voca-mjeku-demo`). Asgjë nuk sinkronizohet me API-në, siç thotë edhe README.

**Rrezik:** harta tregon emra realë biznesesh nga OSM. Stoku, çmimet dhe disponueshmëria e demos janë fiktive dhe nuk duhet të shfaqen pranë emrave realë sikur të ishin të vërteta.

## Gjetjet e sigurisë dhe të cilësisë

| # | Gjetja | Rëndësia | Gjendja |
|---|---|---|---|
| 1 | Kushdo mund të regjistrohej si mjek ose barnatore dhe menjëherë të pranonte pacientë, të shkruante receta dhe të ndryshonte stokun. | E lartë | **Rregulluar** (migrimi 002) |
| 2 | Nuk kishte regjistër veprimesh (audit log). | E lartë | **Rregulluar** për çdo veprim të API-së dhe të llogarisë |
| 3 | Përdoruesi nuk i shihte dhe nuk i mbyllte dot sesionet; nuk ndërrohej fjalëkalimi pa kod rikthimi. | Mesatare | **Rregulluar** |
| 4 | Nuk kishte historik kyçjesh. | Mesatare | **Rregulluar** |
| 5 | Skema ekzekutohej e tëra në çdo nisje, pa versione. | Mesatare | **Rregulluar** (`schema_migrations`) |
| 6 | Email-i nuk verifikohej. | Mesatare | **Rregulluar** kur ka SMTP; mund të bëhet i detyrueshëm |
| 7 | Raporti i vizitës është tekst i lirë, pa historik ndryshimesh dhe pa miratim të versionit. | E lartë për përdorim klinik | Hapur (Faza 08) |
| 8 | Produktet janë tekst i lirë: “paracetamol 500” dhe “Paracetamol 500mg” janë produkte të ndryshme. | Mesatare | Hapur (Faza 09, katalogu) |
| 9 | `/api/state` kthen gjithë stokun e të gjitha barnatoreve te çdo përdorues. Me shumë barnatore bëhet i rëndë. | Mesatare | Hapur (Faza 05, faqosje) |
| 10 | Rifreskimi bëhet çdo 15 sekonda me tërë gjendjen; nuk ka WebSocket. | E ulët | Hapur (Faza 12) |
| 11 | Kodi i dorëzimit nuk ekziston: barnatorja shënon “dorëzuar” pa provë që erdhi pacienti. | Mesatare | Hapur (Faza 10, QR njëpërdorimësh) |
| 12 | Në Capacitor tokeni mbahet vetëm në memorie: duhet kyçje pas çdo rihapjeje. Kjo është e sigurt, por e papërshtatshme. | E ulët | Hapur (Faza 13, ruajtje e sigurt) |
| 13 | Demo v16 mban të dhëna “shëndetësore” në `localStorage`. | Mesatare | Hapur (Faza 06) |

## Mjedisi i këtij kompjuteri

- **Gati:** Node 24.22, Docker Desktop, Java 21.
- **Mungojnë:** Android SDK, prandaj nuk ka APK, dhe Mac me Xcode për iOS.
- **Llogari që mungojnë:** SMTP, Neon, Render, Firebase/APNs për push, shërbim AI.
