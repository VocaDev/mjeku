# Komponentët e Mjekut

Si ndërtohet një ekran me drejtimin "Banaku" ([`design/v3/PLAN.md`](https://github.com/VocaDev/mjeku/blob/docs/propozimi-002/design/v3/PLAN.md)). Ky skedar mjafton për të ndërtuar një ekran: çka ekziston, me cilat props, dhe rregullat.

- Komponentët importohen nga `@/components/ui`, statuset nga `@/components/status`, kreu i ekranit nga `@/components/nav`.
- Ngjyrat, shkronjat, hapësirat dhe rrezet vijnë nga `@/theme`. Asnjë ngjyrë me dorë (`#…`) jashtë `theme.ts`.
- Komponentët e vjetër punojnë ende, por janë `@deprecated`. Zëvendësimet janë [në fund](#nga-e-vjetra-te-e-reja).

## Rregullat për çdo ekran

1. **Lista, jo karta.** `Section` > `Group` > `Row`. `HeroCard` vetëm për një objekt në ekran: bileta, vizita e tanishme, radha e adminit.
2. **Një buton i mbushur për ekran.** `green` për barnat dhe barnatoren, `blue` për mjekët dhe terminet. Veprimi i dytë është `tonal`, të tjerët `text`. Te barnatorja lejohet një i mbushur për çdo kërkesë.
3. **Statusi është fjalë me ngjyrë** (`StatusText`), jo kapsulë. Portokallia do të thotë vetëm "pak" ose "po pret". "Me recetë" është tekst i zakonshëm.
4. **`PackThumb` pranë çdo emri bari** në listë. Emri shkruhet "Insulinë Lantus", jo me shkronja të mëdha.
5. **Më së shumti dy fakte në një rresht**, të ndara me "·". Fakti i tretë kalon në rreshtin tjetër: `meta={['…', '…']}`.
6. **Katër gjendje në çdo ekran:** `LoadingRows`, `EmptyState`, `ErrorState`, `OfflineNote`. Shembulli është më poshtë.
7. **Hapësira:** `Section` i vendos vetë 32 mbi bllokun dhe 8 brenda tij. Mos shto margjina me dorë.
8. **Pa shirita anësorë, pa korniza rreth butonave, pa ikona në katrorë me ngjyrë, pa hije te rreshtat.**
9. **Butoni thotë çfarë ndodh:** "Dërgo rezervimin", "Cakto të enjten, 17:00". Jo "Vazhdo".
10. **Ekrani provohet** në dritë dhe errësirë, 375 dhe 430 px, tekst 130%, dhe me lëvizjet e fikura.

### Aksesueshmëria

- Shkruaj `aria-checked`, `aria-selected`, `aria-disabled`, `aria-busy`, `aria-expanded`. **Mos përdor `accessibilityState`:** në web nuk del fare.
- Asnjë buton brenda një butoni. Te `Row`, çfarë shtypet veçmas shkon te `action` ose `footer`, kurrë te `trailing`.
- Çdo gjë që shtypet është së paku `touch.hit` (44, në Android 48).
- Butoni që përsëritet në listë e thotë objektin: `accessibilityLabel="Rezervo te Barnatorja Qendra"`.
- `ListEmptyComponent` i një `FlatList` duhet të jetë një element i vetëm, jo fragment `<>…</>`: përndryshe në web del gabimi "Invalid prop `onLayout`".

## Një ekran i plotë

```tsx
export default function Reservations() {
  const { data, error, refresh } = useQuery(listReservations, []);
  const { refreshing, onRefresh } = useRefresh(refresh);

  return (
    <Screen large refreshing={refreshing} onRefresh={onRefresh}>
      <TopTitle title="Rezervimet" right={<HeaderAction icon={{ ios: 'qrcode.viewfinder', md: 'qr_code_scanner' }} label="Skano" onPress={openScan} />} />
      {error && data ? <OfflineNote onRetry={onRefresh} /> : null}
      {!data ? (
        error ? <ErrorState onRetry={onRefresh} /> : <LoadingRows leading="thumb" />
      ) : data.length === 0 ? (
        <EmptyState title="Asnjë rezervim sot" text="Rezervimet e reja shfaqen këtu sapo t'i dërgojnë pacientët." />
      ) : (
        <Section title="Për ta konfirmuar" count={data.length}>
          <Group>
            {data.map((r) => (
              <Row key={r.id} leading={<PackThumb name={r.medicine.name} form={r.medicine.form} />}
                title={`${r.medicine.name} ${r.medicine.strength}`} meta={`${r.patientName} · ${timeAgo(r.createdAt)}`}
                status={<ReservationStatusText status={r.status} />} chevron onPress={() => open(r.id)} />
            ))}
          </Group>
        </Section>
      )}
    </Screen>
  );
}
```

`useQuery` e mban `data` të fundit edhe kur rifreskimi dështon. Prandaj `error && data` = të dhëna të vjetra (`OfflineNote`), `error && !data` = asgjë për të treguar (`ErrorState`).

## Ekrani

| Komponenti | Props | Për çka |
|---|---|---|
| `Screen` | `large`, `header`, `refreshing`, `onRefresh` | Trupi i ekranit. `large` për rrënjën e një skede |
| `TopTitle` (nav) | `title`, `right`, `children` | Titulli 34. Në iOS bëhet titull i madh native |
| `Title` | `style` | Titulli 28 i një flete ose ekrani të hapur |
| `Section` | `title`, `count`, `right`, `footnote`, `style` | Një bllok: titulli, grupi, shënimi |
| `SectionTitle` | `count`, `right` | Vetëm titulli, kur rreshtat janë në `FlatList` |
| `Body`, `Meta`, `Footnote` | `style` | Tekst 17, 15 dhe 13 |
| `SheetBody` | – | Trupi i një flete. Grupet brenda marrin vetë ngjyrën e faqes |
| `HeaderAction` | `icon`, `label`, `accessibilityLabel`, `badge`, `onPress` | Veprim në krye: skanimi, "Pranim", njoftimet. Pa `label` duhet `accessibilityLabel` |

## Lista

### `Group` dhe `Row`

```tsx
<Section title="Kujdestare tani" count={2} footnote="Vetëm barnatore të verifikuara.">
  <Group>
    <Row title="Barnatorja Qendra" meta="0,3 km · hapur deri 22:00" status={<StockStatus qty={free} />} onPress={openPharmacy}
      action={<Button label="Rezervo" variant="soft" size="small" accessibilityLabel="Rezervo te Barnatorja Qendra" onPress={reserve} />} />
  </Group>
</Section>
```

| Prop i `Row` | Çka është |
|---|---|
| `title` | Teksti kryesor. I vetmi i detyrueshëm |
| `meta` | Një rresht, ose listë rreshtash |
| `status` | `StatusText` nën meta |
| `leading` | `PackThumb`, `Avatar` ose `Icon` |
| `trailing` | Vlerë djathtas që nuk shtypet: "35 min" |
| `action` | Diçka djathtas që shtypet veçmas: `Button`, `Stepper` |
| `footer` | Poshtë, në gjerësi të plotë: `ButtonPair`, `SlotRow` |
| `chevron` | Hap një ekran tjetër |
| `destructive` | Tekst i kuq: "Anulo rezervimin", "Dil nga llogaria" |
| `disabled`, `busy` | Nuk shtypet; `busy` tregon edhe rrotën |
| `quiet` | E kryer ose e kaluar: titulli zbehet |
| `dense` | 56 i lartë, për listat e stokut |
| `align="top"` | Kur teksti është shumë më i lartë se figura |
| `onPress`, `onLongPress` | |
| `accessibilityLabel`, `accessibilityHint`, `accessibilityRole` | Zakonisht s'duhen: teksti i rreshtit lexohet vetë |

Vijat mes rreshtave i vizaton vetë `Row`. Prandaj një rresht mund të jetë me kusht, brenda `Collapse`, `SwipeRow` ose një komponenti tjetër.

Në `FlatList`, `renderItem` kthen `GroupCell`:

```tsx
renderItem={({ item, index }) => (
  <GroupCell first={index === 0} last={index === list.length - 1}>
    <Row dense leading={<PackThumb name={item.name} form={item.form} />} title={item.name} meta={item.strength}
      action={<Stepper value={item.qty} of={`sasinë për ${item.name}`} onChange={(_, delta) => step(item, delta)} onPressValue={() => edit(item)} />} />
  </GroupCell>
)}
```

### Rreshtat e tjerë

| Komponenti | Props | Shembull |
|---|---|---|
| `ValueRow` | `label`, `value`, `strong`, `chevron`, `busy`, `disabled`, `onPress`, `accessibilityHint` | `<ValueRow label="Barnatore aktive" value={5} strong />`. Vlera e gjatë zbret vetë nën etiketë |
| `SwitchRow` | `title`, `meta`, `value`, `onChange`, `disabled`, `tone` | `<SwitchRow title="Kujdestare sot" value={on} onChange={setOn} />` |
| `FocusRow` | `text`, `detail`, `actionLabel`, `onPress`, `tone` | "Në fokus": `<FocusRow text="3 kërkesa presin përgjigje" actionLabel="Përgjigju" onPress={…} />` |
| `HeroCard` | `flush`, `style` | Karta e vetme e ekranit. `flush` heq hapësirën brenda |

`FocusRow` shfaqet në krye të ballinës vetëm kur ka diçka për të bërë, një për ekran. Nuk vendoset brenda `Group`: e ka vetë grupin.

`SwitchRow` këtu është për brenda `Group`. Ai te `@/components/SwitchRow` është i vjetri, për brenda `Card`.

## Butonat

```tsx
<Button label="Dërgo rezervimin" variant="green" busy={sending} onPress={send} />
<ButtonPair>
  <Button label="E kemi" variant="green" size="large" onPress={yes} />
  <Button label="Nuk e kemi" variant="tonal" size="large" onPress={no} />
</ButtonPair>
```

| `variant` | Kur |
|---|---|
| `green`, `blue` | Veprimi kryesor |
| `tonal` | Veprimi i dytë |
| `soft` | Veprim i vogël që përsëritet në rreshta ("Rezervo"), me `tone` |
| `text` | Veprim i qetë ("Udhëzime", "Shih të gjitha"), me `tone` |
| `destructive` | Tekst i kuq |

- `size`: `small` (36, me zonë prekjeje të plotë), pa asgjë (52), `large` (56, përgjigjet e stafit).
- `tone`: `green`, `blue` ose `neutral`, vetëm për `text` dhe `soft`.
- `icon={{ ios: 'phone', md: 'call' }}`: ngjyra vjen vetë.
- `busy` gjatë dërgimit; teksti mbetet i njëjtë. `disabled` kur ende s'mund të shtypet.
- Shkruaje gjithmonë `variant`-in: pa të del butoni i zi i vjetër.

## Zgjedhjet

| Komponenti | Props | Kur |
|---|---|---|
| `Segmented` | `values`, `index`, `onChange`, `accessibilityLabel`, `forceDark` | 2 deri në 4 opsione të shkurtra |
| `FilterBar` + `FilterButton` | `accessibilityLabel` · `label`, `active`, `onPress` | Më shumë opsione: specializimet |
| `Stepper` | `value`, `onChange(next, delta)`, `min`, `max`, `of`, `onPressValue`, `disabled` | Sasia. `onPressValue` hap tastierën |
| `DayStrip` | `days`, `selected`, `onSelect`, `tone`, `markedLabel` | Dita. `markedLabel` thotë çka do të thotë pika |
| `SlotGrid` | `slots`, `selected`, `onSelect`, `tone`, `accessibilityLabel` | Orët e lira, 4 në rresht |
| `SlotRow` | `label`, `slots`, `onSelect`, `more`, `onMore`, `of`, `tone` | "Sot 11:00 12:00 13:00 +5" te lista e mjekëve |
| `SearchField` | `value`, `onChangeText`, `label`, `trailing`, `ref`, dhe props e `TextInput` | Kërkimi. `trailing` për skanimin. Formularët përdorin `Field` |

```tsx
<DayStrip days={week.map((start) => ({ ...dayItem(start, today), marked: freeOn(start) > 0 }))} selected={day} onSelect={setDay} />
<SlotGrid slots={slots.map((t) => ({ key: t, label: hhmm(t) }))} selected={slot} onSelect={setSlot} />
```

`dayItem(start, today)` e ndërton ditën nga koha e fillimit të saj (ms): "Hën", 7, dhe teksti për lexuesin e ekranit.

## Figurat

| Komponenti | Props | |
|---|---|---|
| `PackThumb` | `name`, `form`, `imageUrl`, `size` (40 ose 32) | Paketimi i vogël. Ngjyra vjen nga emri, forma nga `form` |
| `MedicinePack` (`@/components/MedicinePack`) | `name`, `strength`, `form`, `rx`, `imageUrl`, `width` | Paketimi i madh: faqja e barit, fleta, bileta |
| `Avatar` | `name`, `uri`, `size` (40, 52, 72) | Fotografia e mjekut, ose inicialet |
| `Icon` | `ios`, `md`, `size`, `color` | SF Symbol dhe Material Symbol |

Jepi të dyve `name` pa forcën ("Paracetamol", jo "Paracetamol 500 mg"): përndryshe ngjyra e paketimit ndryshon nga ekrani në ekran.

## Statusi

```tsx
<StatusText tone="low" label="Në sistem: 0. Shiko raftin." />
<StatusText tone="ok" label="Kujdestare sot" icon={null} />
```

`tone`: `ok` (jeshile), `low` (portokalli), `out` (e kuqe), `info` (blu), `neutral`. Fjalët e gatshme janë te `@/components/status`: `ReservationStatusText`, `AppointmentStatusText` (me `status`) dhe `StockStatus` (me `qty`). Mos i shkruaj me dorë.

Kur statusi hyn në një fjali, merre ngjyrën me `statusColor(c, 'ok')`.

## Gjendjet

| Komponenti | Props |
|---|---|
| `LoadingRows` | `count` (4), `leading` (`thumb` ose `avatar`) |
| `EmptyState` | `title`, `text`, `actionLabel`, `onAction`, `tone`, `secondaryLabel`, `onSecondary` |
| `ErrorState` | `onRetry`, `title`, `text`, `busy` |
| `OfflineNote` | `onRetry`, `text` |
| `Notice` | `tone` (`info`, `warn`, `error`), `text`, `actionLabel`, `onAction`, `onClose` |

`Notice` vendoset menjëherë nën atë që shpjegon. Vetëm `error` ka kuti.

## Bileta

`ProgressBar` (`value` 0 deri 1, `color`, `accessibilityLabel`) për kohën e mbetur dhe `Stamp` (`label`, `color`) për vulën, brenda `StampIn`. Kodi përdor `type.pickupCode` me `RiseDigits`.

## Lëvizja (`@/components/motion`)

`StampIn`, `RiseDigits`, `TickNumber`, `Collapse`, `SlideIn`, `FlashRow`, `PulseRings`. Të gjitha e respektojnë "Reduce motion". Rreshtat ndriçohen kur shtypen, butonat zvogëlohen pak; mos shto të tjera. Asgjë nuk përsëritet pa fund.

## Token-at (`@/theme`)

| Grupi | Vlerat |
|---|---|
| Sipërfaqet | `page`, `surface`, `raised`, `hairline` |
| Teksti | `ink`, `secondary`, `muted` (vetëm shënime dhe kohë), `field` (vetëm kornizat e fushave) |
| Jeshilja | `green` me `onGreen`, `greenText`, `greenSoft` |
| Bluja (mjekët) | `blue` me `onBlue`, `blueText`, `blueSoft` |
| Paralajmërimet | `amberText`, `amberSoft`, `red`, `onRed`, `redSoft` |
| `type` | `largeTitle` 34, `title` 28, `section` 20, `rowTitle` 17, `body` 17, `meta` 15, `footnote` 13, `number` 22, `pickupCode` 64 |
| `space` | 4, 8, 12, 16, 20, 24, 32, 40, 56 |
| `radius` | `group` 16, `control` 12, `capsule`, `packThumb` 6, `pack` 10, `sheet` 28 |
| `touch` | `hit` 44 (Android 48), `button` 52, `primary` 56 |

- `muted` mbi `raised` është 4,4:1: aty përdor `secondary`.
- Teksti i vet: `<Text style={[type.body, { color: c.ink }]}>`. Lejoje të rritet; `maxFontSizeMultiplier` vetëm te titujt dhe kontrollet me madhësi fikse.
- Pas çdo ndryshimi të ngjyrave: `node scripts/contrast.mjs`.

## Nga e vjetra te e reja

| E vjetra | E reja |
|---|---|
| `Card` | `Group` + `Row`; `HeroCard` për objektin e vetëm |
| `MedLabel` | `Row` me `PackThumb`; `MedicinePack` në krye të faqes |
| `Pill`, `StockPill`, `ReservationPill`, `AppointmentPill` | `StatusText`, `StockStatus`, `ReservationStatusText`, `AppointmentStatusText` |
| `Chip` | `Segmented` ose `FilterBar` + `FilterButton` |
| `Button` `ink`, `amber` | `green` ose `blue` |
| `Button` `ghost`, `danger`, `link`, dhe `small` | `tonal`, `destructive`, `text`, dhe `size="small"` |
| `LinkText` | `<Button variant="text" size="small" />` |
| `Empty`, `Skeleton` | `EmptyState`, `LoadingRows` |
| `Stat` | `ValueRow` me `strong` |
| `ListRow`, `Divider` | `Row` |
| `Muted`, `Eyebrow` | `Meta` ose `Footnote` |
| `BigNumber` | `Text` me `type.number`, ose `TickNumber` |
| `c.paper`, `c.card`, `c.card2`, `c.line` | `c.page`, `c.surface`, `c.raised`, `c.hairline` |
| `c.amber`, `c.grey`, `c.skeleton` | `StatusText` me `low`, `c.field`, `c.raised` |
| `cardShadow` | `heroShadow`, vetëm te `HeroCard` ose diçka që qëndron pezull |
| `type.medName`, `type.bigNumber`, `type.code`, `type.pill` | `type.rowTitle`, `type.number`, `type.pickupCode`, `StatusText` |
| `radius.card`, `radius.label`, `radius.button`, `radius.input`, `touch.min` | `radius.group`, `radius.control`, `touch.hit` |

Kush e heq përdorimin e fundit të një komponenti të vjetër, e fshin nga `src/components/ui/legacy.tsx`.
