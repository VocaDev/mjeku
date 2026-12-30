# Komponentët e Mjekut

Si ndërtohet një ekran me dizajnin v4, drejtimi "Tani". Ky skedar mjafton: çka ekziston, me cilat props, dhe rregullat.

- Komponentët importohen nga `@/components/ui`, statuset nga `@/components/status`, kreu i skedave nga `@/components/nav`.
- Ngjyrat, shkronjat, hapësirat dhe rrezet vijnë nga `@/theme`. Asnjë ngjyrë me dorë (`#…`) jashtë `theme.ts`.
- Dy ekrane të gatshme si shembull: [ballina e pacientit](../src/app/patient/(tabs)/(home)/index.tsx) dhe [bileta](../src/app/patient/reservation/[id].tsx).
- Komponentët e vjetër punojnë ende, por janë `@deprecated`. Zëvendësimet janë [në fund](#nga-e-vjetra-te-e-reja).

## Ideja

Ekrani i thotë njeriut **çka të bëjë tani**. Ajo gjë, dhe vetëm ajo, qëndron në një bllok të errët në krye. Gjithçka tjetër është listë e qetë mbi të bardhë, me vija të holla. Kur s'ka asgjë për të bërë, blloku nuk ekziston.

## Rregullat për çdo ekran

1. **Më së shumti një `NowBlock` për ekran**, dhe vetëm kur ka diçka për të bërë tani. Kurrë si zbukurim, kurrë bosh.
2. **Lista, jo karta.** `Section` > `Group` > `Row`. Rreshtat shkojnë nga skaji në skaj të tekstit, me një vijë poshtë.
3. **Një buton i mbushur për ekran.** Në bllok është i bardhë. Jashtë tij `green`, ose `blue` për mjekët dhe terminet. I dyti është `outline` në bllok dhe `tonal` jashtë. Te rreshtat, `soft` me `size="small"`.
4. **Blu vetëm për mjekët dhe terminet.** Portokallia vetëm për "pak" ose "po pret". E kuqja vetëm për gabim, refuzim dhe anulim.
5. **Statusi është fjalë me ngjyrë** (`StatusText`), jo kapsulë.
6. **Pranë çdo bari në listë: `FormIcon`, dhe forma e shkruar** (`formLabel`). Vizatimi vetëm nuk mjafton kurrë.
7. **Numrat që hapin listë janë `CountRow`**, njëri nën tjetrin. Jo kuti me numra të mëdhenj.
8. **Faktet ndahen me presje**, më së shumti dy në një rresht: "900 m, hapur deri 20:00". I treti kalon poshtë: `meta={['…', '…']}`.
9. **Katër gjendje në çdo ekran:** `LoadingRows`, `EmptyState`, `ErrorState`, `OfflineNote`.
10. **Hapësirën e vendosin komponentët:** `Section` lë 32 sipër dhe 4 nën titull. Mos shto margjina me dorë.
11. **Butoni thotë çka ndodh:** "Dërgo rezervimin", "Rezervo te Ibri". Jo "Vazhdo", jo "OK".
12. **Ekrani provohet** në dritë dhe errësirë, 390 px, tekst 130%, dhe me lëvizjet e fikura.

### Bëj dhe mos bëj

| Bëj | Mos bëj |
|---|---|
| Një vijë e hollë mes rreshtave | Karta të bardha me hije, shirita anësorë me ngjyrë |
| Fjala "Gati" me jeshile | Kapsulë me sfond, emoji, pikë me ngjyrë pa fjalë |
| Ikona e thjeshtë, pa sfond | Ikona në katror a rreth me ngjyrë |
| Ngjyrë e plotë në bllok | Gradiente, shkëlqime, xham |
| `CountRow` njëri nën tjetrin | Rrjetë me kuti statistikash |
| "Insulinë Lantus" | "INSULINË LANTUS" |
| Butona me rreze 12 | Butona krejt të rrumbullakët |
| Të heqësh QR-në kur s'ka vlerë | Kod i sajuar, ikonë barkodi që s'bën gjë |
| Shifra të zakonshme kudo | `tabular-nums`: Onest lë vrimë rreth "1" dhe ora lexohet "1 0:00" |

### Aksesueshmëria

- Shkruaj `aria-checked`, `aria-selected`, `aria-disabled`, `aria-busy`, `aria-expanded`. **Mos përdor `accessibilityState`:** në web nuk del fare.
- Asnjë buton brenda një butoni. Te `Row`, çka shtypet veçmas shkon te `action` ose `footer`, kurrë te `trailing`.
- Çdo gjë që shtypet është së paku `touch.hit` (44, në Android 48).
- Butoni që përsëritet në listë e thotë objektin: `accessibilityLabel="Rezervo te Barnatorja Qendra"`.
- `ListEmptyComponent` i një `FlatList` duhet të jetë një element i vetëm, jo fragment `<>…</>`: përndryshe në web del gabimi "Invalid prop `onLayout`".

## Një ballinë e plotë

```tsx
export default function PharmacyToday() {
  const { data, error, refresh } = useQuery(loadToday, []);
  const { refreshing, onRefresh } = useRefresh(refresh);
  const ask = data?.requests[0];

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}
      bar={<TopBar title="Barnatorja Ibri" right={<NotificationsButton />} />}
      block={ask ? (
        <NowBlock title={`A e keni ${ask.medicine.name}?`} form={ask.medicine.form}
          lines={[`1 kuti, për ${ask.patientName}`, `${distanceLabel(ask.km)}, pyeti ${timeAgo(ask.createdAt)}`]}
          action={{ label: 'E kemi', onPress: yes }} secondary={{ label: "S'e kemi", onPress: no }} />
      ) : null}>
      {error && data ? <OfflineNote onRetry={onRefresh} /> : null}
      {!data ? (error ? <ErrorState onRetry={onRefresh} /> : <LoadingRows />) : (
        <Group>
          <CountRow label="Gati për marrje" count={data.ready} onPress={openReady} />
          <CountRow label="Pa stok" count={data.empty} tone="low" onPress={openEmpty} />
        </Group>
      )}
    </Screen>
  );
}
```

`useQuery` e mban `data` të fundit edhe kur rifreskimi dështon. Prandaj `error && data` = të dhëna të vjetra (`OfflineNote`), `error && !data` = asgjë për të treguar (`ErrorState`).

## Ekrani

`Screen` ka tri mënyra:

| Lloji | Si shkruhet |
|---|---|
| Ballina e një roli | `<Screen bar={<TopBar … />} block={kaDiçka ? <NowBlock … /> : null}>`. Te `_layout` duhet `headerShown: false` |
| Çdo skedë tjetër | `<Screen large>` me `<TopTitle title="…" />` si fëmijë të parë |
| Ekran i hapur | `<Screen>`; titullin e jep kreu native |

Kur `block` mungon, `bar` bie vetë mbi të bardhë. Shiriti i statusit merr ngjyrën e bllokut vetë.

| Komponenti | Props | Për çka |
|---|---|---|
| `Screen` | `bar`, `block`, `tone` (`green`, `blue`), `large`, `header`, `refreshing`, `onRefresh`, `avoidKeyboard` | Trupi. `tone="blue"` te mjeku. `avoidKeyboard` kur ka fushë teksti (iOS) |
| `TopBar` | `title`, `onPress`, `expanded`, `accessibilityLabel`, `right` | Rreshti i parë: vendi, barnatorja, data. Me `onPress` merr shigjetë |
| `TopTitle` (nav) | `title`, `right`, `children` | Titulli i një skede. Në iOS bëhet titull i madh native |
| `Title` | `style` | Titulli 30 i një flete, ose i ballinës pa bllok |
| `Section` | `title`, `count`, `right`, `footnote`, `style` | Titull, grup, shënim |
| `SectionTitle` | `count`, `right` | Vetëm titulli, kur rreshtat janë në `FlatList` |
| `Body`, `Meta`, `Footnote` | `style` | Tekst 17, 15 dhe 14 |
| `SheetBody` | – | Trupi i një flete |
| `HeaderAction` | `icon`, `label`, `accessibilityLabel`, `badge`, `onPress` | Veprim në krye. Pa `label` duhet `accessibilityLabel` |

## `NowBlock`

```tsx
<NowBlock title="Bari yt është gati" form="stilolaps"
  lines={['Insulinë Lantus', 'Barnatorja Qendra, 350 m', 'Merre deri në 16:40']}
  action={{ label: 'Trego kodin', onPress: openTicket }} />

// mjeku: <Screen tone="blue" block={…}>
<NowBlock kicker="Tani, 10:00 deri 10:30" title="Teuta H." lines={['Rezultatet e gjakut']}
  action={{ label: 'Erdhi', onPress: arrived }} secondary={{ label: 'Nuk erdhi', onPress: missed }} />
```

| Prop | Çka është |
|---|---|
| `title` | Çka po ndodh, në një fjali të shkurtër. I vetmi i detyrueshëm |
| `kicker` | Një rresht mbi titull: koha |
| `lines` | Më së shumti tri, një fakt për rresht. Vlerat `null`, `false` dhe `undefined` kalohen |
| `form` | Forma e barit: vizatimi del djathtas |
| `picture` | Figurë tjetër në vend të formës, p.sh. `Avatar` |
| `action`, `secondary` | `{ label, onPress, icon, busy, disabled, accessibilityLabel }`. I pari i bardhë, i dyti me kornizë |
| `tone` | `blue` për mjekun. Brenda `Screen tone="blue"` vendoset vetë |
| `children` | Rrallë: diçka mes tekstit dhe butonave |

Te `block` i `Screen` ngjitet në krye. Kudo tjetër bëhet brez nga skaji në skaj, si te bileta e refuzuar. Nuk futet brenda `Group`.

## Lista

### `Group` dhe `Row`

```tsx
<Section title="Kujdestare sonte" right={<Meta>deri 08:00</Meta>}>
  <Group>
    <Row title="Barnatorja Ibri" meta="Rr. Agim Hajrizi, 900 m" status={<StockStatus qty={free} />} onPress={openPharmacy}
      action={<Button label="Telefono" variant="soft" size="small" accessibilityLabel="Telefono Barnatorja Ibri" onPress={phone} />} />
  </Group>
</Section>
```

| Prop i `Row` | Çka është |
|---|---|
| `title` | Teksti kryesor. I vetmi i detyrueshëm |
| `meta` | Një rresht, ose listë rreshtash |
| `status` | `StatusText` nën meta |
| `leading` | `FormIcon`, `Avatar`, `RowTime` ose `Icon` |
| `trailing` | Vlerë djathtas që nuk shtypet: "35 min" |
| `action` | Diçka djathtas që shtypet veçmas: `Button`, `Stepper` |
| `footer` | Poshtë, në gjerësi të plotë: `ButtonPair`, `SlotRow` |
| `chevron` | Hap një ekran tjetër |
| `destructive` | Tekst i kuq: "Dil nga llogaria" |
| `disabled`, `busy` | Nuk shtypet; `busy` tregon edhe rrotën |
| `quiet` | E kryer ose e kaluar: titulli zbehet |
| `dense` | 60 i lartë, për listat e stokut |
| `align="top"` | Kur teksti është shumë më i lartë se figura |
| `onPress`, `onLongPress` | |
| `accessibilityLabel`, `accessibilityHint`, `accessibilityRole` | Zakonisht s'duhen: teksti i rreshtit lexohet vetë |

Çdo rresht e vizaton vetë vijën e tij. Prandaj mund të jetë me kusht, brenda `Collapse` ose `SwipeRow`, dhe `renderItem` i një `FlatList` kthen drejt `Row`.

### Rreshtat e tjerë

| Komponenti | Props | Shembull |
|---|---|---|
| `CountRow` | `label`, `count`, `onPress`, `tone` (`neutral`, `low`), `expanded`, `accessibilityHint` | `<CountRow label="Gati për marrje" count={4} onPress={…} />`. Zeroja zbehet vetë. Me `expanded` lista hapet poshtë rreshtit |
| `RowTime` | `children`, `quiet` | `<Row align="top" leading={<RowTime>10:30</RowTime>} title="Ardit M." meta="Dhimbje fyti" />` |
| `ValueRow` | `label`, `value`, `strong`, `chevron`, `busy`, `disabled`, `onPress`, `accessibilityHint` | `<ValueRow label="Prodhuesi" value="GSK" />`. Vlera e gjatë zbret nën etiketë |
| `SwitchRow` | `title`, `meta`, `value`, `onChange`, `disabled`, `tone` | `<SwitchRow title="Kujdestare sot" value={on} onChange={setOn} />` |

Ka edhe një `SwitchRow` të vjetër te `@/components/SwitchRow`. Përdor këtë nga `ui`.

## Format e barnave

```tsx
<Row leading={<FormIcon form={m.form} />} title={`${m.name} ${m.strength}`} meta={`${formLabel(m.form)}, ${rxLabel(m).toLowerCase()}`} />
```

- `FormIcon`: `form` (emri zyrtar, siç është te bari) dhe `size` (44 në rreshta, 64 deri 84 në bllok, 92 te faqja e barit). Nuk ka sfond, dhe ngjyrat i merr nga ajo ku qëndron.
- `formLabel(form)`: "Stilolaps", "20 tableta". Shkruaje gjithmonë pranë vizatimit: lexuesi i ekranit nuk e sheh vizatimin.
- `formKey(form)`: çelësi i vizatimit. Fiton pjesa më e gjatë që gjendet në emër: "pluhur për injeksion" është injeksion, jo qeskë. E panjohura merr një kuti.
- 13 vizatimet: `tablete`, `kapsule`, `shurup`, `injeksion`, `stilolaps`, `inhalator`, `sprej`, `krem`, `supozitor`, `qeske`, `pika-sy`, `flaster`, `panjohur`. Formë e re në katalog: shto një rresht te `NAMES` në `src/components/ui/forms.ts`.
- Pikat për veshë e për hundë, shamponi, garza dhe format e tjera pa vizatim të vetin marrin kutinë. Mos u jep shishen me lugë: ajo thotë "pihet".
- Te barnatorja, `PharmacyMedicine` (`@/components/PharmacyActions`, me `medicine`) i shkruan bashkë vizatimin, emrin dhe formën.
- `Avatar`: `name`, `photo` (`doctor.photo`), `size` (40, 52, 72 ose 96) dhe `described`. Tregon shkronjat e para kur s'ka fotografi, derisa ngarkohet dhe kur nuk hapet. Në rresht lexuesi i ekranit e kapërcen, sepse emri është pranë; `described` e lexon «Fotografia e Dr. Arta Krasniqi», për fotografinë që qëndron vetëm.
- `MedicinePack` (`@/components/MedicinePack`) tregon foton kur ka `imageUrl`, përndryshe vizatimin. Për krye të faqes së barit.

## Fjalët e gatshme

| Funksioni | Jep |
|---|---|
| `distanceLabel(km)` | "350 m", "1,3 km" |
| `rxLabel(medicine)` | "Me recetë", "Pa recetë", ose "Pyet farmacistin nëse duhet recetë" kur `rxKnown` është `false` |
| `shortPharmacy(name)` | "Barnatorja Ibri" → "Ibri", për butona dhe tituj |

## Butonat

```tsx
<Button label="Dërgo rezervimin" variant="green" busy={sending} onPress={send} />
<ButtonPair>
  <Button label="E kemi" variant="green" onPress={yes} />
  <Button label="S'e kemi" variant="tonal" onPress={no} />
</ButtonPair>
```

| `variant` | Kur |
|---|---|
| `green`, `blue` | Veprimi kryesor. Mbi bllok bëhet vetë i bardhë |
| `tonal` | Veprimi i dytë, mbi të bardhë |
| `outline` | Veprimi i dytë mbi bllok ose biletë |
| `soft` | Veprim i vogël që përsëritet në rreshta ("Rezervo"), me `tone` |
| `text` | Veprim i qetë ("Të gjitha"), me `tone` |
| `destructive` | Tekst i kuq |

- Lartësia është 56. `size="small"` është 48, për fundin e rreshtit.
- `tone`: `green`, `blue` ose `neutral`, vetëm për `text` dhe `soft`.
- `icon={{ ios: 'phone', md: 'call' }}`: ngjyra vjen vetë.
- `busy` gjatë dërgimit; teksti mbetet i njëjtë. `disabled` kur ende s'mund të shtypet.
- Shkruaje gjithmonë `variant`-in: pa të del butoni i zi i vjetër.

## Zgjedhjet

| Komponenti | Props | Kur |
|---|---|---|
| `FilterTabs` | `tabs` (`{ key, label, count }`), `selected`, `onSelect`, `tone`, `accessibilityLabel` | Pjesët e një liste, me numra: "Të reja 1, Gati 4". Nën titull |
| `FilterBar` + `FilterButton` | `accessibilityLabel` · `label`, `active`, `onPress` | Filtrim sipas llojit: specializimet |
| `Segmented` | `values`, `index`, `onChange`, `accessibilityLabel`, `forceDark` | 2 deri 4 opsione të shkurtra në një formular |
| `Stepper` | `value`, `onChange(next, delta)`, `min`, `max`, `of`, `onPressValue`, `disabled` | Sasia. `onPressValue` hap tastierën |
| `DayStrip` | `days`, `selected`, `onSelect`, `tone`, `markedLabel` | Zgjedhja e ditës. `markedLabel` thotë çka do të thotë pika |
| `SlotGrid` | `slots`, `selected`, `onSelect`, `tone`, `accessibilityLabel` | Orët e lira, 4 në rresht |
| `SlotRow` | `label`, `slots`, `onSelect`, `more`, `onMore`, `of`, `tone` | "Sot 11:00 12:00 13:00 +5" te lista e mjekëve. Në ekran të ngushtë tregon më pak orë dhe i shton te "+" |
| `SearchField` | `value`, `onChangeText`, `label`, `shortLabel` (kur `label` s'zë vend), `onScan`, `trailing`, `ref`, dhe props e `TextInput` | Kërkimi. Formularët përdorin `Field` |

```tsx
<FilterTabs accessibilityLabel="Rezervimet" selected={tab} onSelect={setTab}
  tabs={[{ key: 'new', label: 'Të reja', count: 1 }, { key: 'ready', label: 'Gati', count: 4 }, { key: 'closed', label: 'Të mbyllura' }]} />
<DayStrip days={week.map((start) => ({ ...dayItem(start, today), marked: freeOn(start) > 0 }))} selected={day} onSelect={setDay} />
<SlotGrid slots={slots.map((t) => ({ key: t, label: hhmm(t) }))} selected={slot} onSelect={setSlot} />
```

`SearchField` e tregon barkodin vetëm kur i jep `onScan`. Mos ia jep derisa skanimi të punojë vërtet.

## Dita e mjekut: `DayBar`

```tsx
<DayBar from="09:00" to="13:30" note="11:00 e lirë"
  slots={visits.map((v) => ({ key: v.start, state: v.status === 'done' ? 'done' : isNow(v) ? 'now' : 'booked' }))} />
```

Një qelizë për vizitë. `state`: `done` (gri), `now` (blu e plotë), `booked` (me kornizë), `free` (me vija), `missed` dhe `blocked` (e zbehtë). Është figurë për t'u lexuar me një shikim: nuk shtypet, vizitat vetë janë rreshtat poshtë. Vendoset menjëherë nën bllok.

## Statusi

```tsx
<StatusText tone="low" label="Edhe 2 kuti" />
<StatusText tone="ok" label="Ka në stok" icon={null} />
```

`tone`: `ok` (jeshile), `low` (portokalli), `out` (e kuqe), `info` (blu), `neutral`. Fjalët e gatshme janë te `@/components/status`: `ReservationStatusText` dhe `AppointmentStatusText` (me `status`), `StockStatus` (me `qty`). Mos i shkruaj me dorë. Kur statusi hyn në një fjali, merre ngjyrën me `statusColor(c, 'ok')`.

## Gjendjet

| Komponenti | Props |
|---|---|
| `LoadingRows` | `count` (4), `leading` (`thumb` ose `avatar`) |
| `EmptyState` | `title`, `text`, `actionLabel`, `onAction`, `tone`, `secondaryLabel`, `onSecondary` |
| `ErrorState` | `onRetry`, `title`, `text`, `busy` |
| `OfflineNote` | `onRetry`, `text` |
| `Notice` | `tone` (`info`, `warn`, `error`), `text`, `actionLabel`, `onAction`, `onClose` |

`Notice` vendoset menjëherë nën atë që shpjegon. Vetëm `error` ka kuti. `onClose` vë një × në fund të rreshtit.

## Bileta

`TicketScreen` është i tërë ekrani "Bari të pret". Nuk merr të dhëna vetë: i jep route-i. Ngjyra e ekranit është gjendja, dhe titulli e thotë me fjalë.

| Gjendja | Kur | Ngjyra |
|---|---|---|
| `waiting` | `pending` | e bardhë, tre hapa |
| `ready` | `confirmed` | jeshile e errët, kodi |
| `last` | `confirmed`, 30 minutat e fundit | e verdhë, kodi |
| `expired` | skadoi | gri, "Rezervo përsëri" |
| `unanswered`, `refused` | s'u përgjigj, `rejected` | e bardhë, barnatorja tjetër me një prekje |
| `cancelled`, `picked` | u anulua, u mor | e bardhë |

- `ticketState(reservation, now)` e jep gjendjen. Përdore kudo që duhet ditur nëse një rezervim është ende i hapur.
- `offers` janë barnatoret e tjera që e kanë, më e afërta e para. `undefined` = po ngarkohen, `[]` = asnjë. `again` është e njëjta barnatore, kur ka ende.
- `TicketFrame` (`on`, `onClose`, `onShare`) është korniza bosh, për ngarkimin dhe gabimin.
- `RiseDigits` me `type.pickupCode` për kodin, `ProgressBar` (`value` 0 deri 1, `color`, `accessibilityLabel`) për kohën.

### QR-ja

`<QrCode value={…} />` është vendi i vetëm ku vizatohet QR-ja. Merr `pickupQrPayload(reservation)`, ose `null`: atëherë s'del asgjë dhe mbetet kodi me katër shifra. **Kurrë kod i sajuar.**

E vizaton `react-native-qrcode-svg`, i errët mbi të bardhë. Vendose gjithmonë brenda `<Ground on="panel">` me së paku 20 hapësirë përreth: sfondi mbetet i bardhë edhe në errësirë, dhe pa atë hapësirë skaneri nuk e lexon. Rezervimet pa `pickupToken` nuk kanë QR. Ekrani që e përmend QR-në me fjalë a ikonë e pyet më parë `CAN_DRAW_QR`.

## Sfondet

Brenda `NowBlock` dhe `TicketScreen` përdor komponentët e zakonshëm: `useColors()` kthen vetë ngjyrat që lexohen aty. Për këtë arsye **merri ngjyrat me `useColors()` ose `makeStyles` brenda komponentit**, mos i kalo si prop nga jashtë.

`<Ground on="…">` e bën këtë me dorë: `block`, `blockDoctor`, `warn`, `off`, dhe `panel` (gjithmonë e bardhë, edhe në errësirë, që QR-ja të skanohet). Ekranet rrallë kanë nevojë për të.

## Lëvizja (`@/components/motion`)

`RiseDigits`, `TickNumber`, `Collapse`, `SlideIn`, `FlashRow`, `PulseRings`. Të gjitha e respektojnë "Reduce motion". Rreshtat ndriçohen kur shtypen, butonat zvogëlohen pak; mos shto të tjera. Asgjë nuk përsëritet pa fund.

## Token-at (`@/theme`)

| Grupi | Vlerat |
|---|---|
| Sipërfaqet | `page`, `surface`, `raised`, `hairline` |
| Teksti | `ink`, `secondary`, `muted` (vetëm shënime), `field` (vetëm kornizat e fushave) |
| Jeshilja | `green` me `onGreen`, `greenText`, `greenSoft` |
| Bluja (mjekët) | `blue` me `onBlue`, `blueText`, `blueSoft` |
| Paralajmërimet | `amberText`, `amberSoft`, `red`, `onRed`, `redSoft` |
| Blloku | `block`, `onBlock`, `onBlockSecondary`, `blockDoctor`, `onBlockDoctorSecondary`. I përdorin `Ground` dhe `NowBlock`, jo ekranet |
| `type` | `title` 30, `blockTitle` 25, `section` 20, `rowTitle` 17, `body` 17, `meta` 15, `footnote` 14, `button` 18, `buttonSmall` 16, `number` 20, `time` 17, `timeLeft` 22, `pickupCode` 88 |
| `space` | 4, 8, 12, 16, 20, 24, 32, 40, 56 |
| `radius` | `control` 12, `rowButton` 10, `panel` 20, `sheet` 28 |
| `touch` | `hit` 44 (Android 48), `row` 48, `button` 56 |

- Shkronja është Onest, me katër trashësi: `sys.regular`, `medium`, `bold` (600), `heavy` (700). Ngarkohet te `useAppFonts()`. Nëse dështon ose zgjat mbi 3 sekonda, aplikacioni hapet me shkronjën e telefonit.
- Teksti i vet: `<Text style={[type.body, { color: c.ink }]}>`. **Gjithmonë me ngjyrë:** pa të del i zi, edhe në errësirë. Lejoje të rritet; `maxFontSizeMultiplier` vetëm te titujt dhe kontrollet me madhësi fikse.
- Asnjë stil nuk ka shifra me gjerësi fikse.
- `floatShadow` vetëm për çka qëndron pezull mbi faqe: mesazhi "Zhbëj", karta mbi hartë.
- Pas çdo ndryshimi të ngjyrave: `node scripts/contrast.mjs`.

## Nga e vjetra te e reja

| E vjetra | E reja |
|---|---|
| `Card` | `Group` + `Row`; `NowBlock` për gjënë që duhet bërë tani |
| `MedLabel`, `PackThumb` | `Row` me `FormIcon`; `MedicinePack` në krye të faqes |
| `HeroCard`, `FocusRow` (u hoqën) | `NowBlock`, ose `CountRow` |
| `Stamp`, `StampIn` (u hoqën) | Titulli dhe ngjyra e biletës |
| `Stat` | `CountRow` |
| `GroupCell` | Vetë `Row` |
| `Pill`, `StockPill`, `ReservationPill`, `AppointmentPill` | `StatusText`, `StockStatus`, `ReservationStatusText`, `AppointmentStatusText` |
| `Chip` | `FilterTabs`, `Segmented` ose `FilterBar` + `FilterButton` |
| `Button` `ink`, `amber` | `green` ose `blue` |
| `Button` `ghost`, `danger`, `link`, dhe `small` | `tonal`, `destructive`, `text`, dhe `size="small"` |
| `LinkText` | `<Button variant="text" size="small" />` |
| `Empty`, `Skeleton` | `EmptyState`, `LoadingRows` |
| `ListRow`, `Divider` | `Row` |
| `Muted`, `Eyebrow` | `Meta` ose `Footnote` |
| `BigNumber` | `Text` me `type.number`, ose `TickNumber` |
| `c.paper`, `c.card`, `c.card2`, `c.line` | `c.page`, `c.surface`, `c.raised`, `c.hairline` |
| `c.amber`, `c.grey`, `c.skeleton` | `StatusText` me `low`, `c.field`, `c.raised` |
| `cardShadow` | Asgjë; `floatShadow` vetëm për çka qëndron pezull |
| `f.display`, `type.largeTitle`, `type.medName`, `type.bigNumber`, `type.code`, `type.pill` | `sys`, `type.title`, `type.rowTitle`, `type.number`, `type.pickupCode`, `StatusText` |
| `radius.card`, `group`, `label`, `button`, `input`, `capsule`; `touch.min`, `touch.primary` | `radius.control`; `touch.hit`, `touch.button` |

Kush e heq përdorimin e fundit të një komponenti të vjetër, e fshin nga `src/components/ui/legacy.tsx`.
