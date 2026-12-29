# Veçoritë e mbetura para daljes në treg

Burimet janë dokumentet në `docs/`, propozimi i dizajnit v2 (§6 dhe §8, “Later”) dhe ekranet në `src/app/`. Funksionet më poshtë janë në kod. Migrimet dhe aplikacioni në modalitetin Supabase presin provën në staging.

Ekranet e katër roleve janë gati në dizajnin v4. Këtu janë vetëm gjërat që mbeten. Si provohet demo: [DEMO.md](DEMO.md).

## A. Gati në kod, pret provën

| Veçoria | Funksionet | Çfarë mbetet |
| --- | --- | --- |
| Push | `registerPushToken`, `unregisterPushToken` | Serveri është gati (Edge Function `send-push`, [udhëzuesi](BACKEND.md), pjesa 11), si dhe regjistrimi pas hyrjes dhe hapja e ekranit (`src/lib/pushDevice.ts`). Mbeten projekti EAS, kredencialet dhe prova në telefon. |
| Fjalëkalimi i ri | `requestPasswordReset`, `openRecoveryLink`, `updatePassword` | Ekranet janë gati (`forgot.tsx`, `reset-password.tsx`). Mbetet prova me email të vërtetë. |
| Licenca | `uploadLicense`, `licenseFile` | Ngarkimi (`register.tsx`) dhe pamja te admini (`admin/verification.tsx`) janë gati. Mbetet prova me Storage të vërtetë. |
| Rikthimi i sesionit | `restoreSession`, `onSessionChange` | Klienti e ruan sesionin. Duhet provuar në projektin e vërtetë pas mbylljes së aplikacionit dhe ndërrimit të llogarisë. |
| Fshirja e llogarisë | `deleteAccount` | Gati te `delete-account.tsx`, nga profilet e pacientit, mjekut dhe barnatores. Skedarët e licencës hiqen ende me dorë nga Storage. |

## B. Paketë që mund të shtohet

`expo-crypto`: SHA-256 dhe rastësi e fortë për lidhjet e email-it (PKCE), sepse React Native s’ka WebCrypto. Shih [udhëzuesin](BACKEND.md), pjesa 5. Paketat e tjera të planifikuara janë brenda.

## C. Ndryshime në ekran ose në server

| Puna | Ku |
| --- | --- |
| Konfirmimi i email-it | “Kontrollo emailin” është gati dhe lidhja kthen te hyrja. Mbetet prova me email të vërtetë, pastaj aktivizimi i **Confirm email**. |
| Termini për dikë tjetër dhe “Vizitat e mëparshme” | Serveri dhe demo janë gati (`forName`, `bookedBy`, `listEarlierVisits`). Mbeten ekranet, **të dyja bashkë**: te `src/app/patient/book.tsx` dërgo emrin si `forName`, jo para arsyes; te `src/components/doctors/visits.ts` merri vizitat nga `listEarlierVisits(visit.id)`. Vetëm njëra prej tyre do ta tregonte vizitën e fëmijës te historiku i prindit. Te `src/app/doctor/visit.tsx` shfaq `bookedBy`. |
| SMTP | Vendos SMTP të posaçëm për email-et e llogarisë. |
| Fshirja për dyqanet e aplikacioneve | Apple kërkon nisjen e fshirjes nga aplikacioni. Google Play kërkon edhe një mënyrë për ta kërkuar jashtë aplikacionit. Nga aplikacioni është gati (`delete-account.tsx`). Për Google mbetet adresa publike. [Apple](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/) · [Google Play](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en-en) |
| Privatësia, kushtet dhe mbajtja e të dhënave | `src/app/legal.tsx` ka tekst draft. Duhet kontrolli ligjor: ligji i Kosovës për të dhënat personale dhe ruajtja 2 vjet e licencave të pezulluara. Vendos proces për heqjen e licencave që mbeten në Storage. Historiku i stokut ruan emrin e farmacistit. |
| Licencat e refuzuara | Genti dhe Hata vendosin rrjedhën e ridorëzimit. Pastaj duhen ndryshime në SQL dhe te ekranet e profileve të ofruesve. |
