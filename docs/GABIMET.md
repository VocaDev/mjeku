# Gabimet, puna pa internet dhe njoftimet (për ekranet)

## Leximet

```ts
const { data, loading, failure, retry } = useQuery(() => listDoctors(), []);

if (!data) return failure ? <ErrorState text={failure.message} onRetry={retry} /> : <Skeleton />;
```

- `failure` është `{ code, message }`, me mesazhin shqip. `error` (i papërpunuar) dhe `refresh()` punojnë si më parë.
- Kur një rifreskim dështon, `data` e fundit mbetet. Ekrani mund ta tregojë `failure.message` sipër saj.
- Pas daljes ose ndërrimit të llogarisë, `useQuery` i zbraz të dhënat vetë.

## Shkrimet

```ts
const reservation = useMutation(reserve);

const result = await reservation.run({ medId, pharmacyId, forWhom });
if (!result.ok) return showError(result.message); // result.code vendos çfarë tjetër të bëhet
router.push(`/patient/reservation/${result.value.id}`);
```

`run` nuk hedh kurrë. `pending` shërben për butonin. Jashtë komponentit përdor `attempt(() => ...)` nga `src/lib/errors.ts`.

| `code` | Kur | Çfarë bën ekrani |
| --- | --- | --- |
| `limit-reached` | Shumë rezervime ose kërkesa | Trego mesazhin |
| `pharmacy-closed` | Barnatorja është e mbyllur dhe s'është kujdestare | Trego mesazhin |
| `too-many-attempts` | 10 kode të gabuara te barnatorja në 15 minuta | Trego mesazhin; QR-ja punon |
| `code-blocked` | 5 kode të gabuara për të njëjtin rezervim | Trego mesazhin; QR-ja punon |
| `not-signed-in` | Sesioni mungon | Hap hyrjen |
| `not-allowed` | Serveri e refuzoi | Trego mesazhin |
| `network` | S'ka lidhje | Mbaje formularin, ofro riprovim |
| `confirm-email` | Email i pakonfirmuar | Udhëzo te email-i |
| `unknown` | Çdo gjë tjetër | Trego mesazhin |

Refuzimet që i shpjegon vetëm ekrani (`no-stock`, `slot-taken`, `weak-password`) vijnë te `result.value`.
`signIn` dhe `register` mund të hedhin `DataError`: thirri me `attempt`.

## Pa internet

`useOnline()` nga `src/lib/useApi.ts` kthen `false` kur serveri s'arrihet. Kur kthehet lidhja, çdo `useQuery` rilexon vetë. Pa paketë shtesë: çdo kërkesë e klientit Supabase e raporton gjendjen, në web dëgjohen edhe ngjarjet e shfletuesit, dhe pa lidhje serveri pyetet çdo 3 deri 30 sekonda.

## Njoftimet (push)

`src/lib/pushDevice.ts` e regjistron pajisjen pas hyrjes (pa kërkuar leje), e heq para daljes dhe hap ekranin kur preket njoftimi. Njoftimi i largët duhet të ketë `data.route`, p.sh. `/pharmacy/reservations`. Rruga hapet vetëm nëse i takon rolit të kyçur.
