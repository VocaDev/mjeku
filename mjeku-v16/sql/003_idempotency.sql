-- Faza 05: një kërkesë e përsëritur me të njëjtin Idempotency-Key kthen përgjigjen e parë, pa vepruar dy herë.
CREATE TABLE idempotency_keys(owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE, key text NOT NULL,
 route text NOT NULL, response jsonb, created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,key));
CREATE INDEX idempotency_keys_created ON idempotency_keys(created);
