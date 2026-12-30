-- ============================================================
-- T-26: Record who marked "ACERTEI!" so the manual selection
-- step in ROUND_RESULT can be skipped when a claim exists.
-- ============================================================

alter table public.rooms
  add column if not exists correct_guesser_id uuid;

-- Reload the PostgREST schema cache so the new column is immediately
-- visible to the API (prevents "Could not find the 'correct_guesser_id'
-- column of 'rooms' in the schema cache" after applying migrations).
notify pgrst, 'reload schema';
