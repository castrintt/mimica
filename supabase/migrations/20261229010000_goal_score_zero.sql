-- ============================================================
-- T-25: Allow goal_score = 0 ("Sem limite") and default to 15
-- ============================================================

alter table public.rooms
  alter column goal_score set default 15;

alter table public.rooms
  drop constraint if exists rooms_goal_score_check;

alter table public.rooms
  add constraint rooms_goal_score_check check (goal_score >= 0);
