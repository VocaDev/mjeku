# Arkitektura

## Sot

```
web/ (HTML+JS, PWA)  ─┐
android/, ios/ (Capacitor 8, kopje e web/) ─┼─ HTTPS JSON ─▶ server/ (Express 5) ─▶ PostgreSQL | PGlite
web/demo/ (prototipi v16, localStorage) ─┘ (pa backend)
```

| Skedari | Detyra |
|---|---|
| `server/main.js` | Nisja, CORS për Capacitor, cookie dhe Bearer, autentikimi (`/api/auth/*`), mesazhet e gabimeve |
| `server/account.js` | Siguria e llogarisë së kyçur: sesionet, fjalëkalimi, kyçjet, verifikimi i email-it |
| `server/routes.js` | Veprimet e roleve (`POST /api/:action`) dhe gjendja (`GET /api/state`) |
| `server/admin.js`, `scripts/verify.js` | Veprimet e operatorit, pa endpoint publik |
| `server/db.js` | Lidhja, transaksionet dhe migrimet me version |
| `sql/NNN_*.sql` | Migrimet, një herë secila, sipas radhës |

## Vendimet

1. **Përmirësim, jo rishkrim.** Serveri ekzistues është i vogël, i testuar dhe i sigurt në bazë: cookie `httpOnly`, scrypt, transaksione me `FOR UPDATE`. Rishkrimi në NestJS do ta shtynte punën pa fituar siguri. Modulet e reja shtohen si skedarë të veçantë (`account.js`, `admin.js`).
2. **Migrime SQL me version, jo Prisma.** Skema ekzistuese është SQL i pastër, dhe PGlite e PostgreSQL ekzekutojnë të njëjtin SQL. Për PostgreSQL migrimet mbrohen me advisory lock.
3. **Operatori jashtë API-së.** Rolet janë vetëm pacient, mjek dhe barnatore. Verifikimi profesional bëhet nga operatori përmes `npm run verify`, që thirret në server ose në container. Kështu nuk ka endpoint admini për t’u sulmuar.
4. **Auditimi pa tekst klinik.** `audit_logs` ruan autorin, veprimin dhe id-në, kurrë përmbajtjen e raportit ose të arsyes së vizitës.
5. **Capacitor mbetet** për Android dhe iOS, siç e ka zgjedhur projekti.

## Hapat e ardhshëm të arkitekturës

- OpenAPI për endpoint-et ekzistuese, i gjeneruar nga një skedar i vetëm, si pjesë e Fazës 05.
- WebSocket ose Server-Sent Events në vend të rifreskimit çdo 15 sekonda (Faza 12).
- Integrimi i v16 bëhet ekran pas ekrani: ekrani i demos thërret API-në kur ka backend dhe mbetet në `localStorage` vetëm aty ku ende s’ka (Faza 06).
