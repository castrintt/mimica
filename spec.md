# Especificação — Mímica!

## Resumo Executivo (máx. 10 linhas)
Mímica! é um jogo party brasileiro, mobile-first, sem login, sem backend customizado, usando Next.js App Router, TypeScript strict, Tailwind + motion e Supabase Realtime. Rotas: `/` (Home) e `/sala/[code]`. FSM de 7 fases controla o jogo; identidade via `localStorage.crypto.randomUUID()`; reconexão direta para fase ativa. 16 SVG avatares, cards em JSON estático, sem upload de imagens. Deploy Vercel em ≤3 dias.

## Stack Summary
- **Next.js App Router** + **TypeScript strict**
- **Tailwind CSS** + **motion** (framer-motion)
- **Supabase** (exatamente 2 tabelas: `rooms` e `players`)
- **qrcode.react** (QR do código da sala)
- **useSoundEngine** (Web Audio API; iOS unlock + mute)
- **Cards**: JSON estático (`cards.json`)
- **Avatar**: 16 SVG presets
- **Sem** Node custom backend, Socket.io, login/auth, upload de imagens

## Rotas (apenas 2)
1. `/` (Home): join by 4-char code (entrar em uma sala com código de 4 caracteres) ou create room (criar sala com Name + Avatar + room name opcional).
2. `/sala/[code]`: renderiza a fase atual do FSM.

## Identidade e Reconexão
- `playerId` gerado com `localStorage.crypto.randomUUID()`.
- Ao recarregar a tela (lock/reload), o jogador reconecta diretamente na fase ativa do FSM.

## Schema do Banco (Supabase) — exatamente 2 tabelas

### `rooms`
| coluna | tipo / restrição |
|---|---|
| `code` | PK — 4 caracteres maiúsculos, não ambíguos, excluindo `O`, `0`, `I`, `1` (ex.: `K7P2`) |
| `name` | `text` (nome da sala, opcional) |
| `host_id` | `uuid` (FK → `players.id`) |
| `mode` | `text` com check `SOLO \| TEAMS` |
| `phase` | `text` com check `LOBBY \| ROLL_D20 \| TURN_READY \| ROLL_CATEGORY \| MIME_ACTIVE \| ROUND_RESULT \| GAME_OVER` |
| `turn_order` | `jsonb` (ordem de turns) |
| `current_turn_index` | `integer` |
| `current_card_id` | `integer` |
| `current_category` | `text` (`Pessoa` \| `Objeto` \| `Acao` \| `Lazer` \| `Dificil` \| `Livre`) |
| `timer_duration_sec` | `integer` (ex.: `60`) |
| `timer_ends_at` | `timestamptz` (calculado como `Date.now() + timer_duration_sec * 1000`) |
| `used_card_ids` | `int[]` |
| `created_at` | `timestamptz` |

### `players`
| coluna | tipo / restrição |
|---|---|
| `id` | `uuid` (PK) |
| `room_code` | `text` FK → `rooms.code` |
| `name` | `text` |
| `avatar` | `text` (índice 0‑15 dos 16 SVG presets) |
| `team` | `text` com check `A \| B \| null` (null em modo SOLO) |
| `score` | `integer` (padrão `0`) |
| `d20_roll` | `integer` (1‑20, nullable) |
| `joined_at` | `timestamptz` |

## FSM (7 fases)

| fase | gatilho | comportamento |
|---|---|---|
| `LOBBY` | após criar/joinar sala | listagem de jogadores; host define nome/modo; início quando condições atendidas |
| `ROLL_D20` | início do jogo/rodada | cada jogador rola d20; maior vence; **empates resolvidos automaticamente** (re-roll) |
| `TURN_READY` | após rolagens d20 | jogador atual pressiona "Pronto"; avança quando todos prontos |
| `ROLL_CATEGORY` | após turno ready | dado de categoria: **P**essoa, **O**Objeto, **A**Ação, **L**azer, **D**ifícil, **\* Livre** |
| `MIME_ACTIVE` | após categoria escolhida | timer: `timer_ends_at - Date.now()`; **regra de visibilidade: apenas o `activePlayerId` vê palavra/card** (outros veem placeholder) |
| `ROUND_RESULT` | expiração de timer ou acerto | pontuação atualizada; próxima rodada ou fim |
| `GAME_OVER` | fim do jogo | pódio (top 3); "Play Again" reinicia rodada mantendo a sala |

## Fluxos de Usuário
1. Home: entrar com código de 4 caracteres, ou criar sala com Name + Avatar + room name opcional.
2. `/sala/[code]` renderiza a fase atual da FSM.
3. LOBBY → ROLL_D20 → TURN_READY → ROLL_CATEGORY → MIME_ACTIVE → ROUND_RESULT → (GAME_OVER ou nova rodada).
4. Reconexão via localStorage mantém fase ativa.

## Alinhamento do Layout Stitch (extraído do zip)
- Mobile-first, viewport 390×844, padding de página 20px, coluna única, barras de ação fixas acima do safe area.
- Paleta: canvas `#FAF8F5`, superfícies `#FFFFFF`, bordas `#E5E0D8`, acentos por categoria (P: `#FF5A5F`, O: `#3B82F6`, A: `#10B981`, L: `#F59E0B`, D: `#8B5CF6`).
- Tipografia: Nunito (títulos), Plus Jakarta Sans (corpo), JetBrains Mono (códigos/timers).
- Cards com cantos 24px, botões 3D (borda inferior 4px), motion 240ms (surface-enter) e 100ms (state-change).
- Telas do Stitch: Início, Perfil do Jogador, Lobby da Sala, Ordem de Jogada (dado d20), Dado de Categoria, Visão do Mímico (domínio), Visão da Plateia, Fim de Jogo / Pódio.

## Casos de Borda
- **Tela bloqueada/recarregada**: reconectar diretamente na fase ativa (localStorage).
- **Host desconectado**: sala pausa no estado atual, sem perda de dados; ao voltar, sincroniza.
- **Códigos ambíguos**: rejeitar códigos com `O`, `0`, `I`, `1` ou composto por menos/mais de 4 caracteres.
- **iOS audio**: unlock do Web Audio API apenas após interação do usuário; mute global.
- **Timer**: conta a partir de `timer_ends_at - Date.now()`; expira → ROUND_RESULT.
- **Visibilidade da palavra**: apenas o `activePlayerId` vê a palavra/card (regra de UI).

## Critérios de Aceitação Observáveis (ACs)
1. O CLI `specify` não existe → estrutura `.specify/` criada.
2. Zip do Stitch extraído em `/tmp/stitch-ui`; telas e direção visual registradas no spec.
3. `.specify/memory/constitution.md` contém todas as regras exigidas em PT-BR.
4. `spec.md` existe na raiz com stack, rotas, schema, FSM e ACs.
5. Código de sala é 4 chars maiúsculos sem `O/0/I/1`.
6. Identidade via localStorage `playerId`; reconexão na fase ativa.
7. Apenas 2 rotas (`/` e `/sala/[code]`).
8. FSM tem 7 fases; `MIME_ACTIVE` usa `timer_ends_at - Date.now()`; apenas `activePlayerId` vê palavra.
9. 16 SVG avatares e 1 JSON de cartas, sem upload de imagens.
10. Deploy Vercel em ≤3 dias, sem src/app/package.json/`.env*`.

---
