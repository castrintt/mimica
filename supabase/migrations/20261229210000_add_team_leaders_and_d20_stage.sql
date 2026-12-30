-- Suporte à seleção de líderes e d20 em 2 etapas no modo TEAMS.
-- Todas as colunas são nullable e retrocompatíveis.
alter table public.rooms
  add column if not exists team_a_leader_id uuid,
  add column if not exists team_b_leader_id uuid,
  add column if not exists first_team text check (first_team in ('A', 'B')),
  add column if not exists d20_stage text check (d20_stage in ('LEADERS', 'ORDER'));

notify pgrst, 'reload schema';
