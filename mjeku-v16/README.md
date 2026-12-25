# Mjeku · Web, Android dhe iOS

Ky është një projekt zhvillimi për prova me të dhëna fiktive. Përdor Node.js 24, Express 5, PostgreSQL dhe Capacitor 8. Komandat ekzekutohen në dosjen ku ndodhet package.json.

## Nisja më e shpejtë

1. Instalo Node.js 24 LTS nga https://nodejs.org dhe nxirr ZIP-in, p.sh. në C:\Projektet\Mjeku.
2. Në Windows hap NIS-MJEKU.cmd me dy klikime. Për instalimin e parë duhet internet. Mbaje dritaren hapur.
3. Nëse shfletuesi nuk hapet automatikisht, hap http://localhost:3000. Për ndalim shtyp Ctrl+C.

Nga terminali në Windows, macOS ose Linux mund ta nisësh edhe kështu.

```sh
npm ci
npm start
```

Pa konfigurim shtesë, serveri krijon automatikisht databazën në ./data me PGlite. Ruaje dosjen dhe përdor vetëm një proces serveri për këtë mënyrë. Për kopje rezervë ndale procesin para kopjimit të dosjes. Mos e vendos dosjen në web ose në Git. Kontrolli i shërbimit gjendet në http://localhost:3000/api/health.

## Provo rrjedhën

Hap tre profile të veçanta të shfletuesit ose pajisje të ndryshme. Skedat e të njëjtit profil ndajnë sesionin. Mund të përdorësh edhe Dil nga llogaria dhe të kalosh nga një rol te tjetri.

1. Regjistro tri llogari prove, një për secilin rol. Ruaj kodin e rikthimit të secilës. I njëjti email lejohet një herë për rol. Zgjidh komunën për pikën fillestare dhe përdor fjalëkalime unike prove.
2. Si barnatore, hap Stoku dhe shto dy artikuj fiktivë me çmim dhe sasi, p.sh. Produkti A dhe Produkti B. Emri duhet të identifikojë variantin dhe paketimin. Barnatoret me të njëjtin produkt duhet të përdorin të njëjtin emërtim.
3. Si pacient, zgjidh mjekun e saporegjistruar dhe cakto një termin të ardhshëm.
4. Si mjek, konfirmoje, shto raportin dhe shkruaj recetën. Lejohet një recetë me disa artikuj për vizitë.
5. Si pacient, shqyrto ofertën dhe miratoje. Distanca llogaritet në vijë ajrore nga koordinatat e profilit. Nëse mungon ndonjë artikull nuk bëhet rezervimi. Serveri kontrollon përsëri çmimin dhe stokun në transaksion.
6. Barnatorja sheh recetën e miratuar dhe e shënon gati. Pacienti merr njoftim brenda aplikacionit. Konfirmo dorëzimin te barnatorja. Kontrollo edhe mesazhet dhe ditarin privat.

Përdor Rifresko për të parë ndryshimet menjëherë. Faqja aktive kontrollon serverin çdo 15 sekonda kur nuk ka formular të hapur ose kërkim aktiv.

## Verifikimi i mjekëve dhe barnatoreve

Zgjedhja e rolit nuk jep të drejta profesionale. Mjeku dhe barnatorja e sapo regjistruar presin verifikimin: nuk shfaqen te pacientët dhe nuk mund të pranojnë termine, receta ose stok. Operatori kontrollon licencën jashtë aplikacionit dhe pastaj ekzekuton, me serverin të ndalur kur përdoret PGlite:

```sh
npm run verify -- email@example.org doctor
npm run verify -- email@example.org pharmacy rejected
```

Me Docker Compose: `docker compose exec api npm run verify -- email@example.org doctor`. Çdo vendim shënohet te `audit_logs` dhe i dërgon njoftim profesionistit.

Te Profili → Siguria përdoruesi sheh pajisjet e kyçura dhe i mbyll, ndryshon fjalëkalimin dhe sheh kyçjet e fundit. Kur ka SMTP, email-i verifikohet me kod. Me `REQUIRE_EMAIL_VERIFICATION=true` kyçja pret verifikimin.

## Telefoni dhe web-i

Për provë lokale me të dhëna fiktive në një Wi-Fi privat, kopjo .env.example si .env dhe ndrysho HOST në 0.0.0.0. Rinis serverin. Gjej IPv4 të kompjuterit me ipconfig në Windows dhe hap http://IP-E-KOMPJUTERIT:3000 në telefon. Mos përdor kredenciale reale në HTTP dhe mos ekspozo portën në internet. localhost në telefon i referohet vetë telefonit.

Për instalimin PWA, vendos aplikacionin në një server HTTPS, konfiguro PUBLIC_URL me origjinën e saktë pa slash në fund dhe HOST=0.0.0.0. Hap adresën në Chrome Android ose Safari iPhone dhe përdor Install app ose Add to Home Screen. Service worker ruan vetëm ndërfaqen statike. API dhe të dhënat kërkojnë lidhje me serverin.

## Projekte mobile native

Dosjet android dhe ios përmbajnë projektet Capacitor. Backend-i ekzekutohet veçmas. Përpara ndërtimit, vendos PUBLIC_URL në .env ose jep adresën HTTPS të serverit tënd si parametër. Zëvendëso adresën shembull.

```sh
npm run mobile -- https://mjeku.example.org
npx cap open android
```

Në Android Studio prit Gradle Sync, zgjidh pajisjen ose emulatorin dhe shtyp Run. Për iOS përdor një Mac me Xcode dhe ekzekuto npx cap open ios. Cakto ekipin e nënshkrimit për pajisje fizike. Identifikuesi i provës është dev.voca.mjeku. Përditësoje para shpërndarjes publike. Përsërit npm run mobile pas ndryshimeve. Mos bëj cap sync veçmas pas kësaj komande sepse konfigurimi lokal i web-it nuk ka adresë serveri. Tokeni në aplikacionin nativ mbahet vetëm në memorie dhe kërkohet kyçje pas rihapjes.

## PostgreSQL i jashtëm dhe hostimi

Në një kopje të .env.example me emrin .env cakto DATABASE_URL për një bazë të re dhe bosh. Migrimet në sql/ ekzekutohen gjatë nisjes dhe kërkon të drejta krijimi të tabelave. Përdor lidhje TLS me certifikatë të verifikuar për server të jashtëm. Mos ripërdor një databazë të projekteve të tjera. Ndryshimi i adresës nuk kopjon automatikisht të dhënat nga PGlite.

Për Docker Compose vendos DB_PASSWORD në .env me një vlerë të gjatë rastësore alfanumerike. Ndale serverin lokal në portën 3000 dhe ekzekuto docker compose up --build. Kjo nis API-në dhe PostgreSQL 18 me volum pgdata. Për ta ndalur përdor docker compose down pa -v. Compose është konfiguruar për provë lokale.

Për Render me Neon shih DEPLOY-RENDER-NEON.md dhe render.yaml: ndërtimi është npm ci --omit=dev, nisja npm start, kontrolli i shëndetit /api/health. Vendos HOST=0.0.0.0, PUBLIC_URL, DATABASE_URL dhe TRUST_PROXY=1 si variabla të shërbimit. Me MIGRATE=off serveri nuk e ndryshon skemën dhe migrimet zbatohen me npm run migrate. Përdor PostgreSQL të qëndrueshëm, p.sh. databazë të veçantë Neon. Mos u mbështet në disk të përkohshëm. Nëse përdor reverse proxy konfiguro kufizimin e trafikut sipas topologjisë së besuar përpara përdorimit publik.

Për dërgimin e kodit me email vendos SMTP_URL dhe MAIL_FROM në server. Pa SMTP funksionon kodi i regjistrimit. Pas rikthimit kodi ndryshohet dhe sesionet e vjetra mbyllen. Mos fut sekrete në web/config.js ose në aplikacionin mobil.

## Ku është kodi

- server/main.js — hyrja, sesionet 12-orëshe, rikthimi, skedarët web.
- server/account.js — sesionet, fjalëkalimi, kyçjet dhe verifikimi i emailit.
- server/admin.js dhe scripts/verify.js — verifikimi i mjekëve dhe barnatoreve nga operatori.
- server/routes.js — autorizimi i veprimeve, terminet, raportet, recetat, stoku dhe bisedat.
- server/db.js dhe sql/ — lidhjet, transaksionet dhe migrimet me version (sql/NNN_emri.sql, secili një herë).
- web/index.html, client.js, main.css — ndërfaqja e lidhur me serverin.
- web/demo/ — prototipi v16 i veçuar, i hapshëm te /demo/ në web. Llogaritë, të dhënat lokale, hartat, raportet e avancuara dhe mjetet Smart të demos nuk migrohen ose sinkronizohen me API-në.
- test/ — ekzekuto npm test. Testet përdorin databaza prove të izoluara.

## Kufizimet

Ky version nuk është sistem klinik i certifikuar. Licenca e profesionistit kontrollohet nga operatori jashtë aplikacionit; identiteti i pacientit nuk verifikohet. Nuk ka nënshkrime të kualifikuara, verifikim të tërheqjes me dokument, integrim me stok real ose push kur aplikacioni është i mbyllur. Për përdorim shëndetësor duhen verifikimi profesional, auditimi i plotë i qasjes, politika e pëlqimit dhe ruajtjes, mbrojtja e të dhënave, kopje rezervë, teste ngarkese dhe shqyrtim i pavarur i sigurisë dhe privatësisë.
