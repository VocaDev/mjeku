# Veçoritë e mbetura para daljes në treg

Burimet janë dokumentet në `docs/`, propozimi i dizajnit v2 (§6 dhe §8, “Later”) dhe ekranet në `src/app/`. Funksionet më poshtë janë në kod. Migrimet dhe aplikacioni në modalitetin Supabase presin provën në staging.

## A. Gati në shtresën e të dhënave

| Veçoria | Funksionet | Çfarë i duhet ekranit |
| --- | --- | --- |
| Dorëzim me QR | `pickupQrPayload`, `parsePickupQr`, `findReservationByCode`, `handOverReservation(id, code)` | Trego QR te `patient/reservation/[id].tsx`. Skano dhe dërgo kodin te `pharmacy/handover.tsx`. Sot ka hyrje me 4 shifra. |
| Barkod dhe “Pranim malli” | `findMedicineByBarcode`, `addMedicineBarcode`, `adjustStock` | Shto skanimin dhe rrjedhën skano → sasia → barkodi tjetër te `pharmacy/(tabs)/stock/index.tsx`. Lidh barkodet me katalogun te `admin/medicine.tsx`. |
| Të preferuarat | `listFavorites`, `setFavorite` | Shto ruajtjen te `patient/medicine/[id].tsx` dhe `patient/doctor/[id].tsx`, listën te `patient/(tabs)/profile/index.tsx` dhe kontrollin për barnatoren te faqja e saj e re. |
| Kërkimet e fundit | `listRecentSearches`, `addRecentSearch`, `clearRecentSearches` | Lidhi te `patient/(tabs)/(home)/index.tsx`. |
| Kujtesat për marrjen dhe terminin | Cron: `app_private.send_reminders`. Aplikacioni: `listNotifications` | Kujtesat hyjnë në listën ekzistuese te `patient/notifications.tsx`. Krijohen deri 30 min para skadimit dhe deri 24 orë para terminit. Dërgimi në telefon pret push-in. |
| Push | `registerPushToken`, `unregisterPushToken` | Regjistro pajisjen pas hyrjes dhe trajto prekjen e njoftimit te `_layout.tsx`. Edge Function që dërgon push ende mungon. |
| Fjalëkalimi i ri | `requestPasswordReset`, `updatePassword` | `forgot.tsx` kërkon email-in. Shto ekranin dhe lidhjen e rikuperimit. |
| Licenca | `uploadLicense` | Lidh zgjedhësin te `register.tsx`. Pas krijimit të sesionit ngarko skedarin real. Te `admin/verification.tsx` shfaq dokumentin privat dhe shto zmadhimin. |
| Vendndodhja e ofruesit | `registerPharmacy`, `registerDoctor`, `setProfileLocation` | Shto zgjedhjen e pikës te `register.tsx` dhe konfirmimin nga admini te `admin/verification.tsx`. Për telefon tashmë ka `expo-location` dhe `react-native-maps`. |
| Rikthimi i sesionit | `restoreSession`, `onSessionChange` | `AuthContext.tsx` i përdor. Duhet aktivizuar klienti me Storage lokal dhe provuar pas mbylljes së aplikacionit dhe ndërrimit të llogarisë. |
| Fshirja e llogarisë | `deleteAccount` | Gati te `delete-account.tsx`, nga profilet e pacientit, mjekut dhe barnatores. Skedarët e licencës hiqen ende me dorë nga Storage. |
| Freskia e stokut dhe shenja “E verifikuar” | `pharmaciesWithMedicine` jep `updatedAt` dhe `pharmacy.verification` | Trego “Përditësuar para …” kur ka kohë dhe shenjën te `patient/medicine/[id].tsx`. |
| Bllokimi i orarit | `addTimeOff`, `removeTimeOff`, `listTimeOff` | “Blloko” për një interval te `doctor/(tabs)/(home)/index.tsx` dhe “Mbyll një ditë” te `doctor/(tabs)/hours/index.tsx`. Trego konfliktet me terminet ekzistuese. |
| Faqja e barnatores | `getPharmacy`, `listPharmacyAvailability` | Shto `patient/pharmacy/[id].tsx` me orarin, telefonin, udhëzimet dhe barnat e lira. Hape nga kartat e barnatores. |
| Kujdestaria, kontakti dhe stoku | `setOnDuty`, `updatePharmacyContact`, `adjustStock` | Shto kontrollet te `pharmacy/(tabs)/profile/index.tsx` dhe përdor ndryshimin atomik për ±1 te `pharmacy/(tabs)/stock/index.tsx`. |

## B. Paketa që duhen shtuar

| Paketa | Përdorimi | Madhësia |
| --- | --- | --- |
| `@supabase/supabase-js` | Klienti Supabase. | |
| `expo-sqlite` | Ruajtja lokale e sesionit. | |
| `expo-notifications` | Lejet, token-i Expo Push dhe hapja e njoftimeve në telefon. | |
| `expo-camera` | Skanimi i QR dhe barkodit për stok e pranim malli. | |
| `react-native-qrcode-svg` dhe `react-native-svg` | Gjenerimi dhe shfaqja e QR-së së rezervimit. | |
| `expo-document-picker` | Zgjedhja e licencës JPEG, PNG ose PDF. | |
| `@expo-google-fonts/atkinson-hyperlegible-next` | Fonti opsional i propozuar në dizajnin v2. | |

Paketa e QR-së dhe fonti janë zgjedhje të propozuara. Për paketat e klientit ndiq [udhëzuesin e lidhjes](BACKEND.md).

## C. Ndryshime në ekran ose në server

| Puna | Ku |
| --- | --- |
| Fjalëkalimi i ri me deep link | Shto `src/app/reset-password.tsx`. Lexo lidhjen, krijo sesionin e rikuperimit dhe thirr `updatePassword`. Përfshi lidhjen në konfigurimin e Supabase për telefon dhe web. |
| Konfirmimi i email-it | Te `src/app/register.tsx` shfaq “Kontrollo email-in”. Përfundo kthimin nga lidhja e konfirmimit me një ekran të ri, p.sh. `src/app/confirm-email.tsx`. |
| Gabimet dhe puna pa rrjet | Në Supabase funksionet mund të hedhin `DataError`. Shfaq kufirin për `limit-reached`, ruaj formularin dhe ofro riprovim për `network`, kërko hyrje për `not-signed-in` dhe shfaq udhëzimin për email për `confirm-email`. Mbulimi i sotëm është i pjesshëm. |
| Ekranet e hyrjes që shkruajnë | `src/app/login.tsx`, `register.tsx`, `forgot.tsx`, `staff.tsx` (hyrja e shpejtë), si dhe dalja te `src/components/ProfileScreen.tsx`. |
| Ekranet e pacientit që shkruajnë | Nën `src/app/patient/`: `reserve.tsx`, `book.tsx`, `medicine/[id].tsx`, `reservation/[id].tsx`, `(tabs)/mine/index.tsx` dhe `notifications.tsx`. |
| Ekranet e stafit që shkruajnë | Nën `src/app/pharmacy/`: `handover.tsx`, `(tabs)/(home)/index.tsx`, `(tabs)/reservations/index.tsx`, `(tabs)/stock/index.tsx`. Nën `src/app/doctor/`: `(tabs)/(home)/index.tsx`, `(tabs)/hours/index.tsx`. Nën `src/app/admin/`: `medicine.tsx`, `verification.tsx`. Të gjitha rolet shkruajnë nga `notifications.tsx` përmes `src/components/NotificationsScreen.tsx`. |
| Dërgimi i push-it dhe SMTP | Ndërto Edge Function për Expo Push me trajtim të riprovimeve dhe token-ëve të pavlefshëm. Vendos SMTP të posaçëm për email-et e llogarisë. |
| “Zhbëj” për 5 sekonda | Te `src/app/pharmacy/(tabs)/(home)/index.tsx`, `(tabs)/reservations/index.tsx` dhe `(tabs)/stock/index.tsx` ofro zhbërje vetëm për veprimet me kthim të sigurt. Për kalimet e tjera duhen rregulla dhe mbështetje transaksionale në server. |
| Java e mjekut | Te `src/app/doctor/(tabs)/week/index.tsx` plotëso rrjetën javore të dizajnit v2. Te `(tabs)/hours/index.tsx` shto kopjimin e orarit të një dite. |
| Fshirja për dyqanet e aplikacioneve | Apple kërkon nisjen e fshirjes nga aplikacioni. Google Play kërkon edhe një mënyrë për ta kërkuar jashtë aplikacionit. Nga aplikacioni është gati (`delete-account.tsx`). Për Google mbetet adresa publike. [Apple](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/) · [Google Play](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en-en) |
| Privatësia, kushtet dhe mbajtja e të dhënave | Publiko dokumentet dhe lidhi te `src/app/register.tsx` dhe profilet. Rishiko ligjin e Kosovës për të dhënat personale. Vendos proces për heqjen e licencave që mbeten në Storage. Historiku i stokut ruan emrin e farmacistit. |
| Dorëzimi me kod (para se të hapet Supabase) | Serveri e kërkon kodin, por ekranet e dorëzimit thërrasin `handOverReservation(r.id)` pa kod, prandaj në Supabase dorëzimi dështon me `'not-allowed'` derisa t'ia dërgojnë. Te `src/app/pharmacy/handover.tsx` (dhe te ridizajni, `src/components/PharmacyActions.tsx`) thirre `handOverReservation(r.id, <kodi që futi barnatorja>)`. Pastaj demo duhet ta kërkojë kodin edhe ajo. Për sa kohë lista e barnatores kthen kodet, kontrolli mbron nga rezervimi i gabuar, jo si provë që pacienti e tregoi kodin. Që të provojë, ekrani përdor `findReservationByCode` dhe lista nuk i kthen kodet. |
| Rezervimet në pritje dhe licencat e refuzuara | Genti dhe Hata vendosin rregullin e skadimit për `pending` dhe rrjedhën e ridorëzimit. Pastaj duhen ndryshime në SQL dhe te ekranet e rezervimeve e të profileve të ofruesve. |
