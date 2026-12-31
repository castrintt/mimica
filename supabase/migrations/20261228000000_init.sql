-- ============================================================
-- Mímica! — Supabase Schema (rooms + players, realtime + RLS)
-- ============================================================
-- Applied automatically by `npx supabase start` / `npx supabase db reset`.

-- ─── rooms ───────────────────────────────────────────────────
create table if not exists public.rooms (
  code                text        primary key
                      check (code ~ '^[A-HJ-NP-Z2-9]{4}$'),
  name                text,
  host_id             uuid,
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
  current_category    text
                      check (current_category in ('Pessoa','Objeto','Acao','Lazer','Dificil','Filme')),
  timer_duration_sec  integer     not null default 60,
  timer_ends_at       timestamptz default (now() + interval '60 seconds'),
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
  d20_roll      integer     check (d20_roll between 1 and 20),
  joined_at     timestamptz not null default now()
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
