### Task T-01: Setup + Supabase + Home/Lobby
Depends On: none
Layer: DB / API
Risk Surface: Medium (RLS misconfiguration)
Allowed Paths: package.json, tsconfig.json, next.config.*, postcss.config.*, tailwind.config.*, .gitignore, supabase/schema.sql, src/app/**, src/lib/**, src/data/**, src/components/**, .specify/memory/constitution.md, spec.md, plan.md
Exact Contract:
- Initialize Next.js App Router with TypeScript strict.
- Add single supabase.ts client (single instance, Realtime channel management).
- Run schema.sql against Supabase project.
- Implement minimal RLS policies: rooms SELECT where code = current code; INSERT on create; players SELECT where room_code + id; INSERT join; UPDATE score.
- Build Home page (/): join code input or form to create room (name, avatar index 0‑15).
- Motion: screen enter 240ms, button state‑change 100ms.
- Sound: useSoundEngine() init on first click; default mute false.
Observable Acceptance Criteria:
- CLI `specify` absent → .specify/ created.
- Stitch zip extracted in /tmp/stitch-ui; layout/target recorded.
- .specify/memory/constitution.md contains all PT‑BR rules.
- spec.md exists with stack, routes, schema, FSM, ACs.
- Room code 4 uppercase chars without O/0/I/1 (e.g., K7P2).
- Player identity via localStorage `playerId`; reconnect on active phase.
- Exactly 2 routes (`/` and `/sala/[code]`).
- FSM has 7 phases; MIME_ACTIVE uses `timer_ends_at - Date.now()`; only `activePlayerId` sees word/card.
- 16 SVG avatares + 1 static `cards.json`, no image upload.
- Deploy Vercel `next build && next start` / `vercel --prod` ≤3 days, no `package.json`/`.env*`.
Needs Tier-2 Sec: yes

### Task T-02: FSM + d20 + Category Dice
Depends On: T-01
Layer: Domain / API
Risk Surface: High (FSM transition guards, tie‑re‑roll logic, atomic RPCs)
Allowed Paths: src/lib/fsm.ts, src/lib/room.ts, src/components/**, src/app/sala/**
Exact Contract:
- FSM states order: LOBBY → ROLL_D20 → TURN_READY → ROLL_CATEGORY → MIME_ACTIVE → ROUND_RESULT → GAME_OVER.
- Transition validator ensures `newPhase > currentPhase` (local wins on stale events).
- d20 roll generated 1‑20, nullable; ties auto‑re‑roll concurrently.
- Category dice (P/O/A/L/D+Livre) broadcasts `current_category`.
- d20 spring animation (stiffness 150, damping 20) preserves layoutId.
Observable Acceptance Criteria:
- 2+ players in LOBBY before host starts game.
- d20 spring animation preserves layoutId.
- d20 ties auto re‑roll.
- Category dice broadcasts `current_category`.
- FSM transition guards prevent regression.
Needs Tier-2 Sec: yes

### Task T-03: Carta + Timer + Scoring
Depends On: T-02
Layer: UI / API
Risk Surface: High (client‑side timer countdown, card visibility, score update)
Allowed Paths: src/components/**, src/lib/**, src/app/sala/**
Exact Contract:
- Timer bar drives `progress = timer_ends_at - Date.now()`, ticked via `requestAnimationFrame`.
- Only `activePlayerId` sees the word/card; others see placeholder silhouette.
- Card flip uses `layoutId` from selected card; 360ms rotateY(180deg).
- In ROUND_RESULT, in-person charades confirmation button: select who guessed correctly → +1 point → advance turn.
- ROUND_RESULT updates scores, shows next round or Game Over.
- GAME_OVER shows top‑3 podium, "Jogar novamente" resets FSM to LOBBY keeping room + players.
Observable Acceptance Criteria:
- Timer expires or charades round ends → ROUND_RESULT (updated scores, next round or Game Over).
- Game Over shows top‑3 podium, "Jogar novamente" resets FSM to LOBBY keeping room + players.
- Charades confirmation button selects the active player who guessed correctly, triggers score +1 and advances turn.
- Only the selected player receives +1.
- Score +1 only for the selected player.
Needs Tier-2 Sec: yes

### Task T-04: Motion + Sound Polish
Depends On: T-03
Layer: UI / Audio
Risk Surface: Medium (reduced‑motion respect, iOS Safari unlock, global mute persistence)
Allowed Paths: src/lib/use-sound-engine.ts, src/components/**, src/app/**
Exact Contract:
- `useSoundEngine()` called from top‑level `layout.tsx` or first interactive button on `/`.
- Resume after user gesture (touch/click); gain set to 0.5 (50% volume).
- Global mute toggle stored in localStorage persists across reloads.
- Dice chirp (200ms sweep 440→880Hz), pop card (<2KB inline SVG), ding score (200ms 523Hz).
- Respect `prefers-reduced-motion`; no layout thrash (transform/opacity only).
- Bottom action bars slide 20ms above safe area.
- Focus‑visible buttons, no autoplay.
Observable Acceptance Criteria:
- All animations 60fps consistent; 240ms surface‑enter, 100ms state‑change.
- iOS Safari unlocks AudioContext after interaction; mute toggle appears after first sound plays.
- Bottom action bars slide 20ms above safe area.
- Focus‑visible buttons, reduced‑motion support.
Needs Tier-2 Sec: no (policy covered in T-01)