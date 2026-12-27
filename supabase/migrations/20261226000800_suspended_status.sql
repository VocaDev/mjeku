-- A verified pharmacy or doctor the admin has suspended.
-- On its own, because a new enum value cannot be used in the transaction that adds it.
alter type public.verification_status add value if not exists 'suspended';
