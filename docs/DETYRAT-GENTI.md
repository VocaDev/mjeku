# Detyrat e Gentit: aplikacioni mobile

**Përditësuar:** 8 nëntor 2026 · **Burimi:** vendimet te PR #1 (`docs/PROPOZIMI-001.md`). Vendimet janë të rëna dakord me Hatën; formalisht mbyllen kur ajo e miraton PR #1.

**Pjesa ime:** aplikacioni mobile (ekranet për të 4 rolet), lidhja e tij me Supabase dhe rishikimi i PR-ve të Hatës. Hata e udhëheq projektin dhe merr databazën dhe backend-in.

## Mund ta nis kurdo

Asgjë këtu nuk pret askënd: punohet me të dhëna demo, në `ui/genti`.

### 1. Ta bëj aplikacionin gati që Hata ta nisë vetë

- [ ] Ta provoj në iPhone me Expo Go: hyrja me email për të 3 rolet, tab bar-i, sheets, kërkimi në header, segmented control dhe modaliteti i errët.
- [ ] Të rregulloj çfarë nuk punon ose duket keq.
- [ ] Commit dhe push në `ui/genti`, dhe t'i shkruaj Hatës si ta nisë: `npm install`, `npx expo start` dhe llogaritë test te `.env.example`.

**Gati kur:** Hata e hap aplikacionin në telefonin e saj pa ndihmën time.

### 2. Rrjedha e re e rezervimit të barit

Sipas rregullave te seksioni 3 i PROPOZIMI-001.

- [x] Statuset: *pret konfirmimin* → *e konfirmuar* → *e marrë*; ose *e refuzuar*, *e anuluar*, *e skaduar*.
- [x] Barnatorja i sheh rezervimet e reja me "Konfirmo" dhe "Refuzo", te paneli dhe te tab-i Rezervimet.
- [x] Kur barnatorja konfirmon, copa mbahet për pacientin dhe nuk shfaqet më e lirë për të tjerët; nis numërimi i 2 orëve.
- [x] Pacientit i shfaqet kodi i marrjes pasi barnatorja e konfirmon.
- [x] Pacienti mund ta anulojë deri në dorëzim, dhe copa kthehet në stok.
- [x] Pas 2 orësh pa dorëzim, rezervimi skadon vetë dhe copa kthehet. Në demo e kontrollon aplikacioni; në backend do ta bëjë `pg_cron`-i i Hatës.
- [x] Dorëzimi me kod e nxjerr copën përfundimisht nga stoku.

Kodi aktual: `src/data/demo.ts`, `src/app/patient/reserve.tsx`, `src/app/pharmacy/(tabs)/reservations/`, `src/app/pharmacy/handover.tsx`, `src/components/status.tsx`.

**Gati kur:** të 6 rregullat punojnë në demo, nga ana e pacientit dhe e barnatores.

### 3. Një skedar i vetëm për të dhënat, dhe lista për Hatën

- [x] `src/data/api.ts`: ekranet lexojnë dhe shkruajnë vetëm përmes funksioneve këtu. Sot ato përdorin të dhënat demo; kur të vijë skema e Hatës, ndryshon vetëm ky skedar.
- [x] Funksionet: kërkimi i barit; barnatoret që e kanë dhe ato kujdestare; rezervo, konfirmo, refuzo, anulo, dorëzo; "Po kërkoj": dërgo, përgjigju, mbyll; stoku; mjekët, orari i lirë, cakto dhe anulo terminin, statusi i terminit; login-i: hyr me email + fjalëkalim, regjistrohu, dil.
- [x] `docs/NEVOJAT-E-APLIKACIONIT.md`: për çdo funksion, çfarë merr dhe çfarë kthen. Ia dërgoj Hatës si input për skemën dhe funksionet SQL; emrat dhe formën përfundimtare i vendos ajo.

**Gati kur:** asnjë ekran nuk e përdor `demo.ts` drejtpërdrejt, dhe Hata e ka marrë listën.

### 4. Ekranet që mungojnë nga MVP-ja

Me të dhëna demo; pamja sipas bordit të dizajnit (`design/mjeku-ui.html`).

- [x] Regjistrimi i barnatores dhe i mjekut, me ngarkimin e licencës. Profili mbetet "Në verifikim" derisa ta miratojë admini (MVP 9). Ngarkimi është i simuluar (demo).
- [x] Admini, roli i katërt: radha e verifikimit, kontrolli i licencës dhe katalogu i barnave (MVP 14 dhe 15), me një llogari test (`admin@mjeku.test`).
- [x] Mjeku cakton vetë ditët dhe orët e punës, në vend të orarit fiks 09:00–16:00 (MVP 13).
- [x] Barnatorja sheh historikun e ndryshimeve të stokut (MVP 12).
- [x] Njoftimet brenda aplikacionit (MVP 8). Push-i vjen me backend-in.
- [x] Login-i: regjistrimi i pacientit (emri, email-i, fjalëkalimi) dhe "Kam harruar fjalëkalimin" (demo: nuk dërgohet email).

Kodi: `src/app/admin/`, `src/app/register.tsx`, `src/app/forgot.tsx`, `src/app/doctor/(tabs)/hours/`, `src/app/pharmacy/stock-history.tsx`, `src/components/NotificationsScreen.tsx`. Të dhënat: `src/data/api.ts` dhe `docs/NEVOJAT-E-APLIKACIONIT.md`.

### 5. "Afër meje" dhe harta

- [ ] Leja për lokacionin (`expo-location`) dhe distancat nga pozita e vërtetë, me koordinata te barnatoret dhe te mjekët demo.
- [ ] Harta me barnatoret që e kanë barin (`react-native-maps`, që punon në Expo Go).

**Gati kur:** listat renditen sipas distancës nga ku ndodhem, dhe harta i tregon barnatoret.

## Pret Hatën

- [ ] Lidhja me projektin e saj Supabase (URL-ja dhe çelësi publik).
- [ ] Login-i i vërtetë me email + fjalëkalim për të gjitha rolet.
- [ ] Funksionet e `api.ts` kalojnë nga të dhënat demo te Supabase, pasi skema e saj të bëhet merge.
- [ ] Realtime për "Po kërkoj këtë bar" dhe njoftimet push.

## Nuk e prek: pjesa e Hatës

Skema, RLS, funksionet SQL dhe Edge Functions, migrimet, të dhënat demo në databazë dhe plani i punës (issues).

## Rregullat

- Punoj në `ui/genti`; në `main` hyn vetëm me PR që e rishikon Hata.
- Para çdo PR: `npx tsc --noEmit` dhe `npx expo lint`.
- Sekretet vetëm në `.env.local`; të dhënat demo janë të shpikura.
