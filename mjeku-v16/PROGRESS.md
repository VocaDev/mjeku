# Progresi

## 22 dhjetor 2026

**Fazat 01–04 të kryera.** Nuk ka Git: para ndryshimeve u ruajt zip-i origjinal te `..\_backup\Mjeku-Fullstack-original-2026-12-22.zip`, kurse skedarët e prekur te `..\_backup\before-phase-03\`.

Çfarë u ndryshua:
- `sql/001.sql` u riemërua në `sql/001_base.sql`. `server/db.js` ekzekuton migrimet me version (`schema_migrations`, advisory lock në PostgreSQL).
- `sql/002_verification_audit_sessions.sql` shton:
  - verifikimin profesional (mjekët dhe barnatoret ekzistuese kalojnë në pritje);
  - `audit_logs`, `login_history`, `email_verifications`;
  - id-në, kohën, aktivitetin dhe pajisjen te sesionet.
- `server/account.js` (i ri) mbulon listën dhe mbylljen e sesioneve, ndryshimin e fjalëkalimit, kyçjet e fundit dhe ridërgimin e kodit të email-it.
- `server/main.js`:
  - verifikon email-in kur ka SMTP, dhe e kërkon para kyçjes me `REQUIRE_EMAIL_VERIFICATION=true`;
  - shënon historikun e kyçjeve dhe refuzon kyçjen e profilit të refuzuar;
  - auditon regjistrimin, rikthimin dhe kyçjen;
  - pranon email-in si funksion të injektueshëm për testet.
- `server/routes.js`: mjeku dhe barnatorja në pritje nuk shfaqen, nuk marrin termine apo receta dhe nuk veprojnë. Çdo veprim shkruan një rresht auditimi pa tekst klinik.
- `server/admin.js` dhe `scripts/verify.js` japin `npm run verify -- <email> <doctor|pharmacy> [verified|rejected|pending]`.
- `web/client.js`:
  - shton njoftimin “Profili pret verifikimin”;
  - shton pjesën Siguria: statusi, email-i, ndryshimi i fjalëkalimit, pajisjet, mbyllja e tyre dhe kyçjet e fundit;
  - shton verifikimin e email-it me kod.
- Testet:
  - `test/account.test.js` ka 8 teste të reja;
  - `test-support/database.js` i jep çdo testi databazën e vet, PGlite ose PostgreSQL përmes `TEST_DATABASE_URL`;
  - testet ekzistuese u përshtatën me verifikimin.
- `Dockerfile` kopjon edhe `scripts/`.

**Provat:**
- `npm test` kalon 10 nga 10 me PGlite, tri herë rresht.
- Me PostgreSQL 17 në container të dedikuar (`mjeku-fullstack-test-pg`, porta 55433) kalojnë 9 teste. Testi i 10-të, përmirësimi i skemës së vjetër, vlen vetëm për PGlite dhe u anashkalua.
- Kontrolli në shfletues, në madhësi telefoni: mjeku në pritje sheh njoftimin, dhe profili tregon pajisjen dhe kyçjen.

**Nuk u provua:** Docker Compose, build-i Android (mungon SDK-ja), iOS (mungon Mac-u), SMTP real.

## 22 dhjetor 2026, më vonë

**Prova lokale (COMPLETED, e testuar):**
- `npm run prova` ose `Provo-Mjeku.cmd` hap http://127.0.0.1:4189 me tri role prove, secili në skedën e vet.
- Përdor PGlite të veçantë te `.local/prova`, nuk lexon `.env` dhe pranon vetëm adresën 127.0.0.1.
- Profilet fiktive të mjekut dhe barnatores verifikohen me të njëjtin mekanizëm të operatorit. Serveri normal nuk ka hyrje prove.
- Të dhënat e provës krijohen një herë dhe nuk përsëriten pas rinisjes.

**Përgatitja për Render dhe Neon (COMPLETED, pa deploy):**
- `render.yaml` dhe `DEPLOY-RENDER-NEON.md`.
- `/api/health` nuk e prek databazën; `/api/health/db` e kontrollon atë.
- `MIGRATE=off` me `npm run migrate`, `TRUST_PROXY` për kufizimin e trafikut pas proxy-së, dhe trajtimi i lidhjeve që Neon i mbyll.

**Faza 05 (IN PROGRESS):**
- Veprimet e API-së janë ndarë në `act()`, me transaksion, auditim dhe Idempotency-Key opsional (`sql/003_idempotency.sql`).
- Endpoint-et `/api/v1`, OpenAPI dhe Swagger nuk janë bërë ende.

**Git:**
- Repository privat `hatezeka/mjeku-demo`, me degët `main` dhe `deploy/mjeku-demo`.

**Testet:** 14 nga 14 me PGlite; me PostgreSQL 17 të izoluar 13 kalojnë dhe 1 u anashkalua, sepse vlen vetëm për PGlite.
