# Mjeku — Roadmap dhe Arkitektura e Platformës Mobile-First

> **ROADMAP teknik dhe funksional i propozuar · Versioni 1.0 · Nëntor 2026**  
> **Statusi:** Projekt në zhvillim. Funksionalitetet dhe teknologjitë e backend-it të përshkruara më poshtë janë **planifikim**, jo deklarim se janë implementuar.

## Përmbajtja

1. [Vizioni dhe qëllimi](#1-vizioni-dhe-qëllimi)
2. [Aktorët dhe përvoja mobile](#2-aktorët-dhe-përvoja-mobile)
3. [Fushëveprimi dhe 170 Use Cases](#3-fushëveprimi-dhe-170-use-cases)
4. [Arkitektura e përgjithshme](#4-arkitektura-e-përgjithshme)
5. [Stack-u teknologjik](#5-stack-u-teknologjik)
6. [Struktura e repository-t](#6-struktura-e-repository-t)
7. [Clean Architecture brenda moduleve](#7-clean-architecture-brenda-moduleve)
8. [Modulet e backend-it](#8-modulet-e-backend-it)
9. [Databaza dhe integriteti](#9-databaza-dhe-integriteti)
10. [REST API dhe kontratat](#10-rest-api-dhe-kontratat)
11. [Rrjedhat kryesore të biznesit](#11-rrjedhat-kryesore-të-biznesit)
12. [Realtime dhe punët asinkrone](#12-realtime-dhe-punët-asinkrone)
13. [Siguria, privatësia dhe autorizimi](#13-siguria-privatësia-dhe-autorizimi)
14. [AI, OCR dhe funksionet shëndetësore](#14-ai-ocr-dhe-funksionet-shëndetësore)
15. [Testimi dhe cilësia](#15-testimi-dhe-cilësia)
16. [Deployment dhe operimi](#16-deployment-dhe-operimi)
17. [Roadmap-i i implementimit](#17-roadmap-i-i-implementimit)
18. [Bashkëpunimi në Git](#18-bashkëpunimi-në-git)
19. [Vendimet arkitekturore](#19-vendimet-arkitekturore)
20. [Kufijtë e MVP-së dhe hapat e ardhshëm](#20-kufijtë-e-mvp-së-dhe-hapat-e-ardhshëm)

---

## 1. Vizioni dhe qëllimi

**Mjeku** është një platformë mobile-first për Kosovën që synon të lidhë **pacientët, mjekët, klinikat dhe barnatoret**. Përdoruesi mund të kërkojë mjekë sipas specializimit dhe lokacionit, të rezervojë termine, të kërkojë barna dhe të shohë barnatoret që raportojnë disponueshmëri.

Vizioni afatgjatë përfshin edhe radhë në kohë reale, listë pritjeje për termine të liruara, skanim me kamerë, njoftime, kujdes familjar, karta emergjente, konsulta me video dhe asistencë të kufizuar AI.

**Parimet e produktit:**

- **Mobile-first:** veprimet kryesore të përfundohen me pak prekje.
- **Praktik për Kosovën:** qytetet, lokacionet, klinikat dhe barnatoret vendore.
- **I besueshëm:** statuset e termineve dhe stokut vijnë nga serveri; informacioni i barnatores etiketohet si *i raportuar*.
- **Privatësi sipas dizajnit:** minimumi i të dhënave personale dhe leje eksplicite për sensorë e të dhëna të ndjeshme.
- **Zhvillim gradual:** prototip demonstrativ fillimisht, integrime reale pas verifikimit.

## 2. Aktorët dhe përvoja mobile

### 2.1 Aktorët

| Aktori | Përgjegjësitë kryesore |
|---|---|
| Vizitori | Kërkimi publik i mjekëve, barnave dhe barnatoreve |
| Pacienti | Profili, rezervimet, preferencat, kërkesat për barna |
| Mjeku | Profili profesional, orari, terminet |
| Punonjësi/menaxheri i barnatores | Profili, inventari, kërkesat për barna |
| Personeli/menaxheri i klinikës | Check-in, radhët dhe menaxhimi i rezervimeve sipas autorizimit |
| Administratori | Verifikimi i profesionistëve, katalogët dhe auditimi |
| Sistemi | Njoftime, skadime ofertash, kontrolle automatike |

### 2.2 Funksionalitete native që e dallojnë nga web-i

| Funksionaliteti | Vlera | Integrimi i mundshëm |
|---|---|---|
| Smart GPS | Mjekë/barnatore afër dhe navigim | Expo Location, harta |
| Scan & Find | Kërkim bari nga barkodi | Expo Camera |
| Photo Search / Prescription Scan | Nxjerrje teksti dhe përputhje me katalogun | Kamera, OCR, konfirmim njerëzor |
| Push reminders | Kujtesa dhe përditësime të rezervimeve | Expo Notifications |
| Biometric Quick Access | Rihapje e sesionit me autentikim lokal | LocalAuthentication, SecureStore |
| QR Check-in | Konfirmim ardhjeje në klinikë | Kamera, QR, verifikim në server |
| Calendar Integration | Shtimi i terminit në kalendar | Expo Calendar |
| Offline Appointment Pass | Shfaqje e të dhënave të ruajtura pa rrjet | Cache lokal |
| One-Tap Call | Telefonim i klinikës | Linking / telefonata |
| Voice Search | Kërkim me zë | Mikrofon / shërbim transkriptimi |
| Home Screen Widget | Termini në ekranin kryesor | Integrim native; mund të kërkojë development build |
| Haptic Feedback | Konfirmim i prekshëm | Expo Haptics |
| Medical SOS | Telefonatë emergjente dhe ndarje lokacioni me konfirmim | GPS, telefonatë, share |
| Medical ID | Kartë emergjente me të dhëna të zgjedhura | QR, cache, kontrolle privatësie |
| Smart Medication | Kujtesa për orar të dhënë nga profesionisti | Njoftime lokale |
| Live Queue | Statusi i radhës në klinikë | WebSocket, push |
| Smart Waitlist | Njoftim kur lirohet termin | Backend jobs, push |
| Family Care | Rezervime për persona të autorizuar | Leje dhe marrëdhënie familjare |
| Wearables | Shfaqje e të dhënave me pëlqim | HealthKit / Health Connect |
| Video Consultation | Konsultë e rezervuar me mjek | WebRTC / ofrues video |

> Disa aftësi ekzistojnë edhe në web, por integrimi me pajisjen është arsyeja e projektimit mobile-first. Expo Go nuk mbështet domosdoshmërisht çdo integrim native; për disa nevojitet **development build**.

## 3. Fushëveprimi dhe 170 Use Cases

Katalogu funksional i planifikuar ka **16 module dhe 170 Use Cases**. ID-të ruhen të pandryshuara.

| Moduli | Intervali | Fusha |
|---|---|---|
| 1 | UC-001–010 | Autentikimi dhe llogaritë |
| 2 | UC-011–020 | Profili i pacientit |
| 3 | UC-021–030 | Kërkimi dhe zbulimi i mjekëve |
| 4 | UC-031–040 | Rezervimi i termineve |
| 5 | UC-041–050 | Paneli i mjekut |
| 6 | UC-051–060 | Barnatoret dhe lokacioni |
| 7 | UC-061–070 | Kërkimi i barnave |
| 8 | UC-071–080 | Paneli i barnatores |
| 9 | UC-081–090 | Njoftimet |
| 10 | UC-091–100 | Administrimi dhe verifikimi |
| 11 | UC-101–110 | Siguria dhe proceset automatike |
| 12 | UC-111–130 | Mobile Native Experience |
| 13 | UC-131–140 | Emergency & Medical Identity |
| 14 | UC-141–150 | AI & Smart Medication |
| 15 | UC-151–160 | Smart Clinic & Telemedicine |
| 16 | UC-161–170 | Family & Connected Health |

### 3.1 Lista e plotë e Use Cases

<details>
<summary><strong>UC-001–UC-020: Identiteti dhe profili</strong></summary>

- UC-001 Regjistrimi i pacientit
- UC-002 Regjistrimi i mjekut
- UC-003 Regjistrimi i barnatores
- UC-004 Kyçja në sistem
- UC-005 Dalja nga sistemi
- UC-006 Rikuperimi i fjalëkalimit
- UC-007 Verifikimi i emailit
- UC-008 Ndryshimi i fjalëkalimit
- UC-009 Menaxhimi i sesioneve
- UC-010 Çaktivizimi i llogarisë
- UC-011 Shikimi i profilit
- UC-012 Përditësimi i të dhënave personale
- UC-013 Ndryshimi i fotografisë
- UC-014 Zgjedhja e qytetit
- UC-015 Menaxhimi i preferencave
- UC-016 Shikimi i termineve të ardhshme
- UC-017 Shikimi i historikut të termineve
- UC-018 Ruajtja e mjekëve të preferuar
- UC-019 Largimi i mjekut nga të preferuarit
- UC-020 Menaxhimi i njoftimeve
</details>

<details>
<summary><strong>UC-021–UC-040: Mjekët dhe terminet</strong></summary>

- UC-021 Shfaqja e listës së mjekëve
- UC-022 Kërkimi sipas emrit
- UC-023 Filtrimi sipas specializimit
- UC-024 Filtrimi sipas qytetit
- UC-025 Kërkimi i mjekëve afër përdoruesit
- UC-026 Filtrimi sipas disponueshmërisë
- UC-027 Shikimi i profilit të mjekut
- UC-028 Shikimi i klinikave ku punon mjeku
- UC-029 Shikimi i orarit të mjekut
- UC-030 Renditja e rezultateve sipas distancës
- UC-031 Shikimi i termineve të lira
- UC-032 Zgjedhja e datës së vizitës
- UC-033 Zgjedhja e orës së vizitës
- UC-034 Konfirmimi i rezervimit
- UC-035 Shikimi i detajeve të terminit
- UC-036 Anulimi i terminit
- UC-037 Kërkesa për ndryshimin e terminit
- UC-038 Shikimi i statusit të rezervimit
- UC-039 Parandalimi i rezervimeve të dyfishta
- UC-040 Dërgimi i konfirmimit të rezervimit
</details>

<details>
<summary><strong>UC-041–UC-060: Mjeku, barnatoret dhe lokacioni</strong></summary>

- UC-041 Shikimi i panelit të mjekut
- UC-042 Përditësimi i profilit profesional
- UC-043 Menaxhimi i specializimeve
- UC-044 Menaxhimi i klinikave ku punon
- UC-045 Caktimi i orarit të punës
- UC-046 Bllokimi i intervaleve të padisponueshme
- UC-047 Shikimi i rezervimeve
- UC-048 Konfirmimi i kërkesës për termin
- UC-049 Refuzimi i kërkesës për termin
- UC-050 Shënimi i terminit si i përfunduar
- UC-051 Shfaqja e barnatoreve
- UC-052 Kërkimi i barnatores sipas emrit
- UC-053 Filtrimi sipas qytetit
- UC-054 Shfaqja e barnatoreve afër
- UC-055 Shikimi i barnatoreve në hartë
- UC-056 Shikimi i profilit të barnatores
- UC-057 Shikimi i orarit të punës
- UC-058 Shikimi i informacionit të kontaktit
- UC-059 Hapja e udhëzimeve të navigimit
- UC-060 Filtrimi sipas barnatoreve të hapura
</details>

<details>
<summary><strong>UC-061–UC-080: Barnat dhe inventari</strong></summary>

- UC-061 Kërkimi i barit sipas emrit
- UC-062 Shikimi i katalogut të barnave
- UC-063 Shikimi i detajeve të barit
- UC-064 Shikimi i barnatoreve që raportojnë stok
- UC-065 Filtrimi i disponueshmërisë sipas qytetit
- UC-066 Renditja sipas distancës
- UC-067 Shikimi i kohës së përditësimit të stokut
- UC-068 Dërgimi i kërkesës për bar
- UC-069 Shikimi i përgjigjeve të barnatoreve
- UC-070 Anulimi i kërkesës për bar
- UC-071 Shikimi i panelit të barnatores
- UC-072 Përditësimi i profilit të barnatores
- UC-073 Menaxhimi i orarit të punës
- UC-074 Shtimi i barit në inventar
- UC-075 Përditësimi i sasisë në stok
- UC-076 Shënimi i barit si i padisponueshëm
- UC-077 Kërkimi brenda inventarit
- UC-078 Shikimi i kërkesave të pacientëve
- UC-079 Përgjigjja ndaj kërkesës për bar
- UC-080 Shikimi i historikut të përditësimeve
</details>

<details>
<summary><strong>UC-081–UC-110: Njoftimet, administrimi dhe siguria</strong></summary>

- UC-081 Marrja e njoftimit për rezervim
- UC-082 Marrja e njoftimit për anulim
- UC-083 Marrja e kujtesës për termin
- UC-084 Njoftimi i mjekut për rezervim të ri
- UC-085 Njoftimi i barnatores për kërkesë të re
- UC-086 Njoftimi i pacientit për përgjigjen e barnatores
- UC-087 Shikimi i listës së njoftimeve
- UC-088 Shënimi i njoftimit si i lexuar
- UC-089 Menaxhimi i preferencave të njoftimeve
- UC-090 Hapja e ekranit përkatës nga njoftimi
- UC-091 Kyçja e administratorit
- UC-092 Shikimi i panelit administrativ
- UC-093 Shikimi i përdoruesve
- UC-094 Verifikimi i profilit të mjekut
- UC-095 Verifikimi i barnatores
- UC-096 Refuzimi i kërkesës për verifikim
- UC-097 Pezullimi i llogarisë
- UC-098 Menaxhimi i specializimeve
- UC-099 Menaxhimi i katalogut të barnave
- UC-100 Shikimi i audit logs
- UC-101 Kontrolli i aksesit sipas rolit
- UC-102 Kontrolli i pronësisë së burimeve
- UC-103 Validimi i të dhënave hyrëse
- UC-104 Mbrojtja kundër rezervimeve të dyfishta
- UC-105 Regjistrimi i veprimeve kritike
- UC-106 Skadimi dhe rifreskimi i sesioneve
- UC-107 Trajtimi i gabimeve të API
- UC-108 Sinkronizimi i të dhënave
- UC-109 Kufizimi i kërkesave të përsëritura
- UC-110 Ruajtja e privatësisë së lokacionit
</details>

<details>
<summary><strong>UC-111–UC-130: Mobile Native Experience</strong></summary>

- UC-111 Marrja e lokacionit aktual me lejen e përdoruesit
- UC-112 Kërkimi i mjekëve dhe barnatoreve sipas GPS
- UC-113 Hapja e navigimit drejt klinikës
- UC-114 Skanimi i barkodit të barit
- UC-115 Fotografimi dhe identifikimi i paketimit të barit
- UC-116 Marrja e push notifications
- UC-117 Hapja e rezervimit nga njoftimi
- UC-118 Aktivizimi i hyrjes biometrike
- UC-119 Gjenerimi i QR për termin
- UC-120 Skanimi dhe verifikimi i QR në klinikë
- UC-121 Shtimi i terminit në kalendar
- UC-122 Shikimi offline i terminit
- UC-123 Telefonimi i klinikës me një prekje
- UC-124 Ndarja e lokacionit të klinikës
- UC-125 Kërkimi i mjekut ose barit me zë
- UC-126 Krijimi i shkurtoreve për veprime të shpeshta
- UC-127 Kujtesa për nisjen drejt klinikës
- UC-128 Njoftimi kur një bar raportohet sërish në stok
- UC-129 Shfaqja e terminit në Home Screen Widget
- UC-130 Konfirmimi i veprimeve me haptic feedback
</details>

<details>
<summary><strong>UC-131–UC-150: Emergency, AI dhe barna</strong></summary>

- UC-131 Aktivizimi i Medical SOS
- UC-132 Telefonimi i urgjencës
- UC-133 Ndarja e lokacionit me kontaktin emergjent
- UC-134 Regjistrimi i kontakteve emergjente
- UC-135 Krijimi i kartës Medical ID
- UC-136 Përditësimi i kartës Medical ID
- UC-137 Gjenerimi i QR të kartës emergjente
- UC-138 Shfaqja offline e kartës emergjente
- UC-139 Menaxhimi i të dhënave të dukshme në emergjencë
- UC-140 Regjistrimi i historikut të veprimeve SOS
- UC-141 Përshkrimi i nevojës shëndetësore me tekst
- UC-142 Përshkrimi i nevojës shëndetësore me zë
- UC-143 Sugjerimi i specializimeve për kërkim
- UC-144 Identifikimi i shenjave paralajmëruese
- UC-145 Skanimi i recetës me kamerë
- UC-146 Nxjerrja e tekstit nga receta
- UC-147 Konfirmimi i barnave të identifikuara
- UC-148 Regjistrimi i orarit të barnave
- UC-149 Marrja e kujtesës për barna
- UC-150 Shënimi i marrjes së barit
</details>

<details>
<summary><strong>UC-151–UC-170: Smart Clinic, telemjekësi dhe familja</strong></summary>

- UC-151 Regjistrimi në listën e pritjes
- UC-152 Njoftimi për termin të liruar
- UC-153 Rezervimi i terminit të liruar
- UC-154 Shikimi i statusit të radhës
- UC-155 Marrja e përditësimeve të radhës
- UC-156 Check-in pranë klinikës
- UC-157 Rezervimi i konsultës me video
- UC-158 Fillimi i konsultës me video
- UC-159 Menaxhimi i lejeve të kamerës dhe mikrofonit
- UC-160 Mbyllja e konsultës
- UC-161 Krijimi i profilit familjar të autorizuar
- UC-162 Menaxhimi i anëtarëve të familjes
- UC-163 Rezervimi i terminit për anëtarin e familjes
- UC-164 Menaxhimi i lejeve të kujdestarit
- UC-165 Marrja e kujtesave familjare
- UC-166 Lidhja me platformën shëndetësore të pajisjes
- UC-167 Dhënia e lejes për të dhënat e aktivitetit
- UC-168 Shikimi i matjeve të importuara
- UC-169 Revokimi i lejeve për të dhënat shëndetësore
- UC-170 Eksportimi i të dhënave të zgjedhura
</details>

**Shënim:** Dokumentet e detajuara SRS për UC-001–020 janë hartuar konceptualisht. Për UC-021–170 kërkohen ende specifikimet individuale: aktorët, parakushtet, rrjedhat alternative, rregullat e biznesit, endpoint-et dhe kriteret e pranimit.

## 4. Arkitektura e përgjithshme

**Modeli i zgjedhur: Modular Monolith + Clean Architecture.** Një backend NestJS i vetëm, me module të ndara sipas domenit. Nuk përdorim microservices në MVP.

```mermaid
flowchart TB
    M[React Native / Expo Mobile]
    W[Next.js Admin / Professional Web]
    M -->|HTTPS REST / WebSocket| API[NestJS API Entry]
    W -->|HTTPS REST / WebSocket| API
    API --> SEC[Authentication / Authorization / Validation / Rate Limit]
    SEC --> CORE[Modular Monolith: Domain + Application Use Cases]
    CORE --> DB[(PostgreSQL + PostGIS)]
    CORE --> OBJ[(Private S3-compatible Storage)]
    CORE --> JOB[Workers / Redis - when needed]
    CORE --> EXT[Push / Email / OCR / Video / AI providers]
```

**Përgjegjësitë:**

- **Mobile:** UI, kamera, GPS, biometria lokale, cache, kalendari, njoftimet dhe navigimi.
- **Web:** administrim, verifikim dhe panele profesionale.
- **Backend:** autorizim, rezervime, stok, radhë, politika të biznesit dhe kontrata API.
- **Database:** burimi autoritativ i të dhënave dhe transaksioneve.
- **Workers:** dërgim asinkron njoftimesh, skadim ofertash, përpunim dokumentesh.

## 5. Stack-u teknologjik

| Shtresa | Teknologjia | Statusi |
|---|---|---|
| Mobile | React Native + Expo SDK 58 + TypeScript + Expo Router | Bazë ekzistuese e projektit |
| Backend | NestJS + TypeScript, Node.js LTS | E propozuar |
| API | REST + OpenAPI/Swagger | E propozuar |
| Realtime | WebSocket / Socket.IO | Faza e avancuar |
| ORM | Prisma | E propozuar |
| Database | PostgreSQL | E propozuar |
| Geo | PostGIS, SQL i parametrizuar kur nevojitet | E propozuar |
| Auth | JWT access + rotating refresh tokens | E propozuar |
| Passwords | Argon2id | E propozuar |
| Authorization | RBAC + kontrolle të burimit (ABAC/resource ownership) | E propozuar |
| Validation | NestJS DTO + class-validator | E propozuar |
| Jobs | BullMQ + Redis | Kur nevojiten punët asinkrone |
| Storage | S3-compatible private object storage | Kur nevojiten dokumentet |
| Logs | Pino | E propozuar |
| Observability | OpenTelemetry | Faza e prodhimit |
| Testing | Jest + Supertest | E propozuar |
| Web admin | Next.js | E propozuar |
| Deployment | Docker Compose, reverse proxy me TLS | E propozuar |

## 6. Struktura e repository-t

**Gjendja e njohur aktuale:** aplikacioni Expo ndodhet në rrënjë të repository-t. Struktura më poshtë është **objektivi arkitekturor**, jo lista e skedarëve që ekzistojnë sot. Nuk e zhvendosim frontend-in pa koordinim me ekipin.

```text
mjeku/
├── src/                         # Expo frontend ekzistues (për momentin)
│   ├── app/                     # Vetëm routes / layouts
│   ├── features/                # Doctors, appointments, pharmacy, ...
│   ├── components/              # UI të ripërdorshme
│   ├── services/                # API client, storage
│   ├── hooks/
│   ├── providers/
│   ├── theme/
│   ├── types/
│   └── mocks/                   # Demo data
├── backend/
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   ├── config/
│   │   ├── common/
│   │   │   ├── decorators/
│   │   │   ├── guards/
│   │   │   ├── filters/
│   │   │   ├── interceptors/
│   │   │   ├── pipes/
│   │   │   └── errors/
│   │   ├── infrastructure/
│   │   │   ├── database/
│   │   │   ├── cache/
│   │   │   ├── storage/
│   │   │   ├── messaging/
│   │   │   ├── email/
│   │   │   ├── push/
│   │   │   └── observability/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── patients/
│   │   │   ├── doctors/
│   │   │   ├── clinics/
│   │   │   ├── appointments/
│   │   │   ├── availability/
│   │   │   ├── pharmacies/
│   │   │   ├── medicines/
│   │   │   ├── inventory/
│   │   │   ├── locations/
│   │   │   ├── notifications/
│   │   │   ├── queues/
│   │   │   ├── waitlists/
│   │   │   ├── family/
│   │   │   ├── medical-id/
│   │   │   ├── medication-reminders/
│   │   │   ├── document-scanning/
│   │   │   ├── ai-assistant/
│   │   │   ├── telemedicine/
│   │   │   ├── integrations/
│   │   │   ├── administration/
│   │   │   └── audit/
│   │   └── health/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   ├── test/
│   │   ├── unit/
│   │   ├── integration/
│   │   └── e2e/
│   ├── Dockerfile
│   ├── compose.yaml
│   ├── .env.example
│   └── package.json
├── packages/
│   └── api-contracts/          # Kontrata/tipa të ndarë, nëse miratohet
└── docs/
    ├── architecture/
    ├── api/
    └── srs/
```

## 7. Clean Architecture brenda moduleve

Çdo modul ndahet logjikisht në katër shtresa:

1. **Presentation:** controller, DTO, serializim, HTTP status.
2. **Application:** use cases, orkestrimi, transaksionet dhe portet.
3. **Domain:** entitete, invarianta, rregulla biznesi dhe domain events.
4. **Infrastructure:** Prisma repositories, storage dhe adapterë të jashtëm.

**Rregulli i varësive:** domeni nuk importon NestJS, Prisma ose SDK të jashtme. Controller-i nuk përmban logjikë biznesi.

Shembull:

```text
backend/src/modules/appointments/
├── presentation/
│   ├── appointments.controller.ts
│   └── dto/
│       ├── create-appointment.dto.ts
│       └── appointment-response.dto.ts
├── application/
│   ├── use-cases/
│   │   ├── create-appointment.use-case.ts
│   │   ├── cancel-appointment.use-case.ts
│   │   └── get-my-appointments.use-case.ts
│   └── ports/
│       └── appointment.repository.ts
├── domain/
│   ├── appointment.entity.ts
│   ├── appointment-status.enum.ts
│   └── appointment.rules.ts
├── infrastructure/
│   └── prisma-appointment.repository.ts
└── appointments.module.ts
```

## 8. Modulet e backend-it

| Moduli | Përgjegjësia |
|---|---|
| Auth / Users | Regjistrimi, login, verifikimi, sesionet, rolet |
| Patients | Profili, preferencat, të preferuarit |
| Doctors / Clinics | Profilet, specializimet, lidhjet me klinikat |
| Availability | Orari, përjashtimet dhe slot-et e lira |
| Appointments | Rezervimet, anulimet, statuset dhe konfliktet |
| Pharmacies | Profilet, licencat, oraret, personeli |
| Medicines | Katalogu dhe identifikuesit e barnave |
| Inventory | Stoku dhe historiku i ndryshimeve |
| Locations | Kërkimet sipas qytetit dhe distancës |
| Notifications | Push, preferencat, delivery status |
| Queues / Waitlists | Radhët, ofertat për termine të liruara |
| Family | Marrëdhëniet familjare dhe lejet e kujdestarit |
| Medical ID | Karta emergjente dhe kontaktet |
| Medication Reminders | Oraret dhe regjistrimi i marrjes së barnave |
| Document Scanning | Ngarkimi i imazheve, OCR, përputhjet |
| AI Assistant | Orientim informativ me kufizime sigurie |
| Telemedicine | Sesionet dhe autorizimi për video |
| Integrations | Ofruesit e jashtëm dhe lidhjet me pajisjet |
| Administration | Verifikimi dhe menaxhimi i katalogëve |
| Audit | Gjurmët e veprimeve të rëndësishme |

Një modul backend mund të mbështesë disa Use Cases; një Use Case mund të përdorë disa module. Nuk krijohet nga një shërbim i veçantë për çdo UC.

## 9. Databaza dhe integriteti

### 9.1 Tabelat e planifikuara

| Domeni | Tabelat |
|---|---|
| Identiteti | `users`, `roles`, `user_roles`, `auth_sessions`, `verification_tokens`, `password_reset_tokens` |
| Pacientët | `patients`, `patient_preferences`, `favorite_doctors`, `notification_preferences` |
| Mjekët | `doctors`, `specializations`, `doctor_specializations`, `clinics`, `doctor_clinics` |
| Disponueshmëria | `doctor_schedules`, `schedule_exceptions` |
| Rezervimet | `appointments`, `appointment_status_history`, `appointment_checkins`, `waitlist_entries` |
| Barnatoret | `pharmacies`, `pharmacy_staff` |
| Barnat | `medicines`, `medicine_barcodes`, `pharmacy_inventory`, `inventory_movements`, `medicine_requests` |
| Njoftimet | `notifications`, `push_devices`, `notification_deliveries` |
| Familja | `family_memberships`, `guardian_permissions` |
| Shëndeti opsional | `medical_ids`, `emergency_contacts`, `medication_schedules`, `medication_intake_logs` |
| Dokumentet / AI | `documents`, `document_extractions` |
| Video / Integrimet | `video_consultations`, `consultation_participants`, `connected_health_consents`, `integration_connections` |
| Audit | `audit_logs` |

### 9.2 Marrëdhëniet dhe kufizimet

- `users` → `patients` / `doctors`: profile të lidhura me llogarinë.
- `doctors` ↔ `clinics`: marrëdhënie shumë-me-shumë.
- `patients` → `appointments`: një pacient mund të ketë shumë termine.
- `doctors` → `appointments`: një mjek mund të ketë shumë termine.
- `pharmacies` ↔ `medicines`: përmes `pharmacy_inventory`.
- `patients` ↔ `doctors`: përmes `favorite_doctors`, me unikësi `(patient_id, doctor_id)`.
- `family_memberships`: akses vetëm për marrëdhënie të autorizuara, jo automatikisht për çdo familjar.

**Integriteti kritik:**

- **Pa rezervime të dyfishta:** transaksion + kufizim i databazës kundër mbivendosjes së intervaleve aktive (p.sh. PostgreSQL exclusion constraint me `tstzrange` dhe `btree_gist` kur modeli e kërkon).
- **Kohët:** ruhen në UTC; shfaqen sipas zonës kohore të përdoruesit/klinikës.
- **Stoku:** përditësime atomike dhe historik lëvizjesh; moslejo sasi negative kur politika e ndalon.
- **Radhët:** numri dhe pozicioni caktohen në server.
- **Lokacioni:** PostGIS për klinika/barnatore; koordinatat e pacientit nuk ruhen vazhdimisht pa bazë të qartë.
- **Identiteti:** email i normalizuar dhe unik; tokenët ruhen vetëm si hash kur është e përshtatshme.
- **Migrimet:** të versionuara dhe të testuara; për PostGIS mund të nevojiten migrime SQL të personalizuara.

## 10. REST API dhe kontratat

Prefiksi i propozuar: **`/api/v1`**. API dokumentohet me OpenAPI dhe përgjigje të qëndrueshme gabimesh.

| Metoda | Endpoint | Qëllimi |
|---|---|---|
| POST | `/auth/register/patient` | Regjistrimi i pacientit |
| POST | `/auth/register/doctor` | Aplikimi i mjekut |
| POST | `/pharmacy-applications` | Aplikimi i barnatores |
| POST | `/auth/login` | Kyçja |
| POST | `/auth/refresh` | Rifreskimi i sesionit |
| POST | `/auth/logout` | Dalja |
| POST | `/auth/forgot-password` | Kërkesë rikuperimi |
| POST | `/auth/reset-password` | Vendosja e fjalëkalimit të ri |
| POST | `/auth/verify-email` | Verifikimi i emailit |
| GET | `/patients/me` | Profili personal |
| PATCH | `/patients/me` | Përditësimi i profilit |
| GET | `/doctors` | Kërkimi dhe filtrimi |
| GET | `/doctors/:id` | Profili i mjekut |
| GET | `/doctors/:id/availability` | Terminet e lira |
| POST | `/appointments` | Rezervim i ri |
| GET | `/appointments/me` | Terminet e pacientit |
| POST | `/appointments/:id/cancel` | Anulim |
| GET | `/pharmacies/nearby` | Barnatoret sipas distancës |
| GET | `/medicines/search` | Kërkim i barnave |
| GET | `/medicines/:id/availability` | Stoku i raportuar |
| POST | `/medicine-requests` | Kërkesë për bar |
| POST | `/medicine-scans` | Përpunim i skanimit |
| POST | `/appointments/:id/checkin` | Check-in në klinikë |
| GET | `/queues/:id` | Gjendja e radhës |
| POST | `/waitlists` | Hyrje në listën e pritjes |
| GET | `/family/members` | Anëtarët e autorizuar |
| POST | `/medical-id` | Karta emergjente |
| POST | `/medication-schedules` | Orari i barnave |
| POST | `/consultations` | Konsultë me video |
| POST | `/devices/push-tokens` | Regjistrimi i pajisjes |

**Shembull përgjigjeje të suksesshme:**

```json
{
  "id": "appointment-uuid",
  "status": "CONFIRMED",
  "doctorId": "doctor-uuid",
  "clinicId": "clinic-uuid",
  "startsAt": "2026-11-12T09:00:00Z",
  "endsAt": "2026-11-12T09:30:00Z"
}
```

**Shembull konflikti:**

```json
{
  "statusCode": 409,
  "code": "APPOINTMENT_SLOT_UNAVAILABLE",
  "message": "Termini nuk është më i lirë."
}
```

**Kontratat:** DTO të validuara, pagination, filtering, status codes, error codes dhe kontroll pronësie për çdo burim privat. Endpoint-et më sipër janë propozime dhe duhen finalizuar para kodimit.

## 11. Rrjedhat kryesore të biznesit

### 11.1 Rezervimi i terminit

1. Pacienti kërkon mjekun dhe klinikën.
2. Frontend-i shfaq intervalet e disponueshme.
3. Pacienti zgjedh datën dhe orën.
4. `AppointmentsController` validon kërkesën.
5. `CreateAppointmentUseCase` kontrollon rregullat dhe autorizimin.
6. Databaza kryen transaksionin dhe refuzon konfliktet.
7. Rezervimi ruhet me statusin përkatës.
8. Njoftimi planifikohet jashtë rrjedhës kritike të rezervimit.
9. Pacienti merr rezultatin.

**Rregull:** dështimi i push notification nuk duhet ta zhbëjë rezervimin e suksesshëm.

### 11.2 Kërkimi i barit me barkod ose fotografi

1. Pacienti skanon barkodin ose fotografon paketimin.
2. Klienti dërgon barkodin/imazhin.
3. Backend-i bën lookup në katalog ose OCR.
4. Sistemi propozon përputhje, jo diagnozë.
5. Përdoruesi konfirmon produktin.
6. API kërkon barnatoret me stok të raportuar.
7. Klienti shfaq distancën dhe kohën e përditësimit.

### 11.3 Smart Waitlist

1. Pacienti regjistrohet në listë pritjeje.
2. Një termin lirohet.
3. Backend-i përzgjedh kandidatët sipas politikës.
4. Krijohet ofertë me afat skadimi.
5. Dërgohet njoftim.
6. Pacienti pranon ofertën.
7. Serveri verifikon në transaksion që oferta dhe termini janë ende të vlefshëm.
8. Krijohet rezervimi; ofertat konkurruese nuk mund të konfirmojnë të njëjtin slot.

### 11.4 Live Queue

1. Klinika krijon/menaxhon radhën.
2. Pacienti regjistrohet ose bën check-in.
3. Backend-i cakton pozicionin.
4. Ndryshimet publikohen si evente realtime.
5. Klienti rifreskon gjendjen autoritative pas reconnect.

### 11.5 Regjistrimi i barnatores dhe përditësimi i stokut

1. Përfaqësuesi aplikon me të dhënat e barnatores.
2. Administratori verifikon dokumentet dhe autorizimin.
3. Personeli i autorizuar shton produkte në inventar.
4. Çdo ndryshim regjistrohet me kohë dhe autor.
5. Kërkimi publik shfaq stokun si **disponueshmëri të raportuar**, jo garanci.

## 12. Realtime dhe punët asinkrone

**WebSocket** përdoret vetëm aty ku përditësimi i menjëhershëm sjell vlerë: radhët, statusi i rezervimeve dhe ofertat e listës së pritjes.

Evente të propozuara:

```text
queue.position.updated
queue.estimated_wait.updated
appointment.status.changed
waitlist.offer.created
waitlist.offer.expired
```

- Gateway verifikon JWT dhe autorizimin për rooms.
- Eventet nuk zëvendësojnë databazën; pas reconnect përdoret REST për sinkronizim.
- Push/email përpunohen asinkronisht; për besueshmëri mund të përdoret **transactional outbox** dhe worker me retries/idempotency.
- **Redis + BullMQ** shtohen kur ka nevojë reale për jobs të qëndrueshme, jo domosdoshmërisht ditën e parë.

## 13. Siguria, privatësia dhe autorizimi

### 13.1 Rolet e propozuara

```text
GUEST
PATIENT
DOCTOR
PHARMACY_STAFF
PHARMACY_MANAGER
CLINIC_STAFF
CLINIC_MANAGER
ADMIN
SUPER_ADMIN
```

**RBAC nuk mjafton:** një mjek nuk ka automatikisht akses në rezervimet e të gjithë mjekëve; një punonjës barnatoreje mund të ndryshojë vetëm inventarin e barnatores ku është autorizuar. Çdo kërkesë private kontrollon identitetin, rolin, marrëdhënien dhe pronësinë.

### 13.2 Kontrollet minimale

- HTTPS/TLS në çdo mjedis jo-lokal.
- Hash i fjalëkalimeve me Argon2id.
- Access token me jetë të shkurtër dhe refresh token rotation/revocation.
- Tokenë të sesionit të ruajtur në mënyrë të sigurt në telefon.
- DTO validation, rate limiting, mbrojtje nga IDOR dhe kontroll i përmbajtjes së skedarëve.
- Storage privat, URL të përkohshme për dokumente, auditim të aksesit të ndjeshëm.
- Enkriptim, backup dhe politikë të qartë të ruajtjes/fshirjes së të dhënave.
- Leje eksplicite për GPS, kamerë, mikrofon, njoftime dhe të dhëna nga wearable.
- Mosruajtje e panevojshme e koordinatave të pacientit.
- Verifikim profesional para publikimit të profilit si i verifikuar.

**Kujdes shëndetësor:** në MVP shmangim ruajtjen e diagnozave dhe historive të plota klinike. Për veçori si receta, Medical ID, AI dhe telemjekësia duhet vlerësim i veçantë ligjor, privatësie dhe sigurie para përdorimit real në Kosovë.

**SOS:** nuk premtohet dërgim automatik i ambulancës pa integrim zyrtar. Aplikacioni mund të ndihmojë me telefonatën dhe ndarjen e lokacionit me konfirmim.

## 14. AI, OCR dhe funksionet shëndetësore

```mermaid
flowchart TD
    INPUT[Text / Voice / Camera] --> VALID[Validation, Consent, Redaction]
    VALID --> ORCH[AI / OCR Orchestration]
    ORCH --> OCR[Document OCR]
    ORCH --> SEARCH[Catalog / Specialty Matching]
    ORCH --> SAFE[Safety Rules & Escalation]
    OCR --> REVIEW[Structured Result + User Confirmation]
    SEARCH --> REVIEW
    SAFE --> REVIEW
```

**Lejohen si objektiva:** lexim teksti nga paketimi/receta, sugjerim përputhjesh me katalogun, orientim i përgjithshëm drejt specializimeve dhe sinjalizim i kufizimeve të sistemit.

**Nuk duhet të automatizohen pa mbikëqyrje klinike të përshtatshme:** diagnoza, ndryshimi i dozave, rekomandimi i zëvendësimeve të barnave dhe vendime urgjente klinike. Përdoruesi konfirmon produktet e identifikuara nga OCR.

## 15. Testimi dhe cilësia

| Lloji | Objektivi |
|---|---|
| Unit | Domain rules dhe use cases |
| Integration | PostgreSQL, Prisma, transaksionet |
| API | Validimi, statuset, OpenAPI |
| Authorization | Role, pronësi, marrëdhënie klinike/familjare |
| Concurrency | Rezervime dhe oferta waitlist njëkohësisht |
| Realtime | WebSocket, reconnect, authorization |
| Security | Token expiry, rate limit, IDOR, uploads |
| E2E | Rrjedhat pacient → mjek → rezervim / barnatore |
| Operations | Backup dhe rikthim i testuar |

**Kriteret e cilësisë:** asnjë rezervim i dyfishtë, asnjë akses i paautorizuar, histori e gjurmueshme e stokut, API e dokumentuar, migrime të kontrolluara dhe teste para Pull Request.

## 16. Deployment dhe operimi

**Mjediset:** `development`, `staging`, `production`.

```mermaid
flowchart TD
    CLIENT[Mobile / Web] --> PROXY[Reverse Proxy + TLS]
    PROXY --> API[NestJS API Container]
    API --> DB[(PostgreSQL + PostGIS)]
    API --> S3[(Private Object Storage)]
    API -. when needed .-> REDIS[(Redis)]
    REDIS -. jobs .-> WORKER[Background Worker]
```

- Docker Compose për zhvillim dhe vendosjen fillestare.
- Databaza nuk ekspozohet publikisht.
- Secrets ruhen jashtë repository-t; `.env.example` vetëm me placeholder.
- Health/readiness checks, structured logs dhe metrika.
- Backup periodik, restore test dhe plan rikuperimi.
- CI/CD me lint, TypeScript, teste, migrime të kontrolluara dhe deployment të miratuar.
- Kubernetes/microservices vetëm nëse shkalla dhe kërkesat operacionale e justifikojnë.

## 17. Roadmap-i i implementimit

### Faza 1 — Foundation

- [ ] Krijimi i NestJS në `backend/`
- [ ] TypeScript, ESLint dhe formatimi
- [ ] PostgreSQL + PostGIS + Prisma
- [ ] Konfigurimi i environment dhe validimi
- [ ] Error handling, Swagger/OpenAPI, health endpoint
- [ ] Docker Compose dhe teste bazë

### Faza 2 — Identity & Profiles

- [ ] Users, roles, sessions
- [ ] Register, login, refresh, logout
- [ ] Patient profile API
- [ ] Doctor profile API
- [ ] Pharmacy registration/verification
- [ ] RBAC dhe resource-level authorization

### Faza 3 — Core Marketplace

- [ ] Clinics dhe specializations
- [ ] Doctor search + PostGIS
- [ ] Availability engine
- [ ] Appointment booking me concurrency control
- [ ] Pharmacy inventory
- [ ] Medicine search dhe requests

### Faza 4 — Mobile Features

- [ ] Push device registration
- [ ] Notification jobs
- [ ] Barcode lookup
- [ ] QR check-in
- [ ] Smart Waitlist
- [ ] Live Queue + WebSocket

### Faza 5 — Advanced Health

- [ ] Family permissions
- [ ] Medical ID dhe emergency contacts
- [ ] Medication reminders
- [ ] OCR + AI assistance me kontrolle sigurie
- [ ] Video consultation integration
- [ ] Connected health permissions

### Faza 6 — Production Readiness

- [ ] Security review
- [ ] Load/concurrency testing
- [ ] Audit dhe monitoring
- [ ] Backup/restore tests
- [ ] CI/CD
- [ ] Staging/production deployment

## 18. Bashkëpunimi në Git

Repository: `VocaDev/mjeku`.

| Branch | Përdorimi |
|---|---|
| `main` | Integrimi i miratuar |
| `ui/hata` | Puna e Hata-s |
| `ui/genti` | Puna e Gentianit |

Të dy zhvilluesit mund të punojnë në frontend dhe backend. Ndarja bëhet sipas **feature-ve**, me kontrata API të përbashkëta dhe Pull Requests të vogla.

**Rregulla:**

1. Puna e Hata-s bëhet vetëm në `ui/hata`, kurrë commit/push drejtpërdrejt në `main` ose `ui/genti`.
2. Para ndryshimeve në databazë ose kontrata API, harmonizohen migrimet dhe endpoint-et.
3. Çdo PR duhet të kalojë lint, TypeScript dhe testet përkatëse.
4. Nuk bëhet riorganizim masiv i strukturës Expo pa marrëveshje.
5. `.env`, secrets, tokenët dhe të dhënat reale të pacientëve nuk komitohen.

## 19. Vendimet arkitekturore

| ADR | Vendimi | Arsyeja |
|---|---|---|
| ADR-001 | NestJS + TypeScript | Konsistencë me frontend-in |
| ADR-002 | Modular Monolith + Clean Architecture | Thjeshtësi operacionale, kufij të qartë |
| ADR-003 | PostgreSQL + PostGIS | Integritet transaksional dhe geo-search |
| ADR-004 | Prisma + migrime të versionuara | Menaxhim i kontrolluar i skemës |
| ADR-005 | REST + OpenAPI | Kontrata të qarta për mobile/web |
| ADR-006 | WebSocket vetëm kur duhet | Shmang kompleksitetin e panevojshëm |
| ADR-007 | RBAC + resource-level policies | Mbrojtje përtej rolit |
| ADR-008 | Private S3-compatible storage | Dokumente dhe imazhe të kontrolluara |
| ADR-009 | Docker Compose fillimisht | Setup dhe deployment i thjeshtë |
| ADR-010 | Jo microservices në MVP | Ekip i vogël dhe transaksione të thjeshta |

## 20. Kufijtë e MVP-së dhe hapat e ardhshëm

### MVP i rekomanduar

1. Kërkimi i mjekëve sipas emrit, specializimit dhe qytetit.
2. Profili i mjekut dhe orari demonstrativ.
3. Rezervimi dhe anulimi i terminit.
4. Kërkimi i barnatoreve sipas qytetit/GPS.
5. Kërkimi i barnave dhe disponueshmëria e raportuar.
6. Skanimi i barkodit për lookup në katalog.
7. Njoftimet dhe kalendari, sipas kapaciteteve të platformës.

Për **prototipin universitar**, të dhënat mund të jenë të simuluara dhe rrjedhat të demonstrueshme. Për **produkt real**, kërkohen autentikim dhe autorizim të sigurt, verifikim i profesionistëve, të dhëna të besueshme, kontrolle ligjore dhe operim i sigurt.

