-- ============================================================
-- T-23: Gameplay features (goal_score + device_mode)
-- ============================================================

alter table public.rooms
  add column if not exists goal_score integer not null default 10
    check (goal_score > 0);

alter table public.rooms
  add column if not exists device_mode text not null default 'multi'
    check (device_mode in ('multi', 'single'));
