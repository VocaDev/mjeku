# Mjeku v3: audit of the "AI look"

**Date:** 06.12.2026 · **Build checked:** `0b1262b` (head of PR #9, after the native pass) · **How:** web build at 390 × 844, light and dark, Edge + Playwright, demo clock 07.12.2026 10:17. Screenshots are in [`shots/`](shots/) (light and dark, 15 screens each). Older pre-native shots were compared too.

**Verdict:** the app is not heavy slop. There are no purple gradients, glows, emoji or hype copy, and the flows are good. The "AI-made" feeling comes from the **component kit**: every piece of content is a white rounded card on cream paper, with a coloured stripe on the left, a pill next to the title and an outlined capsule button under it. The kit is the same on every screen and for every role, so nothing feels designed for *this* product. Second cause: there is **no picture of anything** in the app, not even of a medicine.

Severity: **High** = the first thing a viewer notices · **Med** = adds up across screens · **Low** = polish.

---

## 1. App-wide tells

| # | Tell | Where | Severity |
|---|---|---|---|
| G1 | **Cream paper.** `paper #F6F4EE` is within a few steps of `#F4F1EA`, the warm cream that reads as "made with Claude" (designer fundamentals §10). With a bottle-green accent and a narrow display face, the whole app sits in that family. | every screen, light | High |
| G2 | **Everything is a card.** White, radius 20, soft shadow, 16 px padding, 10 px apart. Pharmacies, doctors, appointments, requests, stock rows, stats, the gate, the ticket: all cards. NN/g: card layouts are *less scannable than lists* and a poor choice for homogeneous items people compare. Mjeku's lists are exactly that. | 02, 07, 10, 11, 12, 13, 15 | High |
| G3 | **Left colour stripe on cards.** Meant as the medicine-label signature, now used on 6 screens in 4 colours (green, amber, red, blue), so it stopped meaning anything. A coloured left border on a rounded card is one of the most common generated-UI patterns. | 02 header, 10, 11, 12, old Mine | High |
| G4 | **Pill everywhere.** Status pills ("Ka në stok", "Recetë", "Kryer", "Pas", "Kujdestare sot", "2 me vonesë", "Tani · 10:00"), filter chips, time slots, buttons and the segmented control are all full capsules. Count on one screen: medicine page shows 7 capsules above the fold, doctor page 13. | 02, 07, 08, 10, 13, 15 | High |
| G5 | **Outlined capsule buttons in pairs.** "Telefono / Udhëzime", "E kemi / Nuk e kemi", "Erdhi / Nuk erdhi", "Hyr me email / Krijo llogari": the second action is always a same-size outlined capsule, so every screen has the same silhouette. | 04, 06, 08, 10, 13, 03 | Med |
| G6 | **Middle-dot meta chains.** "Mjeke familjare · Ordinanca Krasniqi · 0,5 km", "100 IU/ml · stilolaps · para 35 min · 2,4 km", "1 kuti · 20 tableta". Nearly every row has one; chains of 3–4 bits are hard to scan for a 55-year-old. | 02, 07, 08, 10, 12 | Med |
| G7 | **No imagery at all.** No medicine drawing, no doctor photo, no pharmacy. The only "visual" is text in Archivo Narrow. A user cannot recognise "the blue inhaler" or "Dr. Arta" at a glance. | all | High |
| G8 | **Icon tile above a heading.** Lock in a tinted rounded square, then title, text, stacked buttons: the generic empty/gate state. | 03, 09 | Med |
| G9 | **Flat hierarchy.** Title 28 bold, section 20 bold, card title 17 semibold, uppercase narrow 22 for medicines. The uppercase narrow names are louder than the section titles, so the eye lands on "INSULINË LANTUS" before "Kërkesa të reja". | 02, 10, 11, 12 | Med |
| G10 | **Uniform spacing.** Gaps of 10–20 px between almost everything: search, location line, chips, tip box and section title on the home screen are all about 16 apart, so nothing groups. | 01, 04, 08 | Med |
| G11 | **The same location line on three screens.** Pin icon + "Afër: qendra e Mitrovicës" + green "Ndrysho" on home, medicine and doctors. | 01, 02, 07 | Low |
| G12 | **Dark mode glows.** Mint `#3CCB82` filled buttons and stripes on near-black look neon; 3 big mint buttons per screen on Sot. | dark 10, 11, 05 | Med |
| G13 | **Colour coding overload.** Amber means "request", "Recetë", "Pak" and "Shiko raftin" at the same time; blue means doctor, "verified" and links. | 02, 10 | Med |

---

## 2. Screen by screen

### Patient and guest home: [`light-01-guest-home`](shots/light-01-guest-home.jpg), [`light-04-patient-home`](shots/light-04-patient-home.jpg), [`dark-01`](shots/dark-01-guest-home.jpg)
- **Pale blue tip box** ("Kërko barin, rezervoje dhe merre me kod…" + "Mbyll"): a decorative tinted banner that pushes "Kujdestare tani" down. Onboarding text in a box is a template move. (G10, G13)
- **Three outlined chips** "Paracetamol · Ibuprofen · Aspirin": the generic "popular" row; for a returning user, recent searches are more useful. (G4)
- **"Kujdestare tani"** is a card holding two rows, each with an outlined "Telefono" capsule: two identical capsules stacked. (G2, G5)
- **"Nga lajmet"** shows an error sentence ("Lajmet s'u ngarkuan. Kontrollo internetin.") as content on the home screen. On the web this is CORS; on a phone it can be weak data. The error state is doing the job of a section.
- **No single strong thing.** The screen is grey text and outlines; nothing on it could only be Mjeku.

### Medicine page: [`light-02-medicine`](shots/light-02-medicine.jpg), [`dark-02`](shots/dark-02-medicine.jpg)
- **Header is a striped card** with "PARACETAMOL" in uppercase and a grey "Pa recetë" tag. (G3, G4)
- **Each pharmacy is a 5-layer card:** name + km, blue verified line, "Adresa dhe telefoni" accordion, green "Ka në stok" pill, green "Rezervo" capsule. Only 2.5 pharmacies fit on a screen; GoodRx and gesund.de fit 5–6 rows. (G2)
- **"E verifikuar" on every row.** If every listed pharmacy is verified, the badge is decoration; it belongs on the pharmacy page or as a rule ("Vetëm barnatore të verifikuara").
- **Calendar icon** next to "5 barnatore afër e kanë": wrong metaphor (it's a place, not a date).

### Guest reserve gate: [`light-03-guest-reserve-gate`](shots/light-03-guest-reserve-gate.jpg)
- Lock in a tinted tile above the title; full-width filled + outlined capsules + "Jo tani". (G8, G5)
- The sheet does not say *what* will happen after sign-in ("you'll come back here with Paracetamol selected" is in small text).

### Reserve sheet: [`light-05-reserve-sheet`](shots/light-05-reserve-sheet.jpg)
- Mostly good. The **grey info box with a clock icon** is a boxed caption; it can be a plain line under the button. "Për mua / Për dikë tjetër" are two pills where a native segmented control fits. No picture of what you are reserving. (G4, G7)

### Ticket (pending): [`light-06-ticket`](shots/light-06-ticket.jpg)
- **Card inside a screen of cards:** ticket card, then a pharmacy card with an ink "Udhëzime" capsule and an outlined "Telefono" capsule, then a floating red "Anulo rezervimin". (G2, G5)
- While pending there is **no code and no object**, so the screen most people will stare at for 10 minutes is three grey bars and a paragraph.
- Keep: the perforation notches and the 3-step bar are real ideas.

### Doctors list: [`light-07-doctors`](shots/light-07-doctors.jpg)
- **Initials in tinted squares** ("AK", "BH", "VB"): the default avatar of generated UIs. (G7)
- **Every card** has a calendar icon + "E lirë sot" + three outlined blue capsules. Outlined slots look like form inputs, not like times you can take. (G4)
- Two meta chains per card. (G6) The chip row is cut at the right edge with no hint.

### Doctor page: [`light-08-doctor-page`](shots/light-08-doctor-page.jpg)
- "Telefono / Udhëzime" outlined pair under the name. (G5)
- **6 boxed day tiles + 7 outlined slots + a reason field + a disabled grey bar**: 15 outlined shapes on one screen. Zocdoc shows the same choice as one filled grid. (G4)

### Të miat as guest: [`light-09-mine`](shots/light-09-mine.jpg)
- Same lock-tile gate, centred vertically with a big empty top half. (G8)

### Pharmacy "Sot": [`light-10-pharmacy-sot`](shots/light-10-pharmacy-sot.jpg), [`dark-10`](shots/dark-10-pharmacy-sot.jpg)
- **Request cards:** amber stripe + uppercase name + amber "Recetë" pill + amber "Sipas stokut: 0. Shiko raftin." + two 56 px buttons. Amber carries three meanings. (G3, G13)
- "Kujdestare sot" green pill next to the title. (G4)
- Dark: two mint buttons per request glow on black. (G12)
- Keep: the summary sentence with bold numbers, the 56 px answer buttons, the one queue.

### Pharmacy stock: [`light-11-pharmacy-stock`](shots/light-11-pharmacy-stock.jpg)
- **Each row is a striped card** (green/red/amber), ~76 px tall: 5 medicines per screen. A real pharmacy has hundreds; this needs 9–10 rows per screen. (G2, G3)
- **"Pranim malli"** is a full-width ink capsule that is the loudest thing on the screen, above the list it acts on.
- Filter chips wrap to a second line ("Kërkohen (2)" alone). (G4)
- Steppers: two outlined circles around a dashed-underlined number; three different shapes for one control.

### Pharmacy reservations: [`light-12-pharmacy-reservations`](shots/light-12-pharmacy-reservations.jpg)
- Ink capsule "Dorëzo me kod" + segmented + striped card with a full-width green button and a red "Refuzo" link. The page-top ink button competes with the green one in the card.

### Doctor day: [`light-13-doctor-day`](shots/light-13-doctor-day.jpg), [`dark-13`](shots/dark-13-doctor-day.jpg)
- **6 boxed day tiles** with dots: a calendar written as cards. Apple Calendar and Fantastical use a letter + number row with a filled circle. (G2)
- **Done visits look as loud as upcoming ones:** white cards with green "✓ Kryer" pills. (G4)
- The current visit has a 2 px blue border **and** a "Tani · 10:00" pill **and** two big buttons: three signals where one will do.
- Keep: time column, red "now" line, dashed free gap ("E lirë 11:00–11:30").

### Doctor week: [`light-14-doctor-week`](shots/light-14-doctor-week.jpg)
- One card per day with rows inside: fine structure, but it's another card stack; "8 termine të lira" in blue on the right reads as a link.

### Admin home: [`light-15-admin-home`](shots/light-15-admin-home.jpg)
- **"Mirëmëngjes, Admin"** greeting line. (copy tell)
- **2 × 2 stat tiles** with big numbers in green, blue, amber and ink: the dashboard template. (G4, G13)
- Action card with a 2 px amber border + red "2 me vonesë" pill + green button.

---

## 3. What is already good (keep it)

- Flows and tap counts from v2 (4 taps to reserve, pickup code, one queue for pharmacies, keypad, undo toast).
- Native header, large titles on iOS, native tabs and sheets, native segmented control on phones.
- Bottle green `#0B7A4B` (5.4:1 with white), 17 px body, 48/56 px targets.
- The doctor timeline idea (time column, now line, dashed gaps).
- The ticket perforation and the stamp moment.
- The medicine-info branch's `MedicinePack` drawing (`claude/med-info-saved-5e7a42`, `src/components/MedicinePack.tsx`): the missing image, already built. v3 makes it the visual of the whole app.

## 4. Tally

| Group | Found |
|---|---|
| Surfaces and colour | cream paper, card-on-everything, stripes, dark-mode mint, colour overload |
| Components | pills ×7 kinds, outlined capsule pairs, stat tiles, icon tiles, initials avatars |
| Type | flat hierarchy, uppercase narrow names louder than sections |
| Spacing | 10–20 px everywhere, no grouping |
| Copy | greeting line (admin), error as content (home news), middle-dot chains |
| Visuals | none |
| Motion | fine (press scale, one stamp moment); nothing looping |

**Mode for the fix:** light-to-medium slop, so **polish mode with one structural change**: keep the brand green, the flows and the native shell; replace the card kit with grouped lists, remove stripes and most pills, and give every main screen one real object (the medicine pack, the ticket, the doctor's day). The plan is in [`PLAN.md`](PLAN.md).
