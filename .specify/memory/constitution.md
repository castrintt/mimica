# constituição — Mímica! (parágrafos sintéticos)

## Visão Geral
**Mímica!** é um jogo de tabuleiro party brasileiro digital, mobile-first, zerado em login, sem backend customizado, sem upload de imagens. O estado único vem de uma FSM de 7 fases, com persistência em Supabase (2 tabelas: rooms + players) e sincronismo via Realtime (Postgres Changes). Tudo roda em 60fps com Tailwind + motion, num único deploy Vercel em até 3 dias.

## Restrições Zero-Friction
- **Sem login/auth:** `playerId` gerado via `localStorage.crypto.randomUUID()`.
- **Sem upload de imagens:** 16 SVG avatar presets vetoriais embutidos; zero imagem externa.
- **Sem Node/Socket.io:** comunicação exclusivamente via Supabase Realtime ( Postgres Changes ).
- **Nenhuma imagem upload:** apenas SVG presets e JSON estático de cartas.

## Pilha Tecnológica Mínima
- **Next.js App Router** com TypeScript strict.
- **Tailwind CSS** + `motion`/`framer-motion` para animações snappy (240ms surface-enter, 100ms state-change).
- **Supabase** — Postgres + Realtime (changes) com exatamente 2 tabelas: `rooms` e `players`.
- **qrcode.react** para gerar código de 4 caracteres como QR.
- **useSoundEngine** Web Audio API com *iOS unlock* (requer interação do usuário) + mute global.

## FSM — Single Source of Truth
Fase | Descrição | Transição
--- | --- | ---
**LOBBY** | Jogadores se conectam; host define nome/modos; jogo inicia quando condições atendidas. | → ROLL_D20 (auto tie-break)
**ROLL_D20** | Cada jogador rola d20; maior valor começa. Empates são resolvidos automaticamente por re-roll. | → TURN_READY
**TURN_READY** | Jogador atual pressiona "Pronto". Quando todos prontos, avança. | → ROLL_CATEGORY
**ROLL_CATEGORY** | Dado de categoria rola: **P**essoa, **O**Objeto, **A**Ação, **L**azer, **D**ifícil, **L**ivre. A palavra da rodada é escolhida baseada nesta categoria. | → MIME_ACTIVE
**MIME_ACTIVE** | Cronômetro `timer_ends_at - Date.now()`. **Regra de visibilidade cliente:** apenas o `activePlayerId` vê a palavra/card. Outros jogadores veem apenas a silhueta/capa. | → ROUND_RESULT (quando tempo expira ou palpite correto)
**ROUND_RESULT** | Placar atualizado: pontos +1 para equipe que adivinhou. Próxima rodada iniciada automaticamente ou volta a TURN_READY. | → GAME_OVER ou ROLL_CATEGORY (nova rodada)
**GAME_OVER** | Pódio: top 3 pontuações. Botão "Jogar novamente" reinicia rodada mantendo a sala e os dados. | → LOBBY (se host reiniciar) ou fim

## Schema Exato — 2 Tabelas Supabase

### `rooms`
- `code` **PK** — 4 chars maiúsculos *unambiguous*, excluindo O, 0, I, 1 (ex: `K7P2`). Geração determinística via `crypto.getRandomValues` do alfabeto `[A-H,J-N,P-T,2-9]`.
- `name` — `text` (nome da sala, opcional, definido pelo host).
- `host_id` — `uuid` (FK → `players.id`, o jogador que criou).
- `mode` — `text` com check `SOLO | TEAMS`.
- `phase` — `text` com check `LOBBY | ROLL_D20 | TURN_READY | ROLL_CATEGORY | MIME_ACTIVE | ROUND_RESULT | GAME_OVER`.
- `turn_order` — `jsonb` (ordem de turns, ex: `["player-uuid-1", "player-uuid-2", ...]`).
- `current_turn_index` — `integer` (ponteiro para próximo jogador ativo).
- `current_card_id` — `integer` (índice no `cards.json` estático).
- `current_category` — `text` (`Pessoa` | `Objeto` | `Acao` | `Lazer` | `Dificil` | `Livre`).
- `timer_duration_sec` — `integer` (ex: `60` segundos por rodada).
- `timer_ends_at` — `timestamptz` (marca quando o tempo acaba: `Date.now() + timer_duration_sec * 1000`).
- `used_card_ids` — `integer[]` (cards já usadas na sessão atual, evitam repetição).
- `created_at` — `timestamptz` (hora da criação).

### `players`
- `id` **PK** — `uuid` (gerado no `localStorage`, sincronizado na primeira conexão Supabase).
- `room_code` — `text` FK → `rooms.code`.
- `name` — `text` (nome do jogador, inserido no fluxo de criar/entrar sala).
- `avatar` — `text` (índice 0‑15 ou key referenciando um dos 16 SVG presets).
- `team` — `text` com check `A | B | null` (null em modo SOLO).
- `score` — `integer` (padrão `0`).
- `d20_roll` — `integer` (resultados 1‑20, nullable; usado na fase ROLL_D20).
- `joined_at` — `timestamptz`.

## Cartas JSON & Avatar Presets
- **16 SVG avatar presets** vetoriais embutidos no build (não há dependência de asset externo). Cada avatar tem key `0` a `15`, cor correspondente à equipe A (`#C92A32` primary) ou B (`#2563EB` secondary) ou neutra.
- **`cards.json` estático** — array de objetos `{ id, categoria, palavra, dica? }` com todas as combinações P/O/A/L/D+Livre. O tamanho do arquivo mantém o deploy < 3s em Vercel.

## Anti-Over-Engineering
- Zero banco de dados a parte (apenas Supabase Pg).
- Zero filas, zero rooms expiradas automáticas (o host controla o ciclo).
- Zero autenticação terceira parte.
- Zero persistência de estado fora do Postgres + localStorage.
- Tudo o que puder ser movido para "feature futura" é excluído do escopo mínimo.

## Cap Deploy Vercel (3 dias)
- `next build && next export` estático ou `next start` serverless.
- Assets SVG embutidos via `src/app/(app)/globals.css` com `inline-svg`.
- Funções Supabase edge functions mínima (apenas RLS para as 2 tabelas).
- Sem Docker, sem Node runtime além do Next.js itself.
- Ponto de partida: `vercel` CLI com `vercel --prod` em até 3 dias de desenvolvimento.

---

*Fim da constituição. Todos os textos estão em Português PT‑BR, matching the user request.*