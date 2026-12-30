# Mímica! — Plano de Implementação (PT-BR)

## Executive Summary (≤10 linhas)
Jogo party brasileiro mobile-first, sem login, usando Next.js App Router (rotas `/` e `/sala/[code]`), Supabase (2 tabelas: rooms + players), FSM de 7 fases, Realtime via Postgres Changes, 60fps com motion, useSoundEngine (Web Audio API), 16 SVG avatares, cards JSON estático, deploy Vercel em ≤3 dias.

---

## 1. Estrutura Next.js App Router
```
src/app/
├── layout.tsx          ← global Tailwind + Font providers, shared CSS
├── page.tsx            ← /  (Home: join + create room CTA)
└── sala/
    └── [code]/
        └── page.tsx    ← /sala/[code]  (FSM-driven game board)

src/lib/
├── supabase.ts         ← single client; Realtime channel management
├── room.ts             ← room code gen (crypto, exclusion O/0/I/1), join/create
├── player.ts           ← playerId = localStorage.crypto.randomUUID(); sync to Supabase
├── fsm.ts              ← FSM state machine (7 phases), transition validators
├── use-reconnect.ts    ← timer-based reconnect, no race conditions
└── use-sound-engine.ts ← Web Audio API unlock, iOS Safari handling, global mute
```

## 2. Supabase Schema Exato (arquivo único schema.sql)
```sql
-- ============================================================
-- Mímica! — Supabase Schema (2 tables, ~45 linhas)
-- ============================================================

-- Garantir publicação realtime inclui ambas as tabelas
ALTER PUBLICATION supabase_realtime ADD TABLE rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE players;

-- ─── rooms ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS rooms (
  code          text        PRIMARY KEY
                CHECK (code ~* '^[A-H,J-N,P-T,2-9]{4}$'),           -- 4 chars, non-ambiguous
  name          text        NULLABLE,
  host_id       uuid        NOT NULL
                REFERENCES players(id) ON DELETE CASCADE,
  mode          text        NOT NULL
                CHECK (mode IN ('SOLO','TEAMS')),
  phase         text        NOT NULL
                CHECK (phase IN (
                  'LOBBY','ROLL_D20','TURN_READY','ROLL_CATEGORY',
                  'MIME_ACTIVE','ROUND_RESULT','GAME_OVER'
                )),
  turn_order    jsonb       NOT NULL DEFAULT '[]',
  current_turn_index integer   NOT NULL DEFAULT 0,
  current_card_id   integer   NOT NULL DEFAULT 0,
  current_category  text        NULLABLE
                CHECK (current_category IN ('Pessoa','Objeto','Acao','Lazer','Dificil','Livre')),
  timer_duration_sec integer   NOT NULL DEFAULT 60,
  timer_ends_at   timestamptz NOT NULL
  DEFAULT (now() + interval '60 seconds'),
  used_card_ids   integer[] NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ─── players ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS players (
  id            uuid        PRIMARY KEY
                DEFAULT random_uuid(),
  room_code     text        NOT NULL
                REFERENCES rooms(code) ON DELETE CASCADE,
  name          text        NOT NULL,
  avatar        text        NOT NULL
                CHECK (avatar >= 0 AND avatar <= 15),               -- 16 SVG preset indices
  team          text        CHECK (team IN ('A','B') NULL),              -- null em modo SOLO
  score         integer     NOT NULL DEFAULT 0,
  d20_roll      integer                         NULL,              -- 1..20, nullable
  joined_at     timestamptz NOT NULL DEFAULT now()
);

-- Índice para lookup rápido por código (já é PK, mas explícito):
CREATE IF NOT EXISTS idx_players_room_code ON players(room_code);
```

## 3. Realtime Sync & Estratégia de Reconexão
- **Pattern:** canal Supabase `rooms` + `players` com eventos `broadcast`. Canal único por código de sala, criado preguiçosamente em `/sala/[code]`.
- **Reconnect (5 passos):** (1) ler `playerId` do `localStorage` (crypto.randomUUID()); (2) upsert idempotente `players`; (3) subscrever canal players uma única vez (guard `volatile`); (4) buscar phase + timer_ends_at via REST API como **fonte da verdade**; (5) sincronizar canal Realtime ao estado REST. Use `lastSeenPhaseId` monótonamente incrementado para descartar eventos estagnados.
- **Timer:** cliente conta `timer_ends_at - Date.now()`; quando ≤0 → transição para `ROUND_RESULT`.

## 4. Motion 60fps & useSoundEngine
- **Motion (framer-motion):** todas as animações usam `transform` + `opacity` apenas (GPU-accelerated). Enter: 240ms cubic-bezier(0.2,0.8,0.2,1). State-change: 100ms ease-out. Dice spring: stiffness 150, damping 20. Card flip: 360ms com layoutId preservado. Timer: CSS width + requestAnimationFrame (1fps ticker), evita jitter de 16ms.
- **useSoundEngine (Web Audio API):** contexto must resume após user gesture (iOS Safari). Gains node controla volume global. Sons: dado (chirp 200ms), pop card, ding score. Mute persistente em localStorage. Default false no primeiro play.
- **Sons:** todos através de master GainNode; toggle mute controla gain.

## 5. Variáveis de Ambiente
- `NEXT_PUBLIC_SUPABASE_URL` — exposto ao cliente
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — exposto ao cliente

## 6. Deploy Vercel + Nota GitHub
- `next build && next start` ou `vercel --prod`
- Assets SVG embutidos via `inline-svg` em globals.css
- Funções Supabase edge functions mínimas (RLS apenas 2 tabelas)
- Sem Docker, sem Node runtime além do Next.js itself
- GitHub: `castrintt` — commit history preservada, nenhum segredo em código

---

### Tier-2 SecOps: ✅ Implementar políticas RLS antes do desenvolvimento (ver plan-secops.md findings)