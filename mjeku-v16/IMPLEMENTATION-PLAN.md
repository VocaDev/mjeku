# Plani i implementimit

Radha ndjek fazat e kërkesës. Çdo fazë mbyllet vetëm me teste që kalojnë në PGlite dhe në PostgreSQL.

| Faza | Puna | Gjendja |
|---|---|---|
| 01 | Auditimi dhe dokumentet | **Kryer** |
| 02 | Arkitektura: module të veçanta, migrime | **Kryer** për pjesën e nevojshme |
| 03 | Databaza: `schema_migrations`, migrimi 002 | **Kryer** |
| 04 | Autentikimi: verifikimi profesional, email-i, sesionet, fjalëkalimi, historiku, auditimi | **Kryer**. Mbetet biometria (Faza 13) |
| 05 | API: OpenAPI, faqosja e `/api/state`, validimi i përbashkët | Radha tjetër |
| 06 | Integrimi i v16: ekran pas ekrani, me API në vend të `localStorage` | |
| 07 | Pacienti: dosja (alergji, matje, vaksina), kujtesat e terapisë | |
| 08 | Mjeku: raporte me version dhe miratim, specializimet e v16, PDF në server | |
| 09 | Barnatorja: katalogu i produkteve, seritë dhe skadimi, paralajmërimet 30/60/90 ditë | |
| 10 | Ndërlidhja: kodi QR njëpërdorimësh, idempotenca e miratimit, fatura | |
| 11 | Harta: Leaflet në web-in e lidhur, renditja sipas distancës, komunat | |
| 12 | Njoftimet: SSE ose WebSocket, push (bllokuar pa Firebase/APNs) | |
| 13 | Mobile: ruajtje e sigurt e tokenit, biometria, kamera, barkodi | |
| 14 | Mjeku Smart: shtresa e ofruesit AI, pa dërgim të dhënash pa pëlqim | |
| 15–20 | Siguria, testet e plota, build-et, deployment, dokumentimi, auditimi final | |

**Kufiri:** asnjë fazë nuk e bën aplikacionin të gatshëm për përdorim klinik. Për këtë duhen verifikim klinik, ligjor dhe i privatësisë nga persona të kualifikuar.
