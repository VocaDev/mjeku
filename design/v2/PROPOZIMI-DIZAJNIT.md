# Mjeku v2: design proposal

**Status:** proposal, waiting for Genti's decision · **Date:** 25.11.2026 · **For:** the demo to Prof. Jakup Fondaj on 02.12.2026
**Files:** this document · [`mockups.html`](mockups.html) (16 screens, light and dark, with motion) · [`logo/index.html`](logo/index.html) (3 logo concepts)
**Scope:** look, feel and flows only. No `src/` changes in this proposal; data and Supabase come later.

The app works. It covers all 4 roles, and every flow passed the web click-through on 24.11. What it lacks is polish and calm: shouting uppercase headings, two search controls on one screen, a location warning that takes half the home screen, three buttons on every pharmacy card, and button text that fails contrast. This proposal keeps what already works (the medicine-label signature, the fonts, the tab structure) and fixes everything around it.

---

## 1. Top 10 changes

1. **Sentence case everywhere.** Uppercase stays only on the medicine name inside the label. Remove all uppercase eyebrows ("MIRËDITA", "TË KËRKUARA SHPESH") and the uppercase screen titles.
2. **One search on the patient home**, 58 px tall, with the question "Çfarë bari po kërkon?". Remove the search icon from the header.
3. **The location warning becomes one line** ("Afër: qendra e Mitrovicës · Ndrysho") instead of a card on every screen.
4. **One button per pharmacy card** ("Rezervo"). Calling and directions move to the pharmacy page.
5. **Patients see "Ka në stok / Pak të mbetura / S'ka"**, not exact box counts, plus trust signals: "E verifikuar", "Përditësuar para 12 min", "Hapur deri 22:00".
6. **A reservation ticket with a pickup code** that shows on the home screen while it is active, and a single "stamp" animation when it is confirmed. That is the one big motion moment in the app.
7. **Doctor list shows the next 3 free times on each card**, so booking takes 4 taps.
8. **Pharmacy "Sot" screen:** requests and reservations in one queue sorted by urgency, 56 px "E kemi / Nuk e kemi" buttons, and "Zhbëj" (undo) after every action.
9. **Faster stock:** ±1 saves instantly; tap the number for a keypad with +5/+10/+20/+50; a scan button and a "Pranim malli" (receive delivery) mode.
10. **Doctor day view** with a red "now" line, free gaps shown as dashed slots ("E lirë 17:30–18:30 · Blloko"), and a week strip to change day in one tap.

Plus: darker brand green so white button text passes contrast (today's `#00A651` with white is **3.19:1**, which fails AA for 17 px text; the new `#0B7A4B` is **5.39:1**), 4 patient tabs instead of 5 (news leaves the tab bar), and a new logo.

---

## 2. Who uses it, and what each one needs

| User | Situation | Needs most |
|---|---|---|
| **Patient, 40–65** (main user) | Has a prescription or a box in hand, often worried, sometimes for a parent | Big readable text, one obvious next step, certainty that the medicine will be there |
| **Patient, 18–40** | Quick, impatient, compares with apps they already like | Speed, a modern look, no forced sign-up |
| **Guest** | Just installed it, not sure yet | To try everything before giving an email |
| **Pharmacist** | Behind the counter between customers, one hand free, many short tasks | One-tap answers, fast stock changes, undo, nothing that blocks |
| **Doctor** | Checks the phone between two patients | Who is now, who is next, where is a free slot; mark arrived or no-show in one tap |
| **Admin** (us, for now) | Verifies licences a few times a week | Big document view, a checklist, two clearly separated decisions |

Genti's brief: mostly middle-aged patients, then younger ones; doctors must check and plan fast; pharmacies must add and remove stock very fast; the patient side must look good or nobody uses it.

**What "middle-aged" means for design.** People's ability to use websites drops about 0.8 % per year between 25 and 60, and people in their 40s already need larger text than designers in their 20s ([NN/g](https://www.nngroup.com/articles/usability-for-senior-citizens/)). Designing for a 55-year-old makes the app better for a 25-year-old too; the reverse isn't true.

---

## 3. Research findings

### 3.1 Older and middle-aged users

| Finding | Source |
|---|---|
| Two "golden rules" from 40 usability studies with people over 60: **simplify**, and **increase the size of and distance between controls**. Also: label every icon, give every screen a safe way out, keep focus on one action, prefer taps over gestures, minimise typing, make feedback obvious, give longer time-outs. | [Gomez-Hernandez et al., JMIR mHealth 2023, systematic review](https://pmc.ncbi.nlm.nih.gov/articles/PMC10557006/) |
| Touch targets at least **1 × 1 cm** (≈ 44–48 pt), with space between them; crowded targets cause wrong taps. Maps with packed pins make people struggle, so a list should be the default view. | [NN/g, Touch Targets](https://www.nngroup.com/articles/touch-target-size/) |
| Small, light-grey text is the most persistent complaint, even among teenagers. Interfaces that accept input in only one form, and error messages that are vague or easy to miss, frustrate older users. | [NN/g, Usability for Older Adults](https://www.nngroup.com/articles/usability-for-senior-citizens/) |
| Practical floors used by teams that design for over-60s: primary buttons ≥ 56 px, body ≥ 18 px, line height ≥ 1.6, no weights under 400, Atkinson Hyperlegible recommended; repeat key details on the confirmation screen; avoid hidden (hamburger) menus. | [Launchpad Design, 2026](https://launchpad-design.co.uk/app-design-older-users-uk-accessibility-ageing-population/) (practitioner article, not a study) |
| AA contrast is the minimum, aim for AAA where possible; never use colour alone; error messages say what went wrong and how to fix it. | [NHS digital service manual, accessibility: design](https://service-manual.nhs.uk/accessibility/design) |

### 3.2 Best apps in this space

| App | Pattern worth learning | Source |
|---|---|---|
| **Doctolib** (60 M accounts) | Moved to a bottom tab bar (Home, Appointments, Documents, Account). A "Book" tab was the **least used path (11 %)**, so they removed it and used a button instead. Marketing content that pushed appointment notices down confused people. | [Maze case study](https://maze.co/customers/doctolib-mobile-navigation/) |
| **KtoMaLek** (PL, 11 160 pharmacies, 4.8★ from 3.2 k ratings) | Search → pharmacies near you that have it → reserve → pick up and pay. **"Only a confirmed reservation guarantees the medicine is set aside"**; the user is told the status live, so they arrive when it is ready. This is exactly Mjeku's flow. | [ktomalek.pl](https://ktomalek.pl/), [App Store](https://apps.apple.com/ly/app/ktomalek/id1163165450) |
| **Zocdoc** | Search results are ranked and shown by **next available time**; 79 % of searches surfaced a free slot within 3 days. The time is on the result, not two screens deeper. | [Zocdoc engineering](https://zocdoc-engineering.medium.com/how-zocdoc-uses-technology-and-data-science-to-improve-patient-wait-times-dc2d9b4b2044), [Zocdoc agent skill](https://github.com/Zocdoc/zocdoc-agent-skill) |
| **NHS App** | Plain labels ("Your appointments", not "My health hub"), one question per step, confirmation repeats the details. | [Launchpad Design](https://launchpad-design.co.uk/app-design-older-users-uk-accessibility-ageing-population/), [NHS service manual](https://service-manual.nhs.uk/accessibility/design) |
| GoodRx, Practo, Tata 1mg | Not studied in depth this round (time box). Their common pattern (medicine page → list of pharmacies with a clear status and one action) matches what KtoMaLek does. | — |

Earlier competitor research (vault, 4 Nov) already showed nobody in Kosovo does cross-pharmacy stock, so the medicine flow is the product's face and gets the most polish.

### 3.3 Fast data entry for staff

| Finding | Source |
|---|---|
| Barcode scanning should take staff straight to the product record instead of typing; every change is a recorded movement (quantity, person, time) with a reason, and the scanned item is shown at once so a wrong match can be corrected. | [Shopify, barcode inventory](https://www.shopify.com/blog/barcode-inventory-management) and [Shopify, retail inventory](https://www.shopify.com/blog/retail-inventory-management); Huxly blog on scanning apps (all search summaries) |
| Good scanner panels offer **Add** (each scan +1, builds a count) and **Set** (type the total). | Qoblex blog on scanner stock adjustment (search summary) |
| Doctors hated setting slots day by day; a "same for all days" toggle fixed it. | [Doctor booking app case study, UX Collective](https://bootcamp.uxdesign.cc/ux-case-study-doctor-easy-doctors-appointment-booking-app-a2bd7042dc66) (search summary) |

"Search summary" means I read the result's summary in Brave, not the full page.

### 3.4 What I saw in the current app (web, 390 px, 25.11)

- Patient home: header search icon **and** a search field; uppercase eyebrows; the location card ("PO PËRDORIM QENDRËN E MITROVICËS") pushes "Kujdestare tani" below the fold and repeats on the medicine page.
- Medicine page: exact counts ("NË STOK: 39") shown to patients; three buttons per card.
- Atkinson Hyperlegible draws zero with a slash ("0,3 km", "500 mg"). It helps legibility, but in big numbers it looks technical. Big numbers (codes, times, stock) move to Archivo Narrow, which is already loaded.
- Pharmacy: three stat tiles above the queue; stock is ±1 only, so a delivery of 30 boxes is 30 taps.
- Doctor: the timeline is already good; it lacks a "now" marker, visible free gaps and a quick way to another day.
- Web: tab bar has text only, no icons.

---

## 4. Design direction

### 4.1 Three options

| Option | Feel | Palette | Type | Verdict |
|---|---|---|---|---|
| **A. Klinika e qetë** (expected) | White, calm, NHS-like, almost no personality | White, deep teal `#0F6E6E`, greys | System font (SF Pro / Roboto) | Maximum trust, but it looks like every health app. Genti's own fear: "if it doesn't look good, the patient won't use it". |
| **B. Etiketa** (distinctive, **my pick**) | Warm paper, the medicine-box label as the signature, calm and friendly | Paper `#F6F4EE`, ink `#16241E`, bottle green `#0B7A4B`, doctor blue `#2450B0`, request amber `#F2A007` | Atkinson Hyperlegible (all text) + Archivo Narrow (medicine names and big numbers only) | Evolves what exists: same fonts, same components, no new dependency. Fits the demo week. |
| **C. Blloqe ngjyre** (bold) | Saturated colour blocks per area, big rounded shapes, young | Strong green, blue and amber fills as backgrounds | Lexend or a geometric sans | Energetic, but loud for health, colour starts to carry too much meaning, and it means rebuilding every screen. |

**Why B.** It already has an idea nobody else has (the label with a coloured stripe), its body font was designed for low vision, both fonts are installed, and the remaining problems are execution, not concept. The work goes into hierarchy, flows and one good animation instead of a new costume. If Genti wants a bigger visual break, C is the one to try, at roughly double the build time.

### 4.2 Colour (roles, light and dark)

All text pairs checked with the WCAG formula (script in the session; values below).

| Role | Light | Dark | Use |
|---|---|---|---|
| `paper` | `#F6F4EE` | `#0F1513` | Screen background |
| `card` | `#FFFFFF` | `#18211D` | Cards, sheets, tab bar |
| `card2` | `#FBFAF6` | `#1F2A25` | Inset areas, keypad keys |
| `ink` | `#16241E` (14.6:1 on paper) | `#EDF1EC` (16.2:1) | Text |
| `muted` | `#55615A` (5.9:1 on paper) | `#A7B1AB` (7.5:1 on card) | Secondary text, never lighter |
| `line` | `#E2DED3` | `#2B3631` | Card borders (decorative) |
| `field` | `#7D8780` | `#6E7A73` | Input and ghost-button borders (≥ 3:1) |
| `green` + text on it | `#0B7A4B` + white (5.4:1) | `#3CCB82` + `#08140E` (9.0:1) | Pharmacy, availability, main patient actions |
| `greenSoft` / `greenText` | `#E2F3E9` / `#0B6B42` (5.7:1) | `#12301F` / `#5ED99A` (8.1:1) | "Ka në stok", active tab |
| `blue` + text on it | `#2450B0` + white (7.4:1) | `#86A9F2` + `#08140E` (8.0:1) | Doctors, appointments |
| `amber` + text on it | `#F2A007` + ink (7.5:1) | `#F3B23E` + `#08140E` | "Po kërkoj", requests, "Pak" |
| `amberText` on `amberSoft` | `#8A5300` on `#FCF0D4` (5.6:1) | `#F3B23E` on `#3A2E10` | Amber labels |
| `red` | `#B3261E` (6.5:1 on card) | `#FF8172` (6.8:1) | Out of stock, cancel, errors |

Rules: one accent per screen does the talking (green on patient and pharmacy screens, blue on doctor screens). Colour always comes with a word ("Ka në stok", not a green dot). Dark mode lowers saturation and uses lighter surfaces instead of shadows. The amber "Po kërkoj" card is the only tinted background on the patient side.

### 4.3 Type

| Style | Font | Size / line | Where |
|---|---|---|---|
| Title | Atkinson Hyperlegible Bold | 28 / 34 | One per screen, sentence case |
| Section | Atkinson Hyperlegible Bold | 20 / 26 | "Kujdestare tani", "Kërkesa të reja" |
| Body | Atkinson Hyperlegible Regular | **17 / 25** | Default text; never smaller for content |
| Meta | Atkinson Hyperlegible Regular | **15 / 21** | Addresses, times; the smallest size for text you need to read |
| Pill | Atkinson Hyperlegible Bold | 14 | Status pills only |
| Tab label | Atkinson Hyperlegible Bold | 13 | Tab bar only (platform norm) |
| Medicine name | Archivo Narrow Bold, uppercase | 22 (28 on the medicine page) | Only inside the label: it imitates the printed box |
| Big numbers | Archivo Narrow Bold, tabular | 24–64 | Pickup code, times, stock, distances |

Text must survive 130 % system font size (`maxFontSizeMultiplier` stays 1.3–1.4 only on titles and the tab bar). Licences: **Atkinson Hyperlegible** (Braille Institute) and **Archivo Narrow** (Omnibus-Type) are both SIL Open Font License 1.1; both have ë and ç in the weights used. Optional later: Atkinson Hyperlegible Next (2025, OFL, more weights), which would be one new package and Genti's call.

### 4.4 Icons

SF Symbols on iOS and Material Symbols Rounded on Android and web, as now (through `expo-symbols`). Material Symbols are Apache 2.0; SF Symbols may be used in apps on Apple platforms under Apple's licence. Style: outlined at weight 500, filled only for the active tab and for status checks. **Every icon has a text label** (research 3.1); icon-only buttons are allowed only for the bell and history, and those get an accessibility label. No emoji, no red cross; the pharmacy icon is a storefront.

### 4.5 Spacing, shape and touch

- Spacing scale 4 · 8 · 12 · 16 · 20 · 24 · 32; screen padding **18–20**; between cards **10**; above a section **22**.
- Radius: card 18, label 16, button 14, input 16, pill full; nested items get smaller radii.
- **Touch targets:** minimum **48 × 48**; primary actions **56** tall and full width; at least **12 px** between two opposite actions ("E kemi" and "Nuk e kemi", "Mirato" and "Refuzo" get 24). Destructive actions are text or outlined red, never next to the main button in the same colour.
- Elevation: one soft shadow in light mode, none in dark. Borders 1 px; the design should not depend on them.

---

## 5. Motion

Reanimated 4 and `expo-haptics` are already installed, so none of this needs a new dependency. Every animation has a **reduced-motion fallback** (`useReducedMotion()`): the end state appears at once, and colour or text changes keep the meaning. Genti's PC runs with reduced motion on, so `mockups.html` has a "Lëvizjet: ndiz" button to see them.

| Where | What | Timing | Why |
|---|---|---|---|
| **Reservation confirmed** (the one big moment) | "E rezervuar" stamp drops onto the ticket, then the 4 code digits rise one by one; success haptic | stamp 420 ms ease-out, no bounce; digits 320 ms, 40 ms apart | Turns "did it work?" into certainty; it's the moment people remember |
| Every button and card | Press scale 0.97 | 120 ms | Instant feedback (exists, keep) |
| Sheets (reserve, sign-in, keypad) | Slide up, background dims | 340 ms / 240 ms | Shows where the sheet came from (native sheets on device) |
| Pharmacy answers a request | Card collapses, snackbar "Euthyrox: E kemi · Zhbëj" | 240 ms; snackbar stays 5 s | Confirms the action without a dialog and allows undo |
| Stock ± | Number rolls up or down, row flashes green; light haptic | 180 ms; flash 700 ms | Staff see the change without reading |
| "Po kërkoj" waiting | Three slow amber rings around the icon; stop when the first answer arrives | 2.4 s loop | Shows the request is out there; stops so it never becomes decoration |
| Replies arriving | Row slides in | 300 ms | Draws the eye to the new answer |
| Doctor "now" line | Moves with the clock | each minute | Orientation in the day |

Not used: bounce, page-wide fade-ups, shimmer skeletons, parallax.

---

## 6. Per role

Tap counts start from the role's home screen with the app open.

### 6.1 Patient

**Keep:** the medicine label with the coloured stripe; the reservation flow confirmed by the pharmacy; "Po kërkoj këtë bar"; on-duty pharmacies on the home screen; native sheets, haptics and dark mode.

**Remove:** uppercase titles and eyebrows; the header search icon; the big location card (and its copy on the medicine page); exact stock numbers for patients; the 3-button pharmacy cards; "Lajme" as a tab (it becomes a short "Nga lajmet" section at the bottom of the home screen).

**Change:**
- Tabs: **Barnat · Mjekët · Të miat · Profili** (4). The badge on "Të miat" stays.
- Home leads with "Çfarë bari po kërkon?" and recent searches ("Kërkuar së fundi") instead of "popular".
- Medicine page: summary line "5 barnatore afër e kanë", list by distance, status pill + "Përditësuar para … min" + "E verifikuar".
- Reserve sheet text: "Barnatorja e konfirmon zakonisht brenda 10 minutave. Pas konfirmimit, bari të pret 2 orë." Button "Dërgo rezervimin".

**Add:**
- Active reservation ticket on the home screen (code, "Mbahet deri 18:40", time bar).
- Confirmation screen with the stamp, 64 px code, 3 steps (Dërguar, Konfirmuar, Gati), "Udhëzime", "Telefono".
- Doctor cards with the next 3 free times; booking button that repeats the choice ("Cakto të enjten, 17:00").
- Pharmacy page (from tapping a card): hours, call, directions, all its available medicines.

| Flow | Taps | Path |
|---|---|---|
| Find and reserve a medicine | **4** | search field → recent chip or result → "Rezervo" → "Dërgo rezervimin" |
| Ask nearby pharmacies | **2** from an empty result | "Pyet barnatoret afër" → confirm |
| Book a doctor | **4** | Mjekët → specialty chip → time on the card → "Cakto …" |
| Call an on-duty pharmacy | **1** | "Telefono" on the home screen |
| See the pickup code | **0** | on the home screen while active |
| Cancel an appointment | **3** | Të miat → "Anulo terminin" → confirm |

**How it should feel:** like a calm pharmacist who says "yes, they have it, it's waiting for you". Never two things shouting at once.

### 6.2 Guest

**Keep:** opens as a guest; login only for account actions, then returns to the action (guest-mode PR #8).
**Change:** the gate is a bottom sheet with the reason in plain words: title "Hyr për ta rezervuar", text "Barnatorja duhet të dijë kujt t'ia mbajë barin. Pas hyrjes të kthejmë këtu, te Paracetamol.", buttons "Hyr me email", "Krijo llogari", "Jo tani".
**Add:** the same sheet, with a matching title, for booking ("Hyr për të caktuar terminin") and for "Po kërkoj" ("Hyr që të të njoftojmë").
**Remove:** any screen that asks a patient to pick a role; staff entry stays under Profili.
**Taps:** +2 once (sheet → "Hyr me email"), then the original action continues.

### 6.3 Pharmacy

**Keep:** "E kemi / Nuk e kemi" answers; the stock hint "Sipas stokut: 0. Shiko raftin."; handover with a code; stock history; the on-duty badge.
**Remove:** the three stat tiles (replaced by one sentence: "2 kërkesa të reja · 1 për ta konfirmuar · 3 pa stok"); per-card patient distance where it isn't needed.
**Change:**
- Tabs: **Sot · Stoku · Rezervimet · Profili**. "Sot" merges new requests, reservations to confirm and reservations ready for pickup, in that order.
- Answer buttons 56 px, side by side, 12 px apart; "Konfirmo dhe mbaje" as the single action on a reservation.
- Every action gives a snackbar with "Zhbëj" for 5 s instead of a confirmation dialog.
- Stock: ±1 saves immediately; the number is tappable.

**Add:**
- **Keypad sheet** for exact amounts, with +5 / +10 / +20 / +50 and "Ruaj: 40 kuti".
- **"Pranim malli"** (receive delivery): scan → quantity → next box, all on one screen.
- **Scan button** in the stock search (needs the camera: `expo-camera` is a new dependency, so phase 2 and Genti's call; the button can open the search for the demo).
- "Shto bar" from the shared catalogue.
- Handover screen: 4 big code boxes that turn green when the code matches, then the reservation and "Dorëzuar".

| Flow | Taps |
|---|---|
| Answer a request | **1** (+1 to undo) |
| Confirm a reservation | **1** |
| Stock ±1 | **1** |
| Set an exact amount | **3** (number → digits → "Ruaj") |
| Mark out of stock | **2** (number → 0 → "Ruaj"), or long-press "Mbaroi" |
| Hand over | **2** + 4 digits ("Dorëzo" → code → "Dorëzuar") |

**How it should feel:** like a good till: fast, forgiving, never asks "are you sure?" when undo is possible.

### 6.4 Doctor

**Keep:** the timeline; "Erdhi / Nuk erdhi"; weekly hours that limit bookable slots; autosave of hours (demo-fixes).
**Remove:** the three stat tiles ("Termine të lira 0" was misleading); the separate "Në vijim" banner (the "Tani" card replaces it).
**Change:**
- Tabs: **Dita · Java · Orari · Profili**.
- "Tani" card on top: patient, reason, 30 min, two 56 px buttons.
- Done appointments fade; the next one has a "Pas" pill.

**Add:**
- Week strip (Mon–Sat) at the top; a dot means the day has appointments.
- Red "now" line in the timeline.
- Free gaps as dashed boxes: "E lirë 17:30–18:30" with "Blloko".
- Hours: "Njësoj si e hëna, Hën–Pre" (copy one day to the week) and "Mbyll një ditë".
- Tap an appointment → patient name, phone ("Telefono"), reason, history of visits with this doctor.

| Flow | Taps |
|---|---|
| See who is now and next | **0** |
| Mark arrived / no-show | **1** |
| Another day | **1** (week strip) |
| Block a free gap | **2** |
| Copy Monday's hours to the week | **1** |
| Close a whole day | **3** |

**How it should feel:** a glance, not a session. Ten seconds between two patients is enough.

### 6.5 Admin

**Keep:** verification queue, catalogue, approve/reject.
**Change:** one request per screen: large licence image (tap to zoom), a checklist ("Emri përputhet me regjistrin", address, expiry date), then "Mirato dhe publiko" (green) and, 24 px lower, "Refuzo" (red outline).
**Add:** reason chips on reject ("Licenca ka skaduar", "Emri nuk përputhet", "Dokumenti nuk lexohet"), which go into the email to the pharmacy or doctor.
**Taps:** approve **2**, reject with a reason **3**.

### 6.6 Shared rules

- **Copy:** plain Albanian, verbs that say what happens ("Dërgo rezervimin", "Dorëzuar", "Cakto të enjten, 17:00"). The result repeats the verb ("Rezervo" → "E rezervuar"). Errors say what to fix ("Kodi ka 4 shifra").
- **Formats:** `0,3 km`, `25.11.2026`, `17:00`, `+383 4X XXX XXX`.
- **States:** every list has an empty state with one action (e.g. "Ende s'ke rezervime. Kërko një bar."), loading uses static grey blocks, errors keep what was typed.
- **Safe exit:** every pushed screen has a labelled back ("‹ Kërko"), every sheet has "Anulo" or "Jo tani".

---

## 7. Logo

Three original concepts in [`logo/`](logo/index.html), each with the mark, an iOS icon (1024, no transparency), an Android adaptive icon (108 dp foreground inside the 66 dp safe circle + solid background + monochrome layer) and a check at 60, 29, 32 and 16 px. No red cross, no protected symbol, no other app's mark.

| Concept | Idea | Strength | Risk |
|---|---|---|---|
| **A. Etiketa (pick)** | The box label with the green stripe and a rounded "M", tilted −6° like a sticker | Same shape as the label in every list, so the icon and the app feel like one thing; reads well at 29 px; a simplified favicon (green tile + white M) for 16 px | Needs the wordmark next to it at first, until people know it |
| B. Kapsula M | Two capsules are the legs of the M, the V joins them | Clear "M" even at 16 px, speaks of medicine | Capsules are common in pharmacy apps |
| C. Pika | A location pin with a capsule inside: "medicine near you" | Strongest idea-in-one-glance, bright on the home screen | The first idea anyone has for a pharmacy finder, so it stands out least |

**Pick: A.** It is the only one that grows from this product's own interface; B and C would fit any medicine app. Before release: outline the wordmark (now live text in Atkinson Hyperlegible Bold), and export the PNGs (1024 iOS icon, Android foreground/monochrome, splash). Edge in headless mode can render the SVGs to PNG, so no new tool is needed.

One business note from the 4 Nov research: the name "Mjeku" is also used by mjeku.app (a Kosovo clinic SaaS). Fine for a university demo; check before any public launch.

---

## 8. Build plan

Ordered by demo value for 02.12.2026. **Chunk 0 goes first** (about half a day) because every other chunk uses its tokens and components. After that, chunks 1–8 can run **in parallel**: each one owns its files and only *reads* the shared ones. No chunk adds a dependency.

| # | Chunk | Owns (only these files change) | Demo value | Size |
|---|---|---|---|---|
| 0 | **Tokens and primitives** | `src/theme.ts`, `src/components/ui.tsx`, new `src/components/motion.tsx` (StampIn, TickNumber, PulseRings, Collapse), new `src/components/Toast.tsx` (snackbar with "Zhbëj"), `src/web.css` | Everything looks new at once | M |
| 1 | **Medicine → reserve → confirmation** (the product's core) | `src/app/patient/medicine/[id].tsx`, `src/app/patient/reserve.tsx`, `src/app/patient/reservation/[id].tsx`, `src/app/patient/medicine/map.tsx`, `src/app/patient/medicine/map.web.tsx` | Highest: the demo story | M |
| 2 | **Patient home and tabs** | `src/app/patient/(tabs)/(home)/index.tsx`, `src/app/patient/(tabs)/(home)/_layout.tsx`, `src/app/patient/(tabs)/_layout.tsx`, `src/app/patient/(tabs)/news.tsx`, `src/components/LocationNote.tsx`, `src/components/NewsFeed.tsx` | High: first screen | M |
| 3 | **Pharmacy role** | `src/app/pharmacy/**` (all tabs, `handover.tsx`, `stock-history.tsx`, `notifications.tsx`, layouts), `src/components/PharmacyActions.tsx`, `src/components/SwipeRow.tsx` | High: the other half of the demo | L |
| 4 | **Doctor role** | `src/app/doctor/**` | Medium | M |
| 5 | **Doctors list and booking (patient side)** | `src/app/patient/(tabs)/doctors/**`, `src/app/patient/doctor/[id].tsx`, `src/app/patient/book.tsx` | Medium | M |
| 6 | **Të miat, notifications, profiles, guest gate** | `src/app/patient/(tabs)/mine/**`, `src/app/patient/(tabs)/profile/**`, `src/app/patient/notifications.tsx`, `src/components/NotificationsScreen.tsx`, `src/components/NotificationsButton.tsx`, `src/components/ProfileScreen.tsx`, `src/components/GuestProfile.tsx`, `src/components/LoginRequired.tsx`, `src/components/status.tsx` | Medium | M |
| 7 | **Brand: logo, icon, splash, login screens** | `app.json` (icon, adaptive icon, splash), `assets/**`, `src/app/login.tsx`, `src/app/register.tsx`, `src/app/forgot.tsx`, `src/app/staff.tsx`, `src/components/Field.tsx`, `src/components/VerificationBanner.tsx` | Medium: first impression on the phone | S–M |
| 8 | **Admin** | `src/app/admin/**` | Low | S |

Not touched by any chunk: `src/data/**`, `src/auth/**`, `src/config/**`, `src/lib/**`, `package.json`. If a chunk needs a new API function, it asks the manager instead of editing `api.ts`.

**Suggested order with 3 parallel sessions after chunk 0:** (1, 3, 2) → (4, 5, 6) → (7, 8). If time runs short before 02.12, chunks 1–3 alone already change the demo story end to end; 8 can wait.

**Done means, for every chunk:** `npx tsc --noEmit` and `npx expo lint` clean; light and dark checked at 390 px on web; reduced motion on and off; font scale 130 % doesn't break the layout; no text under 15 px except pills and tab labels; every touch target ≥ 48; the mockup screen for that chunk matched.

**Later (not for the demo):** barcode scanning (`expo-camera`, new dependency), QR handover, Atkinson Hyperlegible Next, the pharmacy page as its own route, a "Java" week grid for doctors.

---

## 9. Open decisions for Genti

1. Direction: **B "Etiketa"** (recommended), or try C?
2. Logo: **A "Etiketa"** (recommended), B or C?
3. Patients see "Ka / Pak / S'ka" instead of exact counts: OK? (It matches PROPOZIMI-001: stock is "reported, not guaranteed".)
4. News leaves the tab bar and becomes a home section: OK?
