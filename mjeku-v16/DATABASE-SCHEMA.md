# Skema e databazës

Migrimet: `sql/001_base.sql` (skema fillestare) dhe `sql/002_verification_audit_sessions.sql`. Tabela `schema_migrations` mban versionet e zbatuara.

```mermaid
erDiagram
  accounts ||--o{ sessions : "owner"
  accounts ||--o{ resets : "owner"
  accounts ||--o{ email_verifications : "owner"
  accounts ||--o{ login_history : "owner"
  accounts ||--o{ audit_logs : "actor"
  accounts ||--o{ visits : "patient / doctor"
  accounts ||--o{ inventory : "shop"
  visits ||--o| rx : "visit"
  rx ||--o{ lines : "rx"
  accounts ||--o{ rx : "shop"
  accounts ||--o{ events : "owner"
  accounts ||--o{ journal : "owner"
  accounts ||--o{ messages : "sender / recipient"
```

| Tabela | Përmbajtja | Rregullat kryesore |
|---|---|---|
| `accounts` | Llogaria dhe profili: email, rol, emër, qytet, specializim, koordinata, hash scrypt, kodi i rikthimit (hash), `verification`, `email_verified`, `created` | `UNIQUE(email, role)`; `verification` është `pending`, `verified` ose `rejected`; pacienti është `verified` |
| `sessions` | Tokeni (hash SHA-256), `id` publike, skadimi 12 orë, `created`, `last_seen`, `agent` | Përdoruesi mbyll vetëm sesionet e veta |
| `resets`, `email_verifications` | Kodet njëpërdorimëshe (hash) me skadim | 15 minuta dhe 24 orë |
| `login_history` | Çdo kyçje e suksesshme ose e dështuar e një llogarie ekzistuese | Shihet vetëm nga pronari |
| `audit_logs` | Autori, veprimi, objektivi, `detail` pa tekst klinik | Shkruhet nga serveri në të njëjtin transaksion |
| `visits` | Termini, arsyeja, statusi, raporti | Një mjek ose pacient nuk ka dy termine në të njëjtën orë |
| `inventory` | Stoku dhe çmimi (në cent) i barnatores | `amount ≥ 0`, pra stoku s’bëhet negativ |
| `rx`, `lines` | Receta e vizitës dhe artikujt | Një recetë për vizitë; miratimi zbret stokun në transaksion |
| `events` | Njoftimet brenda aplikacionit | |
| `journal` | Ditari privat i përdoruesit | |
| `messages` | Mesazhet mes palëve që kanë vizitë ose recetë të përbashkët | |

## Tabelat e listës së kërkesave dhe ku bien

Tabela të reja shtohen vetëm kur një veçori i përdor. Lista e plotë e kërkuar (`clinics`, `prescriptions`, `pharmacy_orders`, `inventory_batches` etj.) lidhet me konceptet ekzistuese, që të mos ketë dyfishim:

| E kërkuar | Ekziston si / plani |
|---|---|
| `users`, `roles`, `patients`, `doctors`, `pharmacies` | `accounts` me `role`. Ndarja bëhet vetëm kur profili profesional ka fusha të veta (Faza 08–09) |
| `prescriptions`, `prescription_items` | `rx`, `lines` |
| `appointments` | `visits` |
| `pharmacy_inventory` | `inventory`; seritë dhe skadimi shtohen si `inventory_batches` (Faza 09) |
| `notifications` | `events` |
| `device_tokens` | Faza 12, me push |
| `audit_logs`, `sessions`, `email_verifications`, `password_resets` | Ekzistojnë (`resets` = `password_resets`) |
