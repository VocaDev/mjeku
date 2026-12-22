# Si të vazhdohet

1. Lexo `PROGRESS.md` dhe `IMPLEMENTATION-PLAN.md`. Faza e radhës është **05**: endpoint-et `/api/v1` mbi `act()` te `server/routes.js`, OpenAPI dhe Swagger, faqosja e `/api/state`. Kodi është në GitHub te `hatezeka/mjeku-demo` (privat): punë e re në degë të re, jo drejtpërdrejt në `main`.
2. Instalimi dhe testet:
   ```sh
   npm ci
   npm test
   ```
3. Testet me PostgreSQL të dedikuar. Përdor një container të ri, jo databazat e projekteve të tjera:
   ```sh
   docker run -d --name mjeku-fullstack-test-pg -p 127.0.0.1:55433:5432 -e POSTGRES_USER=mjeku_test -e POSTGRES_PASSWORD=<fjalëkalim-i-rastit> -e POSTGRES_DB=mjeku_test postgres:17
   ```
   Pastaj ekzekuto `npm test` me `TEST_DATABASE_URL=postgresql://mjeku_test:<fjalëkalimi>@127.0.0.1:55433/mjeku_test`.
4. Për nisje lokale përdor `npm start`, pastaj hap http://localhost:3000. Mjeku dhe barnatorja e regjistruar presin verifikimin: ndale serverin dhe ekzekuto `npm run verify -- email@example.org doctor`.
5. Rregullat e punës:
   - vetëm të dhëna fiktive;
   - pa commit, push ose deploy pa miratim;
   - pa prekur projektet e tjera;
   - shto migrim të ri `sql/003_*.sql` dhe mos ndrysho migrimet e zbatuara.
6. Prova lokale: `npm run prova`, pastaj http://127.0.0.1:4189. Deploy-i: `DEPLOY-RENDER-NEON.md`.
