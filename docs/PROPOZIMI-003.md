# Propozimi 003: dizajni v4, A apo B

**Statusi:** Për vendim. Zgjedhim bashkë, Genti dhe Hata.
**Nga:** Genti · **Për:** Hata · **Data:** 26 dhjetor 2026
**Lidhja me planin:** Propozimi 002 mbetet plani. Këtu ndryshon vetëm pamja (pika 4 e tij) dhe shtohen disa rregulla që mungonin.

## 1. Pse përsëri dizajni

"Banaku" (v3) është i qetë, por kur e pamë si aplikacion, tri gjëra nuk na bindën:

- **Shkronjat** duken të dobëta dhe ndryshojnë nga telefoni në telefon.
- **Ekranet** u japin të gjitha gjërave të njëjtën peshë. Syri nuk e di ku të nisë.
- **"Bari të pret"** ka një vulë zbukuruese në vend të asaj që duhet në banak: kodi dhe QR-ja.

Prandaj i bëmë dy drejtime të reja, mbi të njëjtat pesë ekrane. Në çdo figurë: majtas v3, në mes A, djathtas B.

## 2. Dy opsionet

| | A, "Tani" | B, "Radha" |
|---|---|---|
| Ideja | Një bllok i errët tregon çka duhet bërë tani | Një punë në një kohë, harta e para |
| "Bari të pret" | Kodi dhe QR-ja shihen menjëherë | QR-ja hapet me një buton |
| Barnatorja | Pyetja më urgjente dhe lista pas saj | Një pyetje e madhe në ekran |
| Mjeku | Vizita e tanishme dhe të radhës | Shiriti i ditës dhe një vizitë |
| Butonat kryesorë | Brenda bllokut lart | Poshtë, afër gishtit |

**Hulumtimi rekomandon A,** sepse në banak kodi dhe QR-ja duhet të shihen pa asnjë prekje, dhe barnatorja sheh më shumë punë njëherësh. Nga B mund ta marrim hartën brenda biletës dhe shiritin e ditës te mjeku.

### Ballina e pacientit
![Ballina](../design/v4/previews/1-ballina.png)

### Faqja e barit
![Faqja e barit](../design/v4/previews/2-faqja-e-barit.png)

### "Bari të pret"
![Bari të pret](../design/v4/previews/3-bari-te-pret.png)

### Barnatorja, "Sot"
![Barnatorja](../design/v4/previews/4-barnatorja-sot.png)

### Mjeku, "Dita"
![Mjeku](../design/v4/previews/5-mjeku-dita.png)

## 3. Çka vlen për cilindo opsion

**Gjendjet e biletës.** Ngjyra e ekranit është statusi: e bardhë pret, e gjelbër gati, e verdhë 30 minutat e fundit, gri skadoi. Statusi shkruhet gjithmonë edhe me fjalë. Kur barnatorja refuzon, ofrohet barnatorja tjetër më afër me një prekje.

![Gjashtë gjendjet](../design/v4/previews/6-gjendjet-e-biletes.png)

**Llojet e barnave.** 13 vizatime tonat (tabletë, kapsulë, shurup, injeksion e të tjera), sipas formave te lista zyrtare. Emri i formës shkruhet gjithmonë pranë. Fotografitë e paketimeve u takojnë prodhuesve, prandaj nuk i përdorim. Barnatorja mund ta shtojë më vonë fotografinë e vet.

![Llojet e barnave](../design/v4/previews/9-format-e-barnave.png)

**Shkronjat.** Propozimi është **Onest**, me licencë të hapur dhe me "ë" e "ç" të plota, e njëjtë në çdo telefon. Vëreje shkronjën "y", që është pak e pazakontë. Alternativat janë Golos Text, Figtree dhe Atkinson Hyperlegible.

![Shkronjat](../design/v4/previews/8-shkronjat.png)

**Mënyra e errët dhe filtrat e rezervimeve**

![Mënyra e errët](../design/v4/previews/7-erresira-dhe-filtrat.png)

**Nga v16 hyjnë:** "Në fokus" (te A është vetë blloku i errët), numrat e shpejtë si rreshta, fotografia e mjekut, skanimi dhe filtrat sipas statusit te rezervimet.

## 4. Çka mungon në logjikë

I krahasuam rrjedhat me kodin. "Drafti" është numri i drafteve të Hatës te PR #16.

| # | Sot | Propozimi | Kush |
|---|---|---|---|
| 1 | Pas refuzimit, pacienti kthehet te faqja e barit dhe kërkon vetë | Shfaqet barnatorja tjetër më afër, me "Rezervo" | Genti |
| 2 | Barnatorja thotë "E kemi", pastaj duhet ta konfirmojë edhe rezervimin e të njëjtit bar | Rezervimi brenda 60 minutave pas "E kemi" konfirmohet vetë, nëse ka kuti të lirë | Hata |
| 3 | Rezervohet edhe te barnatorja e mbyllur, dhe 2 orët mund ta kalojnë mbylljen | Kur është mbyllur, butoni thotë "Hapet në 08:00". Bari mbahet deri në mbyllje, nëse ajo vjen para 2 orëve | Të dy |
| 4 | Rezervimi pa përgjigje nuk skadon, dhe ekrani premton "zakonisht brenda 10 minutave" | 60 minuta (drafti 7). Teksti bëhet "Përgjigjja vjen brenda 60 minutave" | Të dy |
| 5 | Pacienti njoftohet vetëm për "E kemi". Kërkesa mbetet e hapur edhe pasi e rezervon barin | Mbyllet kur rezervon ose pas 24 orëve. Kur të gjitha thonë jo, vjen "Asnjëra s'e ka" me hapin tjetër | Hata |
| 6 | Konfirmimi dhe dorëzimi ruhen pasi kalojnë 5 sekondat e "Zhbëj" | Ruhen menjëherë. "Zhbëj" mbetet vetëm te refuzimi | Genti |
| 7 | Mjeku s'mund ta anulojë terminin, pacienti s'mund ta zhvendosë | Draftet 4 dhe 5 | Hata |
| 8 | "Nuk erdhi" nuk kthehet, edhe kur pacienti vonohet | Brenda ditës lejohet nga "Nuk erdhi" te "Erdhi" | Hata |
| 9 | Pranimi i mallit shton sasi, por bari kërkohet me dorë | "Pranim": skano barkodin, shto sasinë, ruaj | Genti |
| 10 | Për 843 barna nuk e dimë a duhet recetë | Kudo shkruan "Pyet farmacistin" | Genti |

Të tjerat (p.sh. disa kuti për rezervim) janë te [`design/v4/PLAN.md`](../design/v4/PLAN.md), pika 7, për pas 1.0.

## 5. Çka është gati te dega `feat/mjeku-1.0`

Asnjëra nuk është bashkuar ende. CI-ja kalon te të trija, por asgjë s'është provuar në telefon.

- **PR #17:** aplikacioni lidhet me Supabase, me gabime të qarta në shqip, punë pa internet dhe regjistrim për njoftime.
- **PR #18:** baza e komponentëve (v3). Përshtatet te dizajni që zgjedhim.
- **PR #19:** katalogu me 3.965 barna nga lista zyrtare e Ministrisë së Shëndetësisë (1 dhjetor 2026). Ka një migrim dhe një skedar SQL që i ekzekuton Hata **pasi të bashkohet**.

**Për t'u ditur te katalogu:**
- Regjistri i shënon 123 produkte si të pezulluara. Ende nuk i filtrojmë.
- `get_stock` i kthen barnatores gjithë katalogun. Duhet kufizuar ose ndarë në faqe.
- Nuk ka barkode në asnjë burim zyrtar. I shtojnë barnatoret duke skanuar.

## 6. Çka na duhet nga ti, Hata

Përgjigju shkurt te ky PR, p.sh. "1: A, 2: po, 3: …".

1. **A apo B?** Nëse do diçka nga tjetra, shkruaje cilën.
2. **Onest** apo një nga tri alternativat?
3. **Vizatimet e barnave:** a kuptohen të gjitha? Cila jo?
4. **Rregullat 2, 3, 5 dhe 8** te pika 4: a pajtohesh dhe a i merr ti? Janë kryesisht në databazë.
5. **Katalogu:** 411 produkte kanë në regjistër shënimin për reklamim te publiku. A i quajmë "pa recetë", apo mbeten "Pyet farmacistin"? Propozimi im është të mbeten, derisa ta shohë një farmacist.
6. **Mungon diçka** që e ke parë te v16 dhe duhet në ekranet kryesore?

## 7. Si vazhdojmë

1. Zgjedhim dizajnin dhe e shënojmë këtu.
2. Baza e komponentëve merr pamjen e re, e para.
3. Ekranet ndahen: bileta, ballina, barnatorja, mjeku, stoku, pastaj të tjerat.
4. Hata vazhdon me draftet 6 dhe 7. Ato nuk varen nga dizajni.

**Ende jo e verifikuar:** dizajni është vetëm vizatim. Nuk është parë në telefon, me tekst të madh ose me lexues ekrani, dhe nuk e ka provuar asnjë farmacist, mjek apo pacient. `mockups.html` hapet në shfletues pa internet: [`design/v4/mockups.html`](../design/v4/mockups.html).
