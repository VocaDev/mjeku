# Mjeku v16 · Dokumenti i rishikimit

Ky dokument shoqëron Pull Request-in që sjell Mjeku v16 në `VocaDev/mjeku`, brenda dosjes `mjeku-v16/`. Puna ekzistuese në rrënjë të repository-t (aplikacioni Expo dhe Supabase) nuk preket.

| | |
|---|---|
| Burimi | `hatezeka/mjeku-demo`, dega `deploy/mjeku-demo` |
| Commit-i i burimit | `f2d817b7545d5d4ba822542ef05c5a0701ee6e0c` |
| Demo online | https://mjeku-demo.onrender.com |
| Skedarë të transferuar | 184, me hash Git identik me commit-in e burimit (`git ls-tree` = `git ls-files -s`) |
| Shtesa në këtë PR | `MJEKU-V16-REVIEW.md` dhe tri screenshot-e në `docs/screenshots/` |

Kodi dhe dizajni janë kopjuar pa asnjë ndryshim. Dokumentacioni origjinal (README, ARCHITECTURE, DATABASE-SCHEMA, FEATURE-MATRIX, PROJECT-AUDIT, PROGRESS, DEPLOY-RENDER-NEON) mbetet në dosje dhe ka detajet e plota.

## 1. Arkitektura

```
mjeku-v16/
├── web/                 Ndërfaqja e lidhur me API-në (PWA, pa framework)
│   ├── index.html       Ngarkon UI-në v16 nga web/demo/ me modulet live/ të lidhura me serverin
│   ├── live/            Modulet v16 që thërrasin API-në: app, connect, dispatch, meds, pharmacy,
│   │                    phone, reports, smart, visitor, extras
│   ├── demo/            Prototipi origjinal v16 (localStorage, i hapshëm te /demo/)
│   ├── client.js, main.css, account.html, sw.js, manifest.webmanifest
├── server/              Node.js 24 + Express 5
│   ├── main.js          Nisja, helmet/CSP, CORS për Capacitor, cookie httpOnly + Bearer, /api/auth/*
│   ├── account.js       Sesionet, fjalëkalimi, historiku i kyçjeve, verifikimi i email-it
│   ├── routes.js        GET /api/state dhe POST /api/:action, autorizimi sipas rolit
│   ├── v16.js           Veprimet e reja v16: raportet, kodet e tërheqjes, porositë, kërkesat,
│   │                    detyrat, lista e pritjes, ndarja e dosjes, transferimet e stokut
│   ├── admin.js         Verifikimi i profesionistëve nga operatori (pa endpoint publik)
│   ├── db.js            PostgreSQL (pg) ose PGlite, transaksione, migrime me version
│   └── preview.js       Prova lokale me tri role fiktive (vetëm 127.0.0.1)
├── sql/001–004          Migrimet me version (schema_migrations, advisory lock në PostgreSQL)
├── scripts/             migrate.js, verify.js
├── test/, test-support/ node:test me databazë të izoluar për çdo test
├── android/, ios/       Projekte Capacitor 8 (appId dev.voca.mjeku)
└── Dockerfile, compose.yaml, render.yaml   Deploy pa kredenciale
```

Rrjedha: `web/` (shfletues ose Capacitor) → HTTPS JSON → `server/` → PostgreSQL (Neon në demo) ose PGlite lokalisht (`./data`).

Teknologjitë: Node.js ≥ 24, Express 5, `pg`, `@electric-sql/pglite`, `helmet`, `express-rate-limit`, `nodemailer`, Capacitor 8, Leaflet + OpenStreetMap, ZXing, `jsdom` për testet e UI-së.

Siguria: fjalëkalime me scrypt, token-at ruhen si hash SHA-256, sesione 12-orëshe, cookie `httpOnly`/`SameSite=Strict`, kufizim kërkesash te `/api/auth`, `/api/account/*`, `/api/collect` dhe `/api/order16`, `Idempotency-Key` opsional, audit log pa tekst klinik, mjekët dhe barnatoret presin verifikimin nga operatori.

## 2. Funksionalitetet sipas rolit

### Pacienti
- Regjistrim, kyçje, kod rikthimi, ndryshim fjalëkalimi, pajisjet e kyçura dhe historiku i kyçjeve.
- Kërkimi i mjekëve, rezervimi dhe anulimi i terminit, lista e pritjes.
- Recetat: shqyrtimi i ofertës së barnatores më të afërt (distancë në vijë ajrore) dhe miratimi atomik.
- Kodi i tërheqjes në barnatore dhe njoftimi kur receta është gati.
- Porosi dhe kërkesa për barna te barnatoret.
- Raportet elektronike të vizitës dhe printimi në PDF.
- Mjeku Smart: Dosja ime, Terapia, Kujdesi, Shpenzimet (rregulla lokale, jo AI), ndarja e dosjes me mjekun.
- Harta e Kosovës (Leaflet/OSM, 38 komuna), GPS, mesazhet, njoftimet, ditari privat.

### Mjeku
- Paneli: kërkesat për termin, termine sot, konfirmim dhe anulim.
- Raporte sipas specializimit (53 profile në `specialties.js`/`reports.js`) dhe receta me disa artikuj.
- Orari, shërbimet dhe ditët e bllokuara.
- Mjeku Smart: Radha, Dosja, Kërkesat, Analiza; dosja e ndarë e pacientit (vetëm me vizitë të konfirmuar ose të kryer).
- Detyrat mes profesionistëve, mesazhet, skanimi i barkodit.

### Barnatorja
- Inventari me çmime dhe sasi, stoku i ulët, shtimi i produkteve.
- Recetat e miratuara: përgatitja, “gati”, dorëzimi me kod tërheqjeje.
- Porositë dhe kërkesat e pacientëve.
- Transferimet e stokut mes barnatoreve të verifikuara, me miratim.
- Mjeku Smart: Furnizimi, Seritë, Porositë, Financat; dokumentet e barnatores.

### Operatori
- `npm run verify -- <email> <doctor|pharmacy> [verified|rejected|pending]`, me rresht në `audit_logs` dhe njoftim për profesionistin.

## 3. Skema e databazës

| Migrimi | Ndryshimi |
|---|---|
| `001_base.sql` | `accounts`, `sessions`, `resets`, `visits` (indekse unike për orarin e mjekut dhe pacientit), `inventory` (`amount ≥ 0`), `rx`, `lines`, `events`, `journal`, `messages` |
| `002_verification_audit_sessions.sql` | `accounts.verification`, `created`, `email_verified`; sesionet me `id`, `created`, `last_seen`, `agent`; `email_verifications`, `login_history`, `audit_logs` |
| `003_idempotency.sql` | `idempotency_keys` |
| `004_v16.sql` | `ui16` (preferencat dhe të dhënat Smart), `reports16`, `pickup16`, `orders16`, `requests16`, `tasks16`, `waiting16`, `sharing16`, `transfers16` |

Migrimet ekzekutohen një herë secila dhe regjistrohen te `schema_migrations`. Me `MIGRATE=off` serveri refuzon një databazë me migrime në pritje; ato zbatohen me `npm run migrate`. Diagrami ER dhe rregullat janë te `DATABASE-SCHEMA.md`.

## 4. Instalimi lokal

Kërkohet Node.js 24 LTS. Të gjitha komandat ekzekutohen brenda `mjeku-v16/`.

```sh
cd mjeku-v16
npm ci
npm start            # http://localhost:3000, PGlite te ./data
```

Prova me tri role fiktive, pa regjistrim:

```sh
npm run prova        # http://127.0.0.1:4189/?role=patient | doctor | pharmacy
```

PostgreSQL i jashtëm: kopjo `.env.example` si `.env` dhe cakto `DATABASE_URL` për një databazë të re. Docker: `DB_PASSWORD` në `.env`, pastaj `docker compose up --build`.

Mobile: `npm run mobile -- https://adresa-e-serverit` dhe `npx cap open android` (Android Studio) ose `npx cap open ios` (Mac me Xcode).

## 5. Testimi

```sh
cd mjeku-v16
npm ci
npm test
```

Rezultati në këtë transferim (Windows 10, Node 24.15.0, PGlite): **15 teste, 15 kaluan, 0 dështuan, 0 u anashkaluan**, rreth 227 sekonda.

| Skedari | Çfarë mbulon |
|---|---|
| `account.test.js` | Migrimet, sesionet, fjalëkalimi, verifikimi profesional dhe i email-it, audit log, përmirësimi i skemës së vjetër |
| `flow.test.js` | Tri role, izolimi, rezervimet njëkohësisht, rikthimi, qëndrueshmëria |
| `migrate.test.js` | `MIGRATE=off` dhe `npm run migrate` |
| `preview.test.js` | Prova lokale, kufizimi në loopback, mungesa e hyrjes prove në serverin normal |
| `ui.test.js` | Regjistrimi dhe profili në web me jsdom |
| `v16.test.js` | Privatësia, ndarja, detyrat, raportet, orari, rezervimet dhe inventari i v16 |

Me PostgreSQL: `TEST_DATABASE_URL=postgresql://... npm test` (databazë prove e veçantë).

## 6. Integrimi me projektin ekzistues

Projekti ekzistues në rrënjë është Expo Router (React Native 0.88, Expo SDK 58) me Supabase (RLS, funksione SQL, `src/data/api.ts` me çelës demo/supabase). Mjeku v16 është stack i veçantë: Express + PostgreSQL + PWA/Capacitor. Të dy mbulojnë të njëjtat role, kështu që integrimi duhet vendosur bashkërisht. Mundësitë:

1. **Referencë dhe demo (gjendja e këtij PR-je).** `mjeku-v16/` mbetet i pavarur, me `package.json`, testet dhe deploy-in e vet. Nuk ndikon në build-in Expo, as në lint/tsc të rrënjës.
2. **Bartja e UI/UX v16 në Expo.** Ekranet e v16 (Ballina me “Në fokus”, Mjeku Smart, kartat e statistikave, shiriti i poshtëm me “Veprime”) rindërtohen si komponentë në `src/components` dhe `src/app/{patient,doctor,pharmacy}`, mbi `src/data/api.ts` ekzistues.
3. **Bartja e logjikës së serverit në Supabase.** Konceptet përputhen:

   | v16 | Supabase ekzistues |
   |---|---|
   | `accounts` (rol) | `profiles`, `doctors`, `pharmacies`, `provider_licenses` |
   | `visits` | `appointments`, `doctor_hours`, `doctor_time_off` |
   | `inventory`, `transfers16` | `pharmacy_stock`, `inventory_movements` |
   | `rx`, `lines`, `pickup16` | `reservations` (me kod marrjeje) |
   | `requests16` | `medicine_requests`, `request_targets` |
   | `events` | `notifications`, `push_devices` |
   | `audit_logs` | `audit_logs` |
   | `reports16`, `ui16` (Smart), `tasks16`, `waiting16`, `sharing16`, `orders16` | Nuk ekzistojnë: do të duheshin tabela të reja me RLS |

4. **Ruajtja e Express si backend alternativ.** `src/data/api.ts` mund të marrë një burim të tretë (`EXPO_PUBLIC_DATA_SOURCE=v16`) që thërret `GET /api/state` dhe `POST /api/:action`. Kjo kërkon më pak punë, por mban dy backend-e.

Rekomandimi për diskutim: opsioni 1 tani, pastaj 2 + 3 ekran pas ekrani, që të mbetet një backend (Supabase) dhe një aplikacion (Expo).

## 7. Kufizimet aktuale

- Nuk është sistem klinik i certifikuar; identiteti i pacientit nuk verifikohet dhe licenca kontrollohet nga operatori jashtë aplikacionit.
- Mjeku Smart përdor rregulla lokale, jo AI. Push kur aplikacioni është i mbyllur mungon (kërkon Firebase/APNs).
- Rifreskimi bëhet çdo 15 sekonda, pa WebSocket; `/api/state` kthen gjendjen e plotë.
- Pjesë të `web/demo/` (llogaritë lokale, disa mjete Smart) mbeten në `localStorage` dhe nuk sinkronizohen.
- Harta shfaq emra realë biznesesh nga OSM; stoku dhe çmimet e demos janë fiktive.
- Build-et Android dhe iOS nuk janë provuar në këtë transferim (mungon Android SDK dhe Mac me Xcode).
- `npm audit`: 5 cenueshmëri të larta, të gjitha nga `plist` përmes `@capacitor/cli` (mjet build-i, jo runtime i serverit). Rregullimi i propozuar nga npm është downgrade i pavlefshëm, prandaj nuk u aplikua.
- Plani i mëtejshëm është te `IMPLEMENTATION-PLAN.md`, `PROGRESS.md` dhe `PROJECT-AUDIT.md`.

## 8. Sekretet

Në PR nuk ka `.env`, fjalëkalime, API keys, kredenciale Neon/Render/SMTP, tokenë, `node_modules`, databaza lokale apo të dhëna personale. `.env.example` ka vetëm vlera shembull (`USER:PASSWORD@HOST`, `example.org`). `render.yaml` i shënon sekretet me `sync: false`. Skanimi për çelësa (GitHub, AWS, Google, Neon, SMTP, private keys) nuk gjeti asgjë.
