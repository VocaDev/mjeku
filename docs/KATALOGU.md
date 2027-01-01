# Katalogu i barnave

## Burimi

- **Lista zyrtare e çmimeve të produkteve medicinale, versioni 1.5** (Ministria e Shëndetësisë, 1 dhjetor 2026):
  <https://msh.rks-gov.net/wp-content/uploads/2026/12/Lista-zyrtare-e-cmimeve-te-produkteve-medicinale-Versioni-1.5.xlsx>
- **Statusi i recetës:** regjistri publik i AKPPM-së
  (<https://barnatari.rks-gov.net/PublicLists/ProdAppAuthMarketingActiveProducts.aspx>), lexuar më 25 dhjetor 2026.
- Në aplikacion, faqja e barit shkruan: «Burimi: Ministria e Shëndetësisë, lista zyrtare, dhjetor 2026».

Merren vetëm fakte (emri, lënda, doza, forma, prodhuesi, vendi, receta). Çmimet nuk lexohen dhe nuk ruhen.
Skedari i papërpunuar nuk futet në depo.

## Numrat (25 dhjetor 2026)

4.305 rreshta në listë, 72 bosh, 64 të pezulluar, 262 të bashkuar, **3.907 barna**: 3.070 «me recetë», **0 «pa recetë»**, 837 me
recetë të panjohur (372 prej rreshtave të listës nuk u gjetën në regjistër).

**Vendim i hapur:** regjistri nuk shkruan askund «pa recetë». 411 produkte kanë statusin
«Promotion to the general public and healthcare professionals»: reklama te publiku zakonisht lejohet vetëm për
barna pa recetë, por kjo është nxjerrje e jona, prandaj mbeten «të panjohura». Nëse pranohet si «pa recetë»,
ndryshohet funksioni `legal_status` te importuesi dhe gjenerohet katalogu përsëri.

## Çfarë ka ku

| Skedari | Çfarë është |
|---|---|
| `scripts/catalogue/import_medicines.py` | importuesi (vetëm biblioteka standarde e Python-it) |
| `scripts/catalogue/fetch_register.py` | lexon regjistrin faqe për faqe, për statusin e recetës |
| `supabase/catalogue/medicines.sql` | katalogu i plotë për databazën (gjenerohet, mos e ndrysho me dorë) |
| `src/data/catalogue.ts` | rreth 300 barna të shpeshta për demon (gjenerohet) |

## Si ngarkohet në Supabase

1. Ekzekuto migrimin `supabase/migrations/20261225000100_catalogue.sql` (pas migrimeve të mëparshme).
2. Ekzekuto `supabase/catalogue/medicines.sql`. Rezultati tregon sa barna u shtuan, u përditësuan dhe mbetën njësoj.
   Nëse redaktori SQL e refuzon si shumë të madh, përdor `psql` me lidhjen e projektit: `psql "<lidhja>" -f supabase/catalogue/medicines.sql`.
   Pastaj `supabase/catalogue/check_search.sql` kontrollon që secili bar gjendet me emrin dhe fortësinë e vet. Nuk ndryshon asgjë.

Mund të ekzekutohet disa herë: barnat ekzistuese e ruajnë `id`-në dhe asgjë nuk fshihet, prandaj stoku,
rezervimet dhe barnat e ruajtura mbeten. Barnat që i ka shtuar admini me dorë nuk ndryshohen; vetëm u plotësohet
lënda vepruese kur mungon dhe u vihet «me recetë» kur regjistri e kërkon.

## Kur del një version i ri

```sh
# 1. Shkarko listën e re nga faqja e Ministrisë (jashtë depos).
# 2. Lexo regjistrin (rreth 15 minuta, një kërkesë çdo 3 sekonda):
python -I -X utf8 scripts/catalogue/fetch_register.py ../register.json
# 3. Gjenero katalogun dhe lexo raportin:
python -I -X utf8 scripts/catalogue/import_medicines.py ../lista.xlsx --register ../register.json \
  --source-url https://msh.rks-gov.net/wp-content/uploads/<viti>/<muaji>/<emri>.xlsx
```

Pastaj ekzekuto përsëri `medicines.sql`. Muaji te rreshti «Burimi» merret nga adresa e listës.
Regjistri ka edhe butonin «Shkarko listën në Excel»; skripti nuk e përdor.

## Rregullat

- **Një bar** = emri + doza (rregulli i `public.medicines`). Paketimet dhe regjistrimet me të njëjtën formë bashkohen.
- Kur i njëjti emër dhe dozë ka disa forma, forma më e zakonshme (p.sh. tableta) e mban emrin, të tjerat marrin
  formën në emër, p.sh. «… (shurup)». Kështu asnjë formë nuk humbet.
- Doza shkruhet me presje dhjetore: «2,5 mg». Çelësi i databazës i heq pikat, prandaj «2.5 mg» do të përzihej me «25 mg».
- Prodhuesi dhe vendi shfaqen vetëm kur të gjitha regjistrimet e barit kanë të njëjtin.
- **Receta e panjohur** ruhet si `rx = true`, `rx_known = false`, dhe aplikacioni shkruan «Pyet farmacistin».
  Databaza nuk lejon «e panjohur» bashkë me «pa recetë».

- **Regjistrime që nuk pajtohen:** kur një regjistrim i të njëjtit bar kërkon recetë dhe një tjetër lejon reklamë te
  publiku, receta mbetet «e panjohur». Janë dy: Paracetamol 500 mg dhe Vazonat 250 mg.
- **Admini e vendos vetë** statusin e panjohur te «Ndrysho barin»: «Konfirmo: jepet me recetë», ose çelësi i fikur për
  «pa recetë». Ruajtja e një ndryshimi tjetër (p.sh. emri) nuk e konfirmon statusin.
- **Gabimet e burimit** që i sqaron vetë rreshti rregullohen te importuesi (`CORRECTIONS`, `NOTE`, `EXCIPIENTS`): shënime
  si «with 5% overdose» dhe mbushësit nuk janë lëndë vepruese. Një dozë e palexueshme («0.5 ?») lihet bosh, nuk hamendësohet.
- **Barnat e pezulluara nuk hyjnë në katalog.** Rreshti i listës lihet jashtë kur çdo regjistrim i tij në regjistër është
  «Suspended»; kur njëri është aktiv, bari mbetet. Nga 123 produktet e pezulluara, 64 rreshta ishin në listë, pra
  58 barna më pak. Të tjerat s'janë fare në listën e çmimeve.

## Çfarë mungon

- **Barkodet:** as lista, as regjistri nuk i ka. Skanimi punon vetëm për barkodet që shtohen veç.
- **Teksti «Për çfarë shërben», ruajtja dhe fletëudhëzuesi:** nuk janë në burim. Vetëm dhjetë barnat e demos i kanë.
- **Numri i tabletave në paketë:** nuk ruhet, sepse një bar ka shpesh disa paketime.
- Emrat janë si në listë (disa në gjuhë të huaj) dhe lëndët në anglisht; për lëndët më të shpeshta shtohet edhe emri shqip.
- Gabimet e burimit mbeten: p.sh. disa barna të kombinuara shënojnë vetëm një lëndë.
- **Pezullimi i mëvonshëm:** importi nuk fshin asgjë, prandaj një bar që pezullohet pasi është ngarkuar mbetet në
  databazë. Raporti i importuesit i liston emrat; admini duhet t'i kontrollojë me dorë.
