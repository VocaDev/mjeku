# Mjeku v3: de-slop plan ("Banaku")

**Date:** 06.12.2026 · **Builds on:** v2 "Etiketa" ([`../v2/PROPOZIMI-DIZAJNIT.md`](../v2/PROPOZIMI-DIZAJNIT.md)) and the native pass in PR #9 · **Read with:** [`AUDIT.md`](AUDIT.md) (what is wrong, with screenshots) and [`mockups.html`](mockups.html) (8 screens, before and after, light and dark).
**Scope:** look and component kit only. Flows, tap counts, copy decisions and data from v2 stay. No new dependency is required.

---

## 1. Direction in one paragraph

**Banaku (the counter).** Mjeku should feel like the counter of a good pharmacy in Mitrovica: well lit, nothing on it that doesn't need to be there, and the medicine itself lying on the counter where you can see it. The chrome goes quiet and native: grouped lists with hairlines instead of floating cards, status as a plain coloured word instead of a pill, one filled green (or doctor-blue) action per screen, everything else tonal or text. The richness moves into **one object per screen that only Mjeku has**: the drawn medicine pack (from the medicine-info branch's `MedicinePack`), the pickup slip with its big code, the doctor's day as a real timeline. The cream paper goes (it reads as "AI-made"); a cool neutral with a trace of green comes in. Archivo Narrow stays only where print lives: on the pack and in the pickup code. **Signature detail:** the pack. A small pack thumbnail (box, pen or inhaler, coloured band from the name) appears next to a medicine everywhere it is listed, and nowhere else.

Five lines (unslop format):
- **Product:** find which nearby pharmacy has your medicine, reserve it for a 2-hour pickup, and book a doctor; plus fast tools for the pharmacist and the doctor.
- **Character:** calm, exact, reassuring.
- **World:** the pharmacy counter: printed boxes, the green cross, a numbered pickup slip, a paper appointment book.
- **Moments:** the medicine pack (medicine page, reserve sheet, ticket), the pickup code (ticket, home), the doctor's day timeline.
- **Signature:** the pack thumbnail next to every medicine name.

---

## 2. References (research, 06.12.2026)

**Access note.** Mobbin redirects to its sign-in page (needs Genti's account) and Dribbble shows a "confirm you are human" check, which I may not solve. So I used what is public: App Store listings (real shipped screens), design-system guidance and studies. When Genti does his review, 10 minutes on Mobbin with these searches would add depth: *"pharmacy" (iOS), "Doctolib", "Zocdoc", "NHS", "GoodRx", "Shopify POS inventory", "calendar day view"*.

Seen = I looked at the screens this session. Cited = guidance read this session or in v2.

| # | Reference | Type | Take | Don't take |
|---|---|---|---|---|
| 1 | [NHS App](https://apps.apple.com/gb/app/nhs-app/id1388411277) | seen | Home is a **plain list of labelled rows with chevrons** ("Prescriptions", "Appointments"), no cards, no icons per row; plain-language labels | NHS blue, the header band |
| 2 | [NHS design system: Tag](https://service-manual.nhs.uk/design-system/components/tag) | cited | Tags **only for status**, adjectives not verbs, **as few statuses as possible**, same colour everywhere, never colour alone | — |
| 3 | [NHS design system: Summary list](https://service-manual.nhs.uk/design-system/components/summary-list) | cited | **Key–value rows** for details (ticket, pharmacy info, booking confirmation, admin record) | Desktop table widths |
| 4 | [Doctolib](https://apps.apple.com/gb/app/doctolib-your-health-partner/id925339063) | seen | **Doctor photo** at the top of the profile; one filled "Book" button, everything else as rows with "View more"; map card shows "Next availabilities" by morning/afternoon | Brand blue, decorative blobs in store shots |
| 5 | [Doctolib navigation study (Maze)](https://maze.co/customers/doctolib-mobile-navigation/) | cited (v2) | Removed a low-use "Book" tab; appointments first, no marketing above notices | — |
| 6 | [Zocdoc](https://apps.apple.com/us/app/zocdoc-find-and-book-doctors/id391062219) | seen | **Availability strip on each doctor result:** day columns with a count ("Tue Apr 11 · 6 appts"); booking grid of **filled** slots in one colour, 4 per row; real photos with a small verified mark | Yellow brand, star ratings everywhere |
| 7 | [GoodRx](https://apps.apple.com/us/app/goodrx-prescription-savings/id485357017) | seen | **Pharmacy results as rows**, value right-aligned, chevron, no card per pharmacy; **pictures of the medicine** in "Recently viewed"; the coupon is one object | Price focus, promo blocks |
| 8 | [KtoMaLek](https://apps.apple.com/gb/app/ktomalek/id1163165450) (PL, 4.8★, same flow as Mjeku) | seen | Search results **grouped by product**, each strength one dense row with "available 480 m away"; barcode icon in the search field | Its dated lime styling |
| 9 | [gesund.de](https://apps.apple.com/de/app/gesund-de-e-rezept-apotheke/id1554260352) (DE pharmacy app) | seen | Pharmacy row: **name, street, "0,8 km · Geöffnet · schließt um 18 Uhr"**, round call/route actions on the right; a single red "Notdienst" tag only where it matters; **pack thumbnails** in orders | Raspberry brand, promo banners |
| 10 | [Too Good To Go](https://apps.apple.com/gb/app/too-good-to-go-end-food-waste/id1060683933) | seen | **Pickup window printed on the item** ("Collect today 20:00–20:30"): the same reserve-and-collect model as Mjeku; real photos of the thing | Food photography style |
| 11 | [Wolt Kosovo](https://wolt.com/en/xkx) ([App Store](https://apps.apple.com/gb/app/wolt-delivery-food-and-more/id943905271)) | seen | Familiar to Kosovo users: **one big status object** (countdown ring "5 minutes") instead of a list of steps | Mascots, 3D food, the blue |
| 12 | [Fantastical](https://apps.apple.com/us/app/fantastical-calendar-tasks/id718043190) (Apple Design Award) | seen | **Week strip of letters + numbers**, selected day filled, agenda rows with time on the left and a small colour dot; done items fade | Natural-language input, density of the month view |
| 13 | [Shopify POS](https://apps.apple.com/us/app/shopify-point-of-sale-pos/id686830644) | seen | Staff app: search with a scan button, **product thumbnails in rows**, numbers right-aligned, small text statuses ("Paid", "Ready for pickup"), summary rows for an order | Tile grid on the home screen |
| 14 | [Apple Health: Medications](https://support.apple.com/en-us/105064) | cited | A medicine is recognised by **shape + colours**, chosen once and shown the same everywhere: the idea behind the pack thumbnail | — |
| 15 | [NN/g: Cards](https://www.nngroup.com/articles/cards-component/) | cited | "Card layouts are **less scannable than lists**"; cards are a poor choice for homogeneous items people compare (pharmacies, doctors, stock) | — |
| 16 | [Apple HIG: Lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables) | cited | **Inset grouped** lists, row heights, trailing accessories, swipe actions as shortcuts | — |
| 17 | [Material 3: Lists](https://m3.material.io/components/lists/overview) | cited | 1-, 2-, 3-line list items, leading thumbnail slot, the Android twin of 16 | — |
| 18 | [Apple HIG: Wallet](https://developer.apple.com/design/human-interface-guidelines/wallet) | cited | Pass layout: **one primary field large**, secondary fields small below; that is the pickup slip | Barcode on the slip (we use a 4-digit code) |
| 19 | [NN/g: Usability for older adults](https://www.nngroup.com/articles/usability-for-senior-citizens/) and [Touch targets](https://www.nngroup.com/articles/touch-target-size/) | cited (v2) | Bigger text, no light-grey small text, targets ≥ 1 cm, labelled icons | — |
| 20 | unslop (Damir Sokolovsky, CC BY 4.0) | method | Quiet chrome, **one bright element** per screen, the template check | — |

**What the shipped apps have in common, and Mjeku doesn't yet:** lists, not card stacks (1, 7, 8, 9, 13); a picture of the thing (4, 6, 7, 9, 10, 13); status as text with at most one tag (2, 9, 13); availability printed on the result (6, 10); one big object for "your order" (10, 11, 18).

---

## 3. Tokens

All values checked with the WCAG formula this session (script in the session log; numbers below).

### 3.1 Colour

| Role | Light | Dark | Notes |
|---|---|---|---|
| `page` | `#F2F3F0` | `#0E1110` | was cream `#F6F4EE`; now a neutral with a trace of green |
| `surface` | `#FFFFFF` | `#171B19` | groups, sheets |
| `raised` | `#E8EAE5` | `#232826` | search field, tonal buttons, keypad keys, steppers |
| `hairline` | `rgba(22,36,30,0.12)` | `rgba(237,241,236,0.10)` | between rows, around groups in dark |
| `ink` | `#16241E` (16.1:1 on surface, 14.5:1 on page) | `#EDF1EC` (16.6:1) | titles, names |
| `secondary` | `#4D5952` (7.3:1) | `#B1BAB4` (8.7:1) | meta lines, body under titles |
| `muted` | `#636D66` (≥ 4.6:1 on page) | `#8C968F` (5.7:1) | timestamps, footnotes; never for something you must read to act |
| `field` | `#7D8780` (3.7:1) | `#6E7A73` (3.9:1) | input borders only (≥ 3:1) |
| `green` / `onGreen` | `#0B7A4B` / white (5.4:1) | `#3DB27A` / `#04140C` (7.1:1) | **one** primary action per patient/pharmacy screen; dark green is calmer than today's mint `#3CCB82` |
| `greenText` | `#0B6B42` (6.6:1) | `#6FD09F` (9.3:1) | "Ka në stok", "Kujdestare", links |
| `blue` / `onBlue` | `#2450B0` / white (7.4:1) | `#3563D6` / white (5.4:1) | doctor screens' one action, selected day/slot |
| `blueText` / `blueSoft` | `#2450B0` on `#E8EEFA` (6.3:1) | `#93B2F5` (8.2:1) / `#1A2440` | time slots, calendar blocks |
| `amberText` | `#8A5300` (6.3:1) | `#F0B34A` (9.3:1) | "Pak të mbetura", stock warnings. **Not** used for "Recetë" any more |
| `red` | `#B3261E` (6.5:1) | `#FF8A7A` (7.6:1) | "S'ka", destructive text, now-line |

**Rules.** Surfaces are neutral; colour lives in the pack band, the one action and status words. Amber means only "low / check stock". "Me recetë" is plain secondary text with an `Rx` glyph. Blue is for doctors and appointments only; "verified" becomes a one-line rule, not a blue badge on every row. Shadows: none on rows; one soft shadow only on the hero object (ticket, current visit, pack drawing).

**Pack band colours** (for `MedicinePack`, chosen so none collides with green = available or blue = doctor; all ≥ 5.9:1 with white text): `#A8442A` clay, `#7A5A12` ochre, `#3F5560` slate, `#8A2F5A` plum, `#1E6470` teal, `#5E4636` walnut. Today's list includes `#0B7A4B` and `#2450B0`, which make a pack look like a status.

### 3.2 Type (system font: SF Pro / Roboto; Archivo Narrow only on the pack and the code)

| Style | Size / line | Weight | Use |
|---|---|---|---|
| Large title | 34 / 41 | 700 | top-level screens (native large title on iOS, page title elsewhere) |
| Title | 28 / 34 | 700 | sheets and pushed screens ("Bari të pret", "Paracetamol") |
| Section | 20 / 25 | 600 | above a group; **32 above, 8 below** |
| Row title | 17 / 22 | 600 | pharmacy, doctor, medicine (sentence case: "Insulinë Lantus") |
| Body | 17 / 24 | 400 | paragraphs |
| Meta | 15 / 20 | 400 `secondary` | one line under a row title; at most two facts joined by "·" |
| Footnote | 13 / 18 | 400 `muted` | under a group, tab labels |
| Code | Archivo Narrow 700, 64 / 64, tabular, tracking +4 | — | pickup code |
| Numbers | Archivo Narrow 700, 22–28, tabular | — | stock counts, times in the doctor timeline |
| Pack name | Archivo Narrow 700, uppercase | — | **only inside the pack drawing** |

Changes from today: medicine names leave uppercase narrow in lists (they were louder than section titles); section titles go from 20 bold to 20 semibold with more space above; large title 34 on all top-level screens.

### 3.3 Spacing (4-pt grid)

`4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 56`
- Screen edge **20**. Group inner padding: rows 16 left/right.
- Row heights: **56** (one line), **64** (two lines), **72** (two lines + thumbnail 40), **56** for staff stock rows (thumbnail 38, stepper 40).
- Inside a row: 4 between title and meta, 12 between thumbnail and text.
- Between groups **32**; section title to its group **8**; footnote under a group 8.
- Hairline inset: starts at the text, not at the thumbnail (like iOS).

### 3.4 Radius

| Thing | Radius |
|---|---|
| Group (inset list), hero object (ticket, current visit) | 16 (iOS and web, continuous corners) / 16 Android |
| Search field, inputs, stepper, time slot, keypad key | 12 |
| Primary and secondary buttons | capsule (iOS 26 convention), 52 tall; staff answer buttons 56 |
| Small row button ("Rezervo") | capsule, 36 visible / 44 hit area |
| Pack thumbnail | 6; pack drawing 10 |
| Status | no shape: text only |

Nested rule: inner = outer − padding, never < 4.

---

## 4. Components: before → after

| Component (`src/components/ui.tsx` unless noted) | Before | After |
|---|---|---|
| `Card` | white r20 + shadow for everything | **`Group`** (inset grouped container, r16, hairline separators, no shadow) + **`Row`** (pressable, leading slot, title, meta, trailing slot). `Card` remains only as `HeroCard` for the ticket, the current visit and the admin queue item |
| Left stripe (`MedLabel`, staff cards) | coloured 4 px bar on many cards | **removed everywhere**; colour lives in the pack band |
| `MedLabel` | striped card with uppercase name | **`MedicinePack`** (from `claude/med-info-saved-5e7a42`) for heroes + new **`PackThumb`** 32/40 px for rows: same shape and band colour, no text |
| `Pill`, `StockPill` | tinted capsule with icon | **`StatusText`**: 15 px word in the status colour with a 15 px glyph (✓ / ! / ✕). `Pill` survives only as the tab badge and one "Kujdestare" tag on the pharmacy page |
| `Button` variants | ink, green, blue, amber, **ghost (outlined)**, danger (outlined), link | primary (green or blue, filled), **tonal** (`raised` fill, ink text), text, destructive text. **Outlined buttons removed** (outline = input) |
| Paired actions | two equal capsules, filled + outlined | filled + tonal, 12 apart; for staff 56 tall |
| `Chip` filters | outlined capsules, wrap to 2 lines | native segmented for ≤ 4 options (stock filters, Për mua / Për dikë); horizontal **filter buttons** r12 tonal for specialities (selected = ink fill) |
| Home quick chips | "Paracetamol · Ibuprofen · Aspirin" | **"Kërkuar së fundi"** rows with pack thumbnails |
| Time slots | outlined blue capsules | **filled `blueSoft` r12, 44 tall, 4 per row**; selected = solid blue; on doctor results a day strip "Sot 3 · Nesër 6" (Zocdoc) |
| Day picker | 6 boxed tiles | letter + number row, selected = filled circle 36, dot = has slots (Fantastical, Apple Calendar) |
| Stepper | two outlined circles + dashed number | one `raised` r12 control `− 40 +`, 44 tall; the number opens the keypad |
| `Notice` (info box) | tinted box with icon | footnote text under the thing it explains; only errors keep a box (hairline, no tint) |
| `Empty`, `LoginRequired` gate | icon in tinted tile + centred stack | title + one sentence + primary + text link, **left-aligned at the top**; no icon tile |
| `Stat` tiles (admin) | 2 × 2 coloured numbers | summary list rows ("Barnatore aktive  5") |
| Avatar | initials in tinted square | doctor photo 52 circle when uploaded; until then initials in a **neutral** circle (`raised`, `secondary` text) |
| Location line (`LocationNote`) | pin + "Afër: …" + "Ndrysho" on 3 screens | one tappable line under the large title on Barnat and Mjekët only ("Afër qendrës së Mitrovicës ›") |
| Meta strings | 3–4 facts with "·" | max 2 facts per line; the rest moves to a second line or to the detail page |
| Section header (`SectionTitle`) | 20 bold, 16 above | 20 semibold, 32 above, 8 below, optional count in `muted` |

---

## 5. Per role

### 5.1 Patient
- **Home (Barnat):** large title "Çfarë bari po kërkon?", location line, search field (raised fill, no border, 52). If a reservation is active, a **pickup strip** sits right under the search: pack thumb, name, pharmacy, code in Archivo Narrow, "deri 12:17". Then "Kërkuar së fundi" (pack rows), "Kujdestare tani" (rows with a green text "Telefono" action), "Nga lajmet" (rows with the news picture as a 56 px thumbnail; a failed load hides the section instead of printing an error).
- **Medicine page** (card 9, later): pack drawing 120 px left, name 28 + strength and form right, "Rreth barit ›" link to the info sheet; summary "5 barnatore afër e kanë" + "Përditësuar para 12 min"; pharmacies as **rows** (name; distance · hours; status word) with a small "Rezervo" capsule on the right. Address and phone move to the pharmacy sheet. Footnote: "Vetëm barnatore të verifikuara."
- **Reserve sheet:** pack 56 + name + pharmacy at the top; summary rows "Sasia" (stepper) and "Për kë" (segmented); green "Dërgo rezervimin"; the 10-minute / 2-hour rule as a footnote; "Anulo" top-left.
- **Ticket:** one slip object. Pending: pack + name, then the 3-step line large ("Dërguar → Konfirmuar → Gati") with the live state in words. Confirmed: **code 64 px**, "Mbahet deri 12:17" + time bar, stamp. Below: summary rows (pharmacy + "Udhëzime", phone + "Telefono"), "Anulo rezervimin" as a destructive row in its own group.
- **Doctors list:** search + speciality filter buttons; doctor rows with photo/neutral initials, name, speciality and place, "0,5 km · 15 €", rating right; slot row "Sot" + 3 filled slots + "Më shumë".
- **Doctor page:** photo 72 + name + speciality; summary rows (address with "Udhëzime", phone with "Telefono", price, rating); day strip; filled slot grid; reason field after a time is picked; blue "Cakto të enjten, 17:00".
- **Të miat:** two groups "Rezervimet" and "Terminet", pack thumbs and doctor initials as leading items; the active code repeats in the row.

### 5.2 Guest
Same screens as the patient. The gate becomes a short sheet: title "Hyr për ta rezervuar", one sentence that says what happens next ("Pas hyrjes kthehesh këtu me Paracetamol 500 mg të zgjedhur."), green "Hyr me email", text link "Krijo llogari", "Jo tani" top-left. Guest profile: one group of rows (Hyr, Krijo llogari, "Je barnatore, mjek apo admin?").

### 5.3 Pharmacy
- **Sot:** large title = pharmacy name; under it "Kujdestare sot · hapur deri 22:00" (green word, no pill). Summary sentence with bold counts that jump to each group. **Requests** as a group per request: pack thumb (pen for Lantus), name in sentence case, "100 IU/ml, stilolaps", right: "35 min"; meta "Me recetë · 2,4 km"; stock note in amber only when it contradicts ("Në sistem: 0. Shiko raftin."); actions "E kemi" (green) + "Nuk e kemi" (tonal), 56 tall. **To confirm**: row + "Konfirmo dhe mbaje" (green) + "Refuzo" (text). Undo toast stays.
- **Stock:** large title "Stoku", toolbar: history icon + "Pranim" text button (green) instead of the big ink bar; search; segmented "Të gjitha · Pak · Pa stok · Kërkohen"; rows 56 tall with pack thumb, name, strength, status word only when not normal, stepper right. **8 rows per screen** instead of 5.
- **Rezervimet:** segmented first; "Dorëzo me kod" becomes the toolbar action (keypad icon + label); rows like Sot.
- **Handover keypad:** keep; keys `raised` r12, digits in Archivo Narrow 28.

### 5.4 Doctor
- **Dita:** large title "E hënë, 7 dhjetor"; week strip (letters + numbers, filled blue circle); summary "5 termine · 2 të kryera · 1 e lirë". Timeline: times in Archivo Narrow 20 in a 56 px column; upcoming visits as `blueSoft` blocks (no border, no stripe); **done visits fade** to `secondary` text with a ✓ and no block; the **current visit is the one hero card** (white, soft shadow, "Tani" in blue text, "Erdhi" blue + "Nuk erdhi" tonal); red now-line; free gaps dashed with "E lirë 11:00–11:30 · Blloko".
- **Java:** one group per day, rows "08:30 Besa L." with done rows faded; the free count as `muted` text, not blue.
- **Orari:** native switches already; rows "E hënë  09:00–16:00" with the times as tappable values in `secondary`, "Njësoj si e hëna" as a text button.

### 5.5 Admin
- **Paneli:** no greeting; title "Paneli". The verification queue is the hero card ("5 verifikime në pritje", "2 më të vjetrat: para 30 orësh", green "Hap radhën"). "Platforma" becomes a summary list (Barnatore aktive 5, Mjekë aktivë 5, Kërkesa të hapura 2, Barna në katalog 10).
- **Verifiko:** document view first, checklist rows, "Mirato" green + "Refuzo" destructive text, 24 apart.

---

## 6. Imagery and illustration

| Subject | What we show | Why |
|---|---|---|
| **Medicines** | **Drawn packs** (`MedicinePack`): box / pen / inhaler silhouette from the form, band colour from the name, name and strength typed in Archivo Narrow, `Rx` mark. 32–40 px `PackThumb` in rows, 56 px in sheets, 120–168 px on the medicine page and info sheet. A **real pack photo** replaces the drawing only when `imageUrl` comes from a source with rights (pharmacy upload with permission, a licensed database, or the manufacturer). | Pack shots are copyrighted brand artwork; a drawing typed from catalogue data is honest, consistent and recognisable by shape + colour (Apple Health uses the same idea). |
| **Doctors** | Their **own photo**, uploaded in Profili with consent, cropped to a circle; until then neutral initials. Never stock photos or AI faces. | Doctolib and Zocdoc lead with the doctor's face; trust comes from the real person. |
| **Pharmacies** | Optional storefront photo on the pharmacy sheet only (pharmacy upload). Rows stay text. | Helps find the door; lists stay fast. |
| **News** | The picture that comes with the article (already built), 56 px thumbnail in rows, full width in the feed. | Real content. |
| **Empty states** | Text first; at most a muted pack outline or line icon at 48 px, no illustration of people, no blobs. | Unslop: no filler visuals in an app. |
| **Illustrations** | None besides the pack. No 3D, no mascots, no medical clip-art (pills flying, hearts, stethoscopes). | One rich element per screen is the pack, the slip or the timeline. |
| **Icons** | SF Symbols / Material Symbols Rounded (as now), one weight (500), `secondary` colour; coloured only inside a status word. | Already consistent; just less colour. |

---

## 7. Motion

Unchanged from v2 except where noted; Reanimated 4 + `expo-haptics`; every animation has the `useReducedMotion()` end state.

| Where | What | Timing |
|---|---|---|
| Rows | iOS-style **highlight** (`raised` background) on press; no scale on rows | instant in, 150 ms out |
| Buttons | scale 0.97 + haptic for meaningful actions | 120 ms ease-out |
| Reservation confirmed (**the one moment**) | the pack slides up into the slip, the stamp lands, the 4 code digits rise one by one, success haptic | pack 280 ms, stamp 420 ms, digits 320 ms with 40 ms stagger; ease-out, no bounce |
| Pickup strip on home | the code ticks when time passes; bar shrinks | each minute |
| Stock ± | number rolls; row background flashes `greenSoft` / `redSoft` once; light haptic | 180 ms; 600 ms flash |
| Pharmacy answer | row collapses, undo toast | 240 ms; toast 5 s |
| "Po kërkoj" waiting | three slow rings, **stop after the first answer or after 3 cycles** (was looping) | 2.4 s per ring |
| Doctor now-line | moves with the clock | each minute |
| Removed | card press-scale on lists, any looping without a live state | — |

One easing curve: `Easing.out(Easing.cubic)`; durations 120 / 180 / 240 / 320 / 420.

---

## 8. Packages

None are needed for this plan. Two optional ones, both in Expo SDK 58's bundled list (`node_modules/expo/bundledNativeModules.json`), install with `npx expo install` only if Genti says yes:

| Package | Source | Size (npm, unpacked) | Why | Needed for |
|---|---|---|---|---|
| `react-native-svg` 15.16.x | Software Mansion, MIT, [npm](https://www.npmjs.com/package/react-native-svg) | 3.8 MB | Draw the inhaler and pen silhouettes and the ticket perforation as clean vectors instead of stacked Views. Works in Expo Go. | nicer `MedicinePack` (card 9), not required |
| `expo-camera` ~58.0.14 | Expo, MIT, [docs](https://docs.expo.dev/versions/v58.0.0/sdk/camera/) | 32.3 MB (native code is in Expo Go already) | Barcode scan in stock search and "Pranim malli" (v2 phase 2) | a later card, not in this plan |

---

## 9. Build cards

Ordered by impact. **Card 1 goes first** (every other card uses its kit). After it, cards 3, 4, 5, 6 and 8 can run in parallel: no two of them own the same file. Cards 2, 7 and 9 touch files that `claude/med-info-saved-5e7a42` also changes (`patient/(tabs)/(home)/index.tsx`, `mine/index.tsx`, `LoginRequired.tsx`, `medicine/[id].tsx`, `reserve.tsx`), so they start **after that branch is merged**.

Every card: system font only via `sys`/`type`; no new colour values outside `theme.ts`; light + dark; 375 and 430 px; 130 % text; lint + `tsc --noEmit`; before/after screenshots at 390 px in the PR.

### Card 1: Tokens and the new kit (blocks all)
- **Owns:** `src/theme.ts`, `src/components/ui.tsx`, `src/components/status.tsx`, `src/components/nav.tsx` (tab and header tint only).
- **Does:** new colour roles (§3.1), type scale (§3.2), spacing (§3.3), radii (§3.4); add `Group`, `Row`, `HeroCard`, `StatusText`, tonal `Button`, `FilterButton`, `Stepper`, `DayStrip`, `SlotGrid`, `Avatar` (photo or neutral initials), `PackThumb` (32/40 px, takes `name` + `form`; copy `packColor`/`packShape` logic with the new band palette, or import `MedicinePack` helpers if card 9's branch is merged first); remove the ghost/outlined variants and the stripe from `MedLabel` (keep `MedLabel` exported as a thin wrapper until card 9 retires it so screens still compile); `Empty` and `Notice` per §4.
- **Done when:** existing screens compile unchanged; a hidden dev route or Storybook-like screen is **not** added; the kit is used by at least the profile screens to prove it; cream is gone; dark green is `#3DB27A`; contrast table re-run and pasted in the PR.

### Card 2: Patient home, ticket and Të miat (after med-info-saved merges)
- **Owns:** `src/app/patient/(tabs)/(home)/index.tsx`, `src/app/patient/reservation/[id].tsx`, `src/app/patient/(tabs)/mine/index.tsx`, `src/components/LocationNote.tsx`, `src/components/NewsCards.tsx`.
- **Does:** §5.1 home (pickup strip, recent searches with pack thumbs, on-duty rows, news rows, hide news on error), ticket as one slip (pending and confirmed), Të miat as two groups.
- **Done when:** home has no tinted box and no outlined button; the ticket shows the code at 64 px and the pack; mockups screens 1 and 4 match within reason.

### Card 3: Doctors and booking (patient side)
- **Owns:** `src/app/patient/(tabs)/doctors/index.tsx`, `src/app/patient/doctor/[id].tsx`, `src/app/patient/book.tsx`, `src/components/doctors/booking.tsx`.
- **Does:** doctor rows with slot strip, filter buttons, doctor page with summary rows, `DayStrip`, filled `SlotGrid`, confirm button text repeats the choice.
- **Done when:** no initials in tinted squares, no outlined slots; 4 taps to book still true; mockup screen 5 matches.

### Card 4: Pharmacy Sot, reservations and handover
- **Owns:** `src/app/pharmacy/(tabs)/(home)/index.tsx`, `src/app/pharmacy/(tabs)/reservations/index.tsx`, `src/app/pharmacy/handover.tsx`, `src/components/PharmacyActions.tsx`.
- **Does:** §5.3 Sot and Rezervimet; requests with pack thumbs, sentence-case names, amber only for the stock contradiction; "Dorëzo me kod" into the toolbar.
- **Done when:** no stripes, no "Recetë" pill, max one filled button per item, dark mode has no mint glow; undo toast still works; mockup screen 6 matches.

### Card 5: Pharmacy stock
- **Owns:** `src/app/pharmacy/(tabs)/stock/index.tsx`, `src/app/pharmacy/stock-keypad.tsx`, `src/app/pharmacy/stock-history.tsx`, `src/components/SwipeRow.tsx`.
- **Does:** dense rows (≥ 8 per 844 px screen), `Stepper`, segmented filters, "Pranim" toolbar button, keypad keys `raised` r12.
- **Done when:** ± still saves instantly, keypad opens from the number, delivery mode works; mockup screen 7 matches.

### Card 6: Doctor day, week and hours
- **Owns:** `src/app/doctor/(tabs)/(home)/index.tsx`, `src/app/doctor/(tabs)/week/index.tsx`, `src/app/doctor/(tabs)/hours/index.tsx`, `src/app/doctor/(tabs)/profile/index.tsx`, `src/components/hours.ts`.
- **Does:** §5.4; current visit as the only hero card; done visits faded; blocks without borders.
- **Done when:** the now-line and free gaps still work with the demo clock; "Erdhi → Përfundo vizitën" flow unchanged; mockup screen 8 matches.

### Card 7: Gates, profile and sign-in (after med-info-saved merges)
- **Owns:** `src/components/LoginRequired.tsx`, `src/components/GuestProfile.tsx`, `src/components/ProfileScreen.tsx`, `src/components/NotificationsScreen.tsx`, `src/components/VerificationBanner.tsx`, `src/app/staff.tsx`, `src/app/login.tsx`, `src/app/register.tsx`, `src/app/forgot.tsx`.
- **Does:** gate sheet per §5.2 (no icon tile, says what happens next), profile and notifications as groups/rows, staff chooser as one group of four rows with role icons in `secondary`.
- **Done when:** no centred icon tiles anywhere; every gate returns the user to where they were (unchanged logic).

### Card 8: Admin
- **Owns:** everything under `src/app/admin/`, `src/components/admin/keys.ts`.
- **Does:** §5.5; remove greeting and stat tiles; queue hero card; summary list.
- **Done when:** no coloured stat numbers; verification flow unchanged.

### Card 9 (later): Medicine page, info sheet, saved list, notification settings
- **Starts:** after `claude/med-info-saved-5e7a42` (medicine info sheet, saved-medicine alerts) is merged.
- **Owns:** `src/app/patient/medicine/[id].tsx`, `src/app/patient/medicine/map.tsx`, `src/app/patient/medicine/map.web.tsx`, `src/app/patient/reserve.tsx`, `src/app/patient/medicine-info.tsx`, `src/components/MedicinePack.tsx`, `src/components/SaveButton.tsx`, `src/components/SavedMedicines.tsx`, the notification-settings screen that branch adds, and the retirement of `MedLabel` in `ui.tsx` (coordinate with card 1's owner if still open).
- **Does:** §5.1 medicine page and reserve sheet; pack band palette (§3.1) in `MedicinePack`; pack hero on the info sheet; saved list as pack rows with an alert toggle; settings as native switches in groups.
- **Done when:** pharmacies are rows with a small "Rezervo"; 5 pharmacies visible at 390 × 844; pack colours never green or blue; mockup screens 2 and 3 match.

---

## 10. Open decisions for Genti

1. **Direction name and the cool neutral** instead of cream: yes / keep cream.
2. **Medicine names in sentence case** in lists (uppercase only on the pack): yes / keep uppercase.
3. **Doctor photos**: ask doctors to upload one at sign-up (recommended) / initials only.
4. **Optional packages** in §8: none now / `react-native-svg` for the pack.
5. Spend 10 minutes on Mobbin with his login for the searches in §2, if he wants more references before building.
