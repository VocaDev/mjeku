-- Faza 03-04: verifikimi profesional, regjistri i veprimeve, historiku i kyçjeve dhe sesionet që mund të mbyllen.

-- Zgjedhja e rolit nuk mjafton: mjeku dhe barnatorja veprojnë vetëm pasi një operator e verifikon profilin.
-- Edhe profilet ekzistuese të mjekëve dhe barnatoreve kalojnë në pritje.
ALTER TABLE accounts ADD COLUMN verification text NOT NULL DEFAULT 'pending'
 CHECK(verification IN ('pending','verified','rejected'));
UPDATE accounts SET verification='verified' WHERE role='patient';
ALTER TABLE accounts ADD COLUMN created timestamptz NOT NULL DEFAULT now();
ALTER TABLE accounts ADD COLUMN email_verified timestamptz;

-- Sesioni ka një id publike, që përdoruesi ta mbyllë pa e parë kurrë tokenin.
ALTER TABLE sessions ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE sessions ADD COLUMN created timestamptz NOT NULL DEFAULT now();
ALTER TABLE sessions ADD COLUMN last_seen timestamptz NOT NULL DEFAULT now();
ALTER TABLE sessions ADD COLUMN agent text NOT NULL DEFAULT '';
CREATE UNIQUE INDEX sessions_id ON sessions(id);
CREATE INDEX sessions_owner ON sessions(owner);

CREATE TABLE email_verifications(token text PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
 expires timestamptz NOT NULL);

CREATE TABLE login_history(id bigserial PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
 success boolean NOT NULL, agent text NOT NULL DEFAULT '', created timestamptz NOT NULL DEFAULT now());
CREATE INDEX login_history_owner ON login_history(owner,id DESC);

-- Kush bëri çfarë dhe mbi cilin rekord. Pa tekst klinik: vetëm veprimi dhe id-ja.
CREATE TABLE audit_logs(id bigserial PRIMARY KEY, actor uuid REFERENCES accounts ON DELETE SET NULL, action text NOT NULL,
 target text, detail jsonb NOT NULL DEFAULT '{}', created timestamptz NOT NULL DEFAULT now());
CREATE INDEX audit_logs_actor ON audit_logs(actor,id DESC);
CREATE INDEX audit_logs_target ON audit_logs(target);
