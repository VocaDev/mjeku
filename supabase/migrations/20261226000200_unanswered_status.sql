-- A pending reservation the pharmacy did not answer within 60 minutes (issue #22).
-- On its own, because a new enum value cannot be used in the transaction that adds it.
alter type public.reservation_status add value if not exists 'unanswered';
