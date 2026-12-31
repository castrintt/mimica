-- ============================================================
-- Mímica! — Supabase Schema (rooms + players, realtime + RLS)
-- ============================================================
-- Run this entire file once in the Supabase SQL Editor.

-- ─── rooms ───────────────────────────────────────────────────
create table if not exists public.rooms (
  code                text        primary key
                      check (code ~ '^[A-HJ-NP-Z2-9]{4}$'),
  name                text,
  host_id             uuid,
  correct_guesser_id  uuid,
  mode                text        not null default 'SOLO'
                      check (mode in ('SOLO','TEAMS')),
  phase               text        not null default 'LOBBY'
                      check (phase in (
                        'LOBBY','ROLL_D20','TURN_READY','ROLL_CATEGORY',
                        'MIME_ACTIVE','ROUND_RESULT','GAME_OVER'
                      )),
  turn_order          jsonb       not null default '[]'::jsonb,
  current_turn_index  integer     not null default 0,
  current_card_id     integer     not null default 0,
  current_category          text
                            check (current_category in ('Pessoa','Objeto','Acao','Lazer','Dificil','Filme')),
  category_roll_id          uuid,
  category_roll_started_at  timestamptz,
  timer_duration_sec        integer     not null default 60,
  timer_ends_at       timestamptz default (now() + interval '60 seconds'),
  goal_score          integer     not null default 15
                      check (goal_score >= 0),
  device_mode         text        not null default 'multi'
                      check (device_mode in ('multi', 'single')),
  team_a_leader_id    uuid,
  team_b_leader_id    uuid,
  first_team          text        check (first_team in ('A', 'B')),
  d20_stage           text        check (d20_stage in ('LEADERS', 'ORDER')),
  used_card_ids       integer[]   not null default '{}',
  created_at          timestamptz not null default now()
);

-- ─── players ─────────────────────────────────────────────────
create table if not exists public.players (
  id            uuid        primary key,
  room_code     text        not null
                references public.rooms(code) on delete cascade,
  name          text        not null,
  avatar        text        not null
                check (avatar ~ '^(0|[1-9]|1[0-5])$'),
  team          text        check (team in ('A','B')),
  score         integer     not null default 0,
  d20_roll            integer     check (d20_roll between 1 and 20),
  joined_at           timestamptz not null default now()
);

create index if not exists idx_players_room_code on public.players(room_code);

-- host_id FK added after players exists (circular reference)
alter table public.rooms
  add constraint rooms_host_id_fkey
  foreign key (host_id) references public.players(id) on delete set null;

-- ─── Realtime ────────────────────────────────────────────────
alter publication supabase_realtime add table public.rooms, public.players;

-- ─── RLS (no-login party game: open anon access) ─────────────
alter table public.rooms enable row level security;
alter table public.players enable row level security;

create policy "rooms_public_read"   on public.rooms   for select using (true);
create policy "rooms_public_insert" on public.rooms   for insert with check (true);
create policy "rooms_public_update" on public.rooms   for update using (true) with check (true);

create policy "players_public_read"   on public.players for select using (true);
create policy "players_public_insert" on public.players for insert with check (true);
create policy "players_public_update" on public.players for update using (true) with check (true);

-- ─── T-34: RPC de claim atômico do acertador ─────────────
create or replace function public.claim_correct_guess(
  p_room_code text,
  p_player_id uuid,
  p_points int
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_won boolean := false;
  v_rows int := 0;
  v_winner uuid;
begin
  with claim as (
    update public.rooms
       set correct_guesser_id = p_player_id,
           phase = 'ROUND_RESULT'
     where code = p_room_code
       and phase = 'MIME_ACTIVE'
       and correct_guesser_id is null
    returning code
  )
  select count(*) into v_rows from claim;
  v_won := v_rows = 1;

  if v_won then
    update public.players
       set score = score + GREATEST(p_points, 0)
     where id = p_player_id;
  end if;

  if not v_won then
    select correct_guesser_id into v_winner
      from public.rooms
     where code = p_room_code;
  else
    v_winner := p_player_id;
  end if;

  return json_build_object('won', v_won, 'winner_id', v_winner)::json;
end;
$$;

notify pgrst, 'reload schema';

grant execute on function public.claim_correct_guess(text, uuid, int) to anon, authenticated;
