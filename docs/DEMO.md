# Demo: çfarë mund të provosh

Pa `EXPO_PUBLIC_DATA_SOURCE=supabase` aplikacioni punon me të dhëna demo. Ruhen vetëm në memorie: kur rihapet aplikacioni, kthehen siç ishin.

## Llogaritë

Një për rol: `pacienti@mjeku.test`, `barnatorja@mjeku.test`, `mjeku@mjeku.test` dhe `admin@mjeku.test`. Te **Hyr me email**, butoni **Plotëso llogarinë test** e shkruan vetë atë të pacientit. Për rolet e tjera: Profili → **Jam barnatore, mjek ose admin**, ku një prekje hyn menjëherë. Vlerat janë te `src/config/test-users.ts`.

## Barkodet

Të shpikura, që të tregohet skanimi. Fillojnë me 20, që është për përdorim të brendshëm në dyqane, prandaj asnjë nuk i takon një pakete të vërtetë.

| Barkodi (EAN-13) | Bari |
| --- | --- |
| `2000000000015` | Paracetamol 500 mg |
| `2000000000022` | Ibuprofen 400 mg |
| `2000000000039` | Amoksicilinë 500 mg |

- Pacienti: Kërko → **Skano**. Barnatorja: Stoku → **Skano** ose **Pranim**.
- Pa kamerë, shkruaje numrin me dorë. Për kamerën, krijo barkodin me një gjenerues EAN-13 dhe hape në një ekran tjetër.
- Çdo barkod tjetër nuk është në katalog: te **Pranim** barnatorja e gjen barin me emër, dhe telefoni e mban mend derisa të mbyllet aplikacioni. Për të gjithë e shton vetëm admini, te **Barnat**.

## Çfarë nuk ndodh vërtet

- Email-et dhe njoftimet push nuk dërgohen. Te “Fjalëkalim i ri” një buton provë e hap lidhjen.
- Kujtesat e barnave kërkojnë telefon. Në shfletues vetëm ruhen.
