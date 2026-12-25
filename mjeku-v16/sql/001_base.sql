CREATE TABLE IF NOT EXISTS accounts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, role text NOT NULL CHECK(role IN ('patient','doctor','pharmacy')),
 name text NOT NULL, city text NOT NULL, specialty text NOT NULL DEFAULT '',lat float8 NOT NULL CHECK(lat BETWEEN -90 AND 90),lng float8 NOT NULL CHECK(lng BETWEEN -180 AND 180),
 password_hash text NOT NULL, recovery text NOT NULL, UNIQUE(email,role)
);
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY,owner uuid REFERENCES accounts NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS resets(token text PRIMARY KEY,owner uuid REFERENCES accounts NOT NULL,expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS visits(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),patient uuid REFERENCES accounts NOT NULL, doctor uuid REFERENCES accounts NOT NULL,
 slot timestamptz NOT NULL, reason text NOT NULL,status text DEFAULT 'pending' NOT NULL CHECK(status IN ('pending','confirmed','cancelled','completed')),report text);
CREATE UNIQUE INDEX IF NOT EXISTS doctor_slot ON visits(doctor,slot) WHERE status<>'cancelled';
CREATE UNIQUE INDEX IF NOT EXISTS patient_slot ON visits(patient,slot) WHERE status<>'cancelled';
CREATE TABLE IF NOT EXISTS inventory(shop uuid REFERENCES accounts,product text,amount int NOT NULL CHECK(amount>=0),price int NOT NULL CHECK(price>=0),PRIMARY KEY(shop,product));
CREATE TABLE IF NOT EXISTS rx(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),visit uuid NOT NULL UNIQUE REFERENCES visits,shop uuid REFERENCES accounts,
 status text NOT NULL DEFAULT 'offered' CHECK(status IN ('offered','declined','approved','ready','collected')),instructions text NOT NULL,total int,created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS lines(rx uuid REFERENCES rx, product text, qty int NOT NULL CHECK(qty>0),PRIMARY KEY(rx,product));
CREATE TABLE IF NOT EXISTS events(id bigserial PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts,body text NOT NULL,created timestamptz DEFAULT now(),seen boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS event_owner ON events(owner,id DESC);
CREATE TABLE IF NOT EXISTS journal(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid REFERENCES accounts NOT NULL,kind text NOT NULL,body text NOT NULL,created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS messages(id bigserial PRIMARY KEY, sender uuid REFERENCES accounts NOT NULL,recipient uuid REFERENCES accounts NOT NULL,body text NOT NULL,created timestamptz DEFAULT now());
