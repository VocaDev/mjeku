# Deploy në Render me Neon

Ky udhëzues përgatit deploy-in. Asgjë nuk publikohet derisa dikush ta krijojë shërbimin në Render.

## 1. Neon

1. Krijo një projekt të ri Neon vetëm për Mjeku, p.sh. `mjeku-demo`, me rajon në Evropë (Frankfurt). Mos përdor databazat e projekteve të tjera.
2. Te **Connection Details** merr adresën e lidhjes për databazën e re `mjeku`.
3. Ndrysho fundin e adresës në `?sslmode=verify-full`: certifikata e Neon verifikohet.

Tabelat krijohen vetë nga migrimet në nisjen e parë të serverit. Përdoruesi i Neon duhet të ketë të drejtë të krijojë tabela në databazën e vet.

## 2. Render

Mund të krijohet nga `render.yaml` (**New → Blueprint**) ose me dorë si **Web Service**:

| Fusha | Vlera |
|---|---|
| Repository | `hatezeka/mjeku-demo` (privat) |
| Dega | `deploy/mjeku-demo` |
| Runtime | Node |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Auto-Deploy | Off |

## 3. Variablat e mjedisit

| Variabla | Vlera | Sekret |
|---|---|---|
| `DATABASE_URL` | Adresa e Neon me `?sslmode=verify-full` | Po |
| `PUBLIC_URL` | Adresa e shërbimit, p.sh. `https://mjeku-demo.onrender.com`, pa `/` në fund | Jo |
| `HOST` | `0.0.0.0` | Jo |
| `NODE_VERSION` | `24` | Jo |
| `MIGRATE` | `auto` (ose `off`, shih më poshtë) | Jo |
| `TRUST_PROXY` | `1` | Jo |
| `SMTP_URL`, `MAIL_FROM` | Opsionale, për kodet me email | `SMTP_URL` po |
| `REQUIRE_EMAIL_VERIFICATION` | Opsionale, `true` vetëm kur ka SMTP | Jo |

`PORT` e cakton Render vetë. `DATA_DIR` nuk përdoret kur ka `DATABASE_URL`.

## 4. Migrimet

- `MIGRATE=auto`: në nisje serveri zbaton migrimet që mungojnë nga `sql/`, secilën një herë, brenda një transaksioni dhe me bllokim. Dy instanca nuk e zbatojnë të njëjtin migrim dy herë.
- `MIGRATE=off`: serveri nuk e ndryshon skemën. Nëse ka migrim në pritje, nuk niset dhe e emërton atë. Operatori e zbaton me qëllim nga kompjuteri i vet ose nga Shell-i i Render:
  ```sh
  DATABASE_URL=... npm run migrate
  ```

Para një migrimi të ri në Neon krijo një **branch** të Neon si kopje sigurie.

## 5. Kontrolli i shëndetit

- `/api/health` tregon që serveri punon. Nuk e prek databazën, që Neon të mund të flejë kur s'ka trafik.
- `/api/health/db` kontrollon edhe lidhjen me databazën.

## 6. Pas deploy-it

1. Hap `PUBLIC_URL` dhe regjistro një pacient prove me të dhëna fiktive.
2. Mjekët dhe barnatoret presin verifikimin. Operatori i verifikon nga Shell-i i Render:
   ```sh
   npm run verify -- email@example.org doctor
   ```
3. Kontrollo te Logs që `TRUST_PROXY=1` jep adresën e vërtetë të klientit. Kufizimi i kyçjeve varet prej saj.

## Kufizimet

- Plani falas i Render fiket pas pasivitetit dhe hapja e parë zgjat rreth një minutë.
- Ky është demo me të dhëna fiktive. Nuk është gati për të dhëna reale shëndetësore pa verifikim teknik, klinik dhe të privatësisë.
