-- Metadata de sincronização para animação do d6 (rooms).
-- Todas as colunas são nullable e retrocompatíveis.
alter table public.rooms
  add column if not exists category_roll_id uuid,
  add column if not exists category_roll_started_at timestamptz;

notify pgrst, 'reload schema';
