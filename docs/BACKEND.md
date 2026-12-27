# Lidhja e Mjekut me Supabase

## 1. Çfarë kemi

`src/data/api.ts` zgjedh mes `demo-api.ts` dhe `supabase-api.ts`. Demo është parazgjedhja. `src/auth/AuthContext.tsx` rikthen dhe ndjek sesionin në modalitetin Supabase. Në `supabase/` ka shtatë migrime, të dhëna demo dhe prova për rregullat dhe RLS.

Migrimet, seed-i dhe `supabase/tests/rules_and_rls.sql` ekzekutohen në CI për çdo PR, në një databazë të re Supabase (shih `supabase/README.md`). Modaliteti Supabase i aplikacionit ende s’është provuar kundër një projekti real, prandaj provoje së pari në staging.

## 2. Paketat dhe klienti

Vetëm pas miratimit të Gentit, nga rrënja e projektit:

```sh
npx expo install @supabase/supabase-js expo-sqlite
```

Shto `"expo-sqlite"` në listën `expo.plugins` te `app.json` dhe gjenero një build të ri për telefon. Zëvendëso tërë përmbajtjen e `src/data/supabase-client.ts` me bllokun më poshtë. Ky zëvendësim ende s’është kontrolluar me paketën reale. Pas instalimit, ekzekuto `npx tsc --noEmit`. [Expo SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/)

```ts
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { DataError } from './data-contract';

export interface SupabaseErrorLike {
  message: string;
  code?: string;
  name?: string;
  status?: number;
  statusCode?: string | number;
}

interface Response<T> {
  data: T;
  error: SupabaseErrorLike | null;
  status?: number;
}

interface AuthUser {
  id: string;
  identities?: readonly unknown[];
}

export interface SupabaseSessionLike {
  user: AuthUser;
}

export interface SupabaseChannelLike {
  on(
    type: 'postgres_changes',
    filter: { event: '*'; schema: string; table: string },
    callback: () => void,
  ): SupabaseChannelLike;
  subscribe(): SupabaseChannelLike;
}

export interface SupabaseClientLike {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<Response<unknown>>;
  auth: {
    signInWithPassword(credentials: { email: string; password: string }): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    signUp(credentials: {
      email: string;
      password: string;
      options: { data: Record<string, unknown> };
    }): Promise<Response<{ user: AuthUser | null; session: SupabaseSessionLike | null }>>;
    signOut(options?: { scope: 'local' }): Promise<{ error: SupabaseErrorLike | null }>;
    getSession(): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    onAuthStateChange(callback: (event: string, session: SupabaseSessionLike | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
    resetPasswordForEmail(email: string, options?: { redirectTo: string }): Promise<Response<unknown>>;
    updateUser(attributes: { password: string }): Promise<Response<{ user: AuthUser | null }>>;
  };
  channel(name: string): SupabaseChannelLike;
  removeChannel(channel: SupabaseChannelLike): PromiseLike<unknown>;
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        data: ArrayBuffer,
        options: { contentType: string; upsert: false },
      ): Promise<Response<{ path: string } | null>>;
    };
  };
}

let client: SupabaseClientLike | undefined;

export function getSupabaseClient(): SupabaseClientLike {
  if (client) return client;

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new DataError('unknown', 'Vendos URL-në dhe çelësin publik të Supabase.');
  }

  const supabase = createClient(url, publishableKey, {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void supabase.auth.startAutoRefresh();
      else void supabase.auth.stopAutoRefresh();
    });
  }

  client = supabase as unknown as SupabaseClientLike;
  return client;
}
```

## 3. Projekti dhe shtesat

Krijo fillimisht projektin e provës me rajonin **Central EU (Frankfurt), `eu-central-1`**. Te **Database → Extensions**, aktivizo `postgis` në skemën `extensions` dhe `pg_cron`. Migrimi i parë aktivizon edhe `btree_gist` në `extensions`. [Rajonet e Supabase](https://supabase.com/docs/guides/platform/regions)

## 4. Migrimet dhe prova

Zgjidh njërën nga dy mënyrat për një projekt të ri:

- **CLI**. `supabase/config.toml` është në repo. Nga rrënja e projektit hyr me `supabase login` nëse duhet. Më pas:
  ```sh
  supabase link --project-ref <PROJECT_REF>
  supabase db push
  ```
- **SQL Editor**. Ngjit dhe ekzekuto secilin skedar të plotë nga `supabase/migrations/`, veçmas dhe sipas emrit. Vazhdo pasi të ketë kaluar skedari paraprak. Kjo mënyrë kërkon pajtim të historikut të migrimeve para një `db push` të ardhshëm.

1. `20261130000100_schema.sql`
2. `20261130000200_security.sql`
3. `20261130000300_functions.sql`
4. `20261130000400_jobs_realtime_storage.sql`
5. `20261130000500_signup_location.sql`
6. `20261217000100_review_fixes.sql`
7. `20261223000100_medicine_info.sql`
8. `20261223000200_saved_medicines.sql`
9. `20261223000300_stock_alerts.sql`

Në projektin joprodhues, ekzekuto tërë `supabase/tests/rules_and_rls.sql` në SQL Editor si operatori që aplikoi migrimet. Prova krijon vetë të dhënat e saj. Suksesi do të thotë që të gjitha kontrollet kalojnë pa gabime dhe transaksioni mbërrin te `rollback;`, i cili heq të dhënat e provës. Për demo ose zhvillim me të dhëna shembull, ekzekuto `supabase/seed.sql` pasi të kenë kaluar migrimet. Mbaje seed-in jashtë prodhimit.

## 5. Auth

- Te **Authentication → Sign In / Providers**, aktivizo hyrjen me email dhe fjalëkalim. Mbaje **Confirm email** të fikur për tani, sepse `src/app/register.tsx` ende s’mund t’i thotë përdoruesit të kontrollojë email-in. Para se ta aktivizosh, shto atë gjendje për `DataError('confirm-email')` dhe provo që lidhja e konfirmimit e kthen përdoruesin te aplikacioni.
- Vendos minimumin e fjalëkalimit në **6 shenja ose më shumë**. Vendos SMTP të posaçëm para se të ftosh përdorues realë. Dërguesi i integruar shërben për prova dhe ka kufi prej 2 email-esh në orë për projekt. [Kufijtë e Auth](https://supabase.com/docs/guides/auth/rate-limits)
- Te **Authentication → URL Configuration**, vendos **Site URL** të web-it dhe shto te **Redirect URLs** adresën e saktë të kthimit për secilin mjedis. Pasi të ndërtohet ekrani i fjalëkalimit të ri, përdor p.sh. `mjeku://reset-password` në telefon dhe `https://<host>/reset-password` në web. Vendos të njëjtën adresë për build-in përkatës te `EXPO_PUBLIC_PASSWORD_RESET_URL`. Sot `forgot.tsx` vetëm kërkon email-in. Ekrani që merr lidhjen duhet të krijojë sesionin e rikuperimit dhe të thërrasë `updatePassword`. [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## 6. Çelësat dhe URL-ja

Kopjo **Project URL** dhe **publishable key** nga lidhja e projektit. Këto janë të vetmet vlera të projektit Supabase që futen në `.env.local` dhe në variablat e mjedisit përkatës të EAS.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
```

Mbaji çelësat `secret`/`service_role` dhe fjalëkalimin e databazës jashtë aplikacionit dhe repozitorit.

## 7. Kalo në Supabase

```dotenv
EXPO_PUBLIC_DATA_SOURCE=supabase
EXPO_PUBLIC_QUICK_LOGIN=false
```

Rinis Metro ose krijo një build me vlerat e reja. Hyrja e shpejtë në `src/app/staff.tsx` duhet të jetë e fikur, sepse `getDemoAccount` në Supabase kthen fusha boshe. Vendos `EXPO_PUBLIC_DATA_SOURCE=demo` ose hiqe variablën për t’u kthyer në demo.

## 8. Admini i parë dhe llogaritë e provës

Regjistro personin e kontrolluar si pacient. Gjej UUID-në e tij te **Authentication → Users**. Në SQL Editor, zëvendëso shenjën në komandën e migrimit të sigurisë:

```sql
update public.profiles set role = 'admin' where id = '<reviewed-auth-user-uuid>';
```

Për demo ose staging me seed-in e ngarkuar, krijo këto katër llogari përmes Auth si pacientë. Pastaj lidh profilet nga SQL Editor:

```sql
select app_private.link_demo_account('barnatorja@mjeku.test', 'pharmacy');
select app_private.link_demo_account('mjeku@mjeku.test', 'doctor');
select app_private.link_demo_account('pacienti@mjeku.test', 'patient');
select app_private.link_demo_account('admin@mjeku.test', 'admin');
```

## 9. Kontrolli i shërbimeve dhe koordinatave

```sql
select jobid, jobname, schedule, active
from cron.job
where jobname in ('mjeku-expire-reservations', 'mjeku-send-reminders', 'mjeku-clean-pickup-attempts');

select j.jobname, r.status, r.start_time, r.return_message
from cron.job_run_details r join cron.job j using (jobid)
where j.jobname in ('mjeku-expire-reservations', 'mjeku-send-reminders', 'mjeku-clean-pickup-attempts')
order by r.start_time desc limit 10;

select pubinsert, pubupdate, pubdelete, pubtruncate
from pg_publication where pubname = 'supabase_realtime';

select tablename from pg_publication_tables
where pubname = 'supabase_realtime' and schemaname = 'public';

select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id = 'licenses';
```

Dy punët e para të cron-it duhet të jenë aktive çdo minutë, `mjeku-clean-pickup-attempts` çdo orë, dhe ekzekutimet të dalin `succeeded`. Në Realtime kërko `reservations`, `medicine_requests`, `request_targets`, `notifications`, `appointments`. Cilësimi `INSERT/UPDATE` vlen për tërë publikimin `supabase_realtime`. Bucket-i `licenses` duhet të jetë privat, deri në 5 MiB për skedar, me JPEG, PNG dhe PDF. Provo leximin si pronar, admin dhe një përdorues tjetër.

`set_profile_location` kërkon admin të kyçur me sesion, prandaj s’mund ta thërrasësh drejtpërdrejt nga SQL Editor dhe ende s’ka ekran që e thërret. Si operator në SQL Editor, zgjidh tabelën e duhur dhe zëvendëso koordinatat e verifikuara dhe UUID-në e profilit të ofruesit. Gjatësia gjeografike vjen e para te `st_makepoint`.

```sql
update public.pharmacies
set location = extensions.st_setsrid(extensions.st_makepoint(<LONGITUDE>, <LATITUDE>), 4326)::extensions.geography,
    location_confirmed = true
where id = '<PHARMACY_UUID>'::uuid and retired_at is null;

update public.doctors
set location = extensions.st_setsrid(extensions.st_makepoint(<LONGITUDE>, <LATITUDE>), 4326)::extensions.geography,
    location_confirmed = true
where id = '<DOCTOR_UUID>'::uuid and retired_at is null;
```

Pa koordinata të konfirmuara, ofruesi s’ka shënjues në hartë. Ana e ofruesit në llogaritjen e distancës merret nga qendra e Mitrovicës.

## 10. Para përdoruesve realë

- Përfundo ekranet te [Veçoritë e mbetura](VECORITE-E-MBETURA.md), sidomos rikuperimin, konfirmimin e email-it, licencat, fshirjen e llogarisë dhe trajtimin e `DataError`. Provo hyrjen, rikthimin e sesionit dhe ndërrimin e llogarive në staging.
- Ndërto Edge Function që dërgon push dhe vendos SMTP të posaçëm. Cron-i krijon kujtesa brenda aplikacionit.
- **Njoftimet për barnat e ruajtura (push i largët, ende pa bërë).** Migrimi `20261223000300_stock_alerts.sql` krijon njoftimin brenda aplikacionit (lloji `stock`) kur një barnatore e verifikuar brenda rrezes së pacientit kalon nga 0 në më shumë se 0 kuti të një bari të ruajtur, vetëm nëse pacienti e ka ndezur cilësimin dhe çelësin e atij bari. Rreshtat e rinj kanë `pushed_at is null`. Edge Function duhet t'i lexojë këta rreshta, t'i dërgojë te token-ët e tabelës `push_devices` përmes Expo Push dhe të vendosë `pushed_at`. Aplikacioni e regjistron token-in me `registerPushToken` kur pacienti e ndez cilësimin (vetëm nëse projekti ka `projectId` të EAS). Deri atëherë, njoftimi vjen në aplikacion dhe, me aplikacionin të hapur, shfaqet si njoftim lokal.
- Përgatit politikën e privatësisë dhe kushtet. Kërko rishikim për përputhjen me ligjin e Kosovës për mbrojtjen e të dhënave personale, përfshi afatet e mbajtjes dhe fshirjen e të dhënave.
- Vendos kopje rezervë për databazën dhe skedarët e Storage. Provo rikthimin. Përdor plan me pagesë për prodhim, sepse projektet falas mund të pezullohen.
- Dorëzimi kërkon kodin në server, por ekranet ende e dërgojnë vetëm `id`. Para se ta ndezësh Supabase, ndrysho ekranet e dorëzimit që të dërgojnë kodin që futi barnatorja (hollësitë te [Veçoritë e mbetura](VECORITE-E-MBETURA.md), pjesa C). Pa këtë, dorëzimi në Supabase kthen `'not-allowed'`.
- Rezervimet `pending` s’kanë skadim automatik, njësoj si demo. Rregullin e vendosin Genti dhe Hata. Çdo pacient mund të krijojë deri në 10 rezervime të reja dhe 10 kërkesa të reja në orë.
- Ofruesi i refuzuar s’mund ta ridorëzojë licencën. Pas fshirjes së llogarisë, dokumentet e licencës mbeten në Storage dhe duhen hequr manualisht. Historiku i stokut lejon vetëm shtime dhe e ruan emrin e farmacistit edhe pas fshirjes së llogarisë.

