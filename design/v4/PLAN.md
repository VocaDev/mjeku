# Mjeku v4: plan

**Date:** 25.12.2026 · **Replaces the look of:** v3 "Banaku" · **See:** [`mockups.html`](mockups.html) (open it in a browser, works offline), [`forms/`](forms/)
**Status:** proposal. Not decided yet; see `docs/PROPOZIMI-003.md`. No app code was changed.

## 1. Recommendation: direction A, "Tani" (Now)

Every main screen has **one dark block: the thing to do now**. Everything else is white, flat and quiet. When a medicine is ready, the block grows and becomes the whole ticket. Patient and pharmacy use deep green, the doctor deep blue.

- Why it beats v3: v3 gives every group the same weight on a grey page, so the eye has nowhere to start.
- Why it beats B: A shows the code and the QR at once. B ("Radha": one task at a time, buttons at the bottom, map first) is good for the way there, but it hides the QR behind a tap at the counter and shows fewer items to a busy pharmacist.
- Keep from B for later: the route map inside the ticket, and the doctor's day strip.

## 2. What we learned

| Reference | What it does better than us | What we use |
|---|---|---|
| [MyQuest](https://apps.apple.com/us/app/myquest-for-patients/id748920931) (medical lab) | Check-in pass: code, QR, place and time on white, nothing else | The ticket panel |
| [InPost](https://apps.apple.com/pl/app/inpost-mobile/id1437787639) | "Pick up until" and one full-width action per parcel | Deadline always next to the action |
| [Flighty](https://apps.apple.com/us/app/flighty-live-flight-tracker/id1358823008) | One status in a few words, readable at arm's length; also on the lock screen | "Edhe 1 orë 52 min". Lock screen: after 1.0 |
| [Too Good To Go](https://apps.apple.com/gb/app/too-good-to-go-end-food-waste/id1060683933) | Reserve and collect; the pickup window is on every item | Opening hours on every pharmacy row |
| [Function Health](https://apps.apple.com/us/app/function-health/id6471280307) (lab results) | Very few colours, thin lines, one number first | Grown-up tone, thin icons |
| [Shopify POS](https://apps.apple.com/us/app/shopify-point-of-sale-pos/id686830644) | Orders as dense rows with a text status; scan at the top | Pharmacy rows, "Skano" at the top |
| [KtoMaLek](https://apps.apple.com/pl/app/ktomalek/id1163165450) | Same service as ours; barcode in the search field | Barcode in search |
| [Mobbin, order detail](https://mobbin.com/explore/mobile/screens/order-detail) (Klarna, Zara, Walmart) | Real receipts are plain: label left, value right, no decoration | Rows instead of cards |
| [Dribbble, pharmacy apps](https://dribbble.com/search/pharmacy-mobile-app) (e.g. Keitoto) | Solid dark-green header over white rows looks serious | Confirms the block |

**Avoid** (common on Dribbble and [Framer health templates](https://www.framer.com/marketplace/templates/categories/health/)): 3D mascots, gradients, floating glass bars, product glamour shots, promo banners. They look young and slow down reading.

*How it was checked:* store screenshots and public first pages only. Mobbin and Dribbble show more after sign-in, which was not used.

## 3. Font: Onest for everything

**Why v3 looks weak:** the previews show Segoe UI, which no phone uses, so what was approved is not what appears. In the app, two unrelated voices meet: the phone's own font and the narrow Archivo for codes and counts. The narrow digits look like a price tag, and the code is the thing people must read fastest.

| Font (licence OFL) | x-height | File | Verdict |
|---|---|---|---|
| **Onest** | 0.527 | 193 KB | **Chosen.** Large lowercase, open and calm digits, clear at 15 px |
| Golos Text | 0.530 | 180 KB | Just as readable, but wide: long Albanian lines wrap sooner |
| Figtree | 0.500 | 63 KB | Pretty, smaller lowercase, `I` and `l` look alike |
| Atkinson Hyperlegible Next | 0.496 | 115 KB | Best at telling letters apart, but its slashed zero makes `20:00` and `100` noisy (the file has no standard switch for it) |

All four contain ë, ç, Ë, Ç and €. The files come from the [official Google Fonts repository](https://github.com/google/fonts/tree/main/ofl), with licences in `fonts/`. In the app: `@expo-google-fonts/onest`, or the same files with `expo-font`. Weights 400, 500, 600, 700. Fixed-width digits (`tabular-nums`) only for codes, times and counts: in running text they leave a gap after "1".

Sizes: title 30/35, section 20/26, row 17/23, body 17/24, detail 15/21, tab label 12, code 88. Nothing needed for a decision is under 15.

## 4. "Bari të pret"

**No stamp.** It repeats what the title says, takes the space of the QR and looks like decoration. The **colour of the whole screen** is the status, so a pharmacist sees it from across the counter. The words say it too.

| State | Screen | Main content | Actions |
|---|---|---|---|
| Waiting | White | "Po e konfirmon barnatorja. Mos u nis ende.", three steps, latest answer time | Telefono, Anulo |
| Ready | Deep green | Code 88 px, QR, medicine, time left | Rruga, Telefono, Ndaje, Anulo |
| Last 30 minutes | Amber | The same, title "Edhe 18 minuta" | The same |
| Expired | Grey | "Skadoi në 16:40", no code | Rezervo përsëri, if there is stock |
| Refused | White | **The next nearest pharmacy that has it**, in the block | Rezervo te Ibri (one tap) |
| Picked up | White | "E more. Shëndet!" | Ruaje barin |

- The panel is always white, also in the dark, so the QR scans. The QR in the mockup decodes to the app's `mjeku:pickup:…` format.
- While the ticket is open: raise the brightness and keep the screen awake (`expo-brightness`, `expo-keep-awake`; both need Genti's OK as new packages).
- 30 minutes matches the reminder the backend already sends (`20261130000400_jobs_realtime_storage.sql:47`).

## 5. Medicine forms

Thirteen drawings, one line weight, two greens. No tile behind them. **The form is always written next to it.** No real pack photos by default (they belong to the manufacturers); if a pharmacy or the admin adds its own photo (`imageUrl`), it replaces the drawing on the medicine page only, so lists stay even.

Names follow the official catalogue (PR #19):

| File | Official forms |
|---|---|
| `tablete` | every tableta, also shkumëzuese and vaginale |
| `kapsule` | every kapsula |
| `shurup` | shurup, suspension oral, pika orale, pika për veshë, pika për hundë |
| `injeksion` | injeksion, infuzion, pluhur për injeksion |
| `stilolaps` | stilolaps |
| `inhalator` | inhalator and everything "për inhalim" |
| `sprej` | sprej për hundë, gojë, lëkurë |
| `krem` | krem, pomadë, xhel |
| `supozitor` | supozitorë, also vaginalë |
| `qeske` | pluhur or granula to drink, pluhur për lëkurë |
| `pika-sy` | pika për sy |
| `flaster` | flaster transdermal |
| `panjohur` | anything else |

Match the longest name first ("pluhur për injeksion" before "pluhur"). Each file uses three colours to swap in the dark: line `#14352A`, body `#FFFFFF`, accent `#A9CDBB`.

## 6. What changes in the kit

| Token | v3 | v4 light | v4 dark |
|---|---|---|---|
| `page` | `#F2F3F0` | `#FFFFFF` | `#101614` |
| `ink` | `#16241E` | `#10231C` | `#ECF2EE` |
| `secondary` | `#4D5952` | `#46564F` | `#AEBBB4` |
| `hairline` | 12 % ink | `#DCE3DF` | `#29332F` |
| `block` (new) | – | `#0C3B2E` | `#0F4636` |
| `onBlockSecondary` (new) | – | `#C4DACF` | `#C2DACE` |
| `blockDoctor` (new) | – | `#1B2F63` | not drawn yet |
| `warnGround` (new) | – | `#F4B740`, text `#241A04` | same |
| `green`, `blue`, `red`, `amberText` | – | unchanged | unchanged |
| Radii | 16, 12, capsule | button and search 12, row button 10, ticket panel 20 | – |

Measured contrast: every text pair above is at least 5.4:1, most are above 7:1.

- **New:** `NowBlock` (title, two lines, one or two buttons), `TicketScreen` (six states), `FormIcon`, `FilterTabs` (words with counts, underline), `CountRow`.
- **Change:** `Group` loses its white box and becomes full-width rows; `Button` goes from capsule to 12; `StatusText` stays.
- **Remove:** `Stamp`, `PackThumb` and the coloured pack, Archivo Narrow, the ticket notches.
- **Rules:** one block per screen. Main actions 56 high, row actions 48. A dot between facts becomes a comma or a new line.
- **"Në fokus" is the block.** Patient: ready medicine, then answers to a question, then today's appointment. Pharmacy: the longest-waiting question or reservation. Doctor: the current visit. Nothing to do: no block, and search moves to the top.
- **Quick numbers** are rows with the value on the right; each opens a filtered list.
- **Pharmacy filters:** Të reja, Gati, Të marra, Të tjera. "Gati" is sorted by what expires first.

## 7. Logic gaps

### Must have for 1.0

| # | Gap | Where | Smallest fix | Owner |
|---|---|---|---|---|
| 1 | **A refusal costs extra steps.** The patient sees "Nuk e kanë më" and a button back to the medicine page, but not which pharmacy to try, and no reason | `src/app/patient/reservation/[id].tsx` (`closedCopy`, last button) | Show the nearest pharmacy with stock and reserve in one tap | Genti |
| 2 | **The pharmacy answers twice.** It says "E kemi", the patient reserves, and it must confirm the same box again | `src/data/demo.ts:276`, `…000300_functions.sql:492` | A reservation that follows "E kemi" at that pharmacy within 60 minutes is confirmed at once, if a box is free | Hata |
| 3 | **A box can be held after closing time**, and a closed pharmacy can be reserved | `demo.ts:307`, `functions.sql:533`, `patient/medicine/[id].tsx:310` | Hold until closing if that is sooner; when closed, the button becomes "Hapet në 08:00" | Hata + Genti |
| 4 | **Waiting has no end.** Only confirmed reservations expire, while the app promises "zakonisht brenda 10 minutave" with no data behind it | `demo.ts:382`, `…000400_jobs…sql` (`expire_due_reservations`), `patient/reserve.tsx:96` | Build the agreed 60-minute limit; replace the sentence with "Përgjigjja vjen brenda 60 minutave" | Hata + Genti |
| 5 | **"Nobody has it" is never said.** Only "E kemi" sends a message, and a question stays open even after the patient has reserved | `functions.sql:741`, `:757`; `demo.ts:422`, `:459` | Close it when the patient reserves or after 24 hours; if all say no, send "Asnjëra s'e ka" with a next step | Hata |
| 6 | **A tap waits 5 seconds before it is saved.** Confirming, answering and handing over wait for the undo message; `Toast.tsx` has no save when the app goes to the background | `src/components/PharmacyActions.tsx:112`, `Toast.tsx:81` | Save handover and confirmation at once; keep undo for refusals; save pending taps when the app is left | Genti |
| 7 | **The doctor can't cancel a visit** and the patient can't move one | `functions.sql:975` (patients only) | Doctor cancels with a message; "Ndrysho orën" books the new time first, then frees the old one | Hata |
| 8 | **"Nuk erdhi" can't be undone** after the 5 seconds, although patients come late. The patient isn't told either | `demo.ts:535` | Allow "Nuk erdhi" to become "Erdhi" on the same day | Hata |
| 9 | **Receiving stock has no scanner.** The keypad can already add a quantity, but the medicine must be found by hand; the barcode function exists and no screen uses it | `data-contract.ts` (`findMedicineByBarcode`), `pharmacy/stock-keypad.tsx` | "Pranim": scan, add a quantity, save | Genti |
| 10 | **Unknown prescription status** (new in PR #19) | `rxStatus` in the catalogue branch | Third text everywhere: "Pyet farmacistin nëse duhet recetë" | Genti |

### Later

- The same medicine can be held at several pharmacies at once (up to 5 open reservations, `functions.sql:473-478`). Fix: when one is picked up, offer to cancel the others.
- Only one box per reservation (`patient/reserve.tsx:83`). Fix: 1 to 3 boxes when stock allows.
- Visits nobody marks stay "I caktuar" forever. Fix: remind the doctor at the end of the day.
- A patient can book two doctors at the same hour. Fix: a warning, not a block.
- Ask for 10 more minutes when the ticket turns amber.

## 8. Build cards, in order of value

| Card | What | Depends on |
|---|---|---|
| 1 | Kit: Onest, tokens, `Button`, rows, `NowBlock`, `FormIcon`, `FilterTabs`. Old names keep working | – |
| 2 | Ticket: six states, QR, next nearest pharmacy (gaps 1 and 4) | 1 |
| 3 | Patient home and medicine page, closed pharmacies (gaps 3 and 10) | 1 |
| 4 | Pharmacy "Sot", "Rezervimet" with filters, scan, immediate save (gap 6) | 1, 2 |
| 5 | Doctor day, undo for "Nuk erdhi" (gap 8) | 1 |
| 6 | Stock and "Pranim" with barcode (gap 9) | 1 |
| 7 | Other screens: doctors, booking, "Të miat", profile, sign-in, admin | 1 |
| 8 | Hata: gaps 2, 3, 4, 5, 7, 8 in the database | can start now |

## 9. Not verified

- Seen only as mockups on a computer: not on a phone, not at 130 % text, not with a screen reader.
- No pharmacist, doctor or older user has tried it. Ask three people to hand over a medicine with the ticket before card 2 is closed.
- The doctor screens and the ticket states other than "ready" have no dark version yet.
- The Albanian text needs Genti's read.
