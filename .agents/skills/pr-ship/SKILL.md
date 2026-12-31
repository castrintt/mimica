---
name: pr-ship
description: "Separate pending changes into atomic micro-commits, group them into logical branches/modules, and open one PR per group/functionality. Pre-checks: git status/diff/branch-base/working-tree/build/lint/test before pushing. Enforce Conventional Commits (feat/fix/refactor/docs/chore/test); never commit .env*, secrets or temp files. Validate each PR compiles/passes independently before merging. Open separate PRs via `gh pr create` with clear title, scope summary, list of micro-commits, DB impact if any, and test checklist. Get explicit user confirmation before destructive ops or pushes/PR creation when grouping is ambiguous."
---

# Orquestrador — Pr-Ship (Micro-Checks & Atomic PRs)

Follow this workflow for every set of uncommitted changes in the repo (`/home/castro/Documentos/Personal/mimica`):

## 1. Pré-checagem (before any edit / commit)
```bash
cd /home/castro/Documentos/Personal/mimica
git status --short          # verifique arquivos modificados/excluídos
git diff HEAD              # verifique mudanças não-commitadas
git branch --show-current   # base atual da branch
git log --oneline -1        # último commit base
# Build/Lint/Test (if defined):
npm run typecheck           # tsc --noEmit
npm run lint                # eslint src
# Confirm build passes locally
```
**Requisitos:** confirmar que o branch está em `origin/feature/mimica-mvp` (ou base desejada) e que o working tree não contém arquivos temporários, `.env*`, ou segredos.

## 2. Decomposição em micro-commits atômicos
Use **Conventional Commits** (`feat/fix/refactor/docs/chore/test`). Se uma única mudança toca vários arquivos independentes, faça `git add -p` para separar cada alteração em seu próprio commit. **Nunca** commite arquivos `.env`, `*.local`, `node_modules`, ou arquivos temporários.

Exemplo de split:
```
<commit> fix cards.json: adicionou campos difficulty/points</commit>
<commit> refactor layout.tsx: removido div body, adicionou Tailwind classes</commit>
```

## 3. Agrupamento por módulo/funcionalidade
Crie uma **branch por grupo** (ex.: `base-feature-category-dice`, `base-mime-secret-modal`, `base-timer-60s`) baseada na feature alvo. Para dependências reais, use stacked PRs (base → feature → fix).

## 4. Validação por grupo antes do push
Antes de `git push`:
- Cada arquivo modificado deve ter um commit isolado no grupo correspondente.
- Verificar que o grupo compila (`npm run typecheck`) e que nenhuma dependência de outro grupo está pendente.
- Confirmar que nenhuma alteração cruza limites de branch.

## 5. Abertura de PRs separadas (`gh pr create`)
Para cada grupo:
- **Título:** `feat(mimica): <descricao funcional>` ou `fix(mimica): <descricao>`.
- **Resumo do escopo:** lista das micro-commits (arquivo + linha).
- **Impacto no banco/migrations:** se houver (ex.: schema.sql, supabase rpc), indicar aqui.
- **Checklist de teste:**
  - [ ] `git diff` limpo, apenas arquivos do grupo.
  - [ ] `npm run typecheck && npm run lint` pass.
  - [ ] Branch base atualizado e `git push origin <branch>`.
  - [ ] Push local → `gh pr create`.

## 6. Confirmação explícita do usuário
Se houver dúvida sobre:
- qual branch base usar,
- se o agrupamento deve incluir arquivos de outro módulo,
- se deve resetar timers/modais ao sair de fase,

**Responda "Sim, confirme"** antes de executar `git push`/criar PR ou modificar estado global.

---

### Checklist rápido (run after T-39/T-40 fixes)

- [ ] `ModalMimeCard.tsx`: `<motion.div>` tem `position: relative` (linhas 21‑28).
- [ ] `page.tsx`: `roomChannelRef.current = channel` após linha 107 (linha 160+).
- [ ] `handleVerMimica` não toca Supabase (linhas 588‑611).
- [ ] `createPortal` guarded by `typeof document !== 'undefined'` / `isMultiMime && mimeSecretModalOpen` (linhas 1870‑1893).
- [ ] `used_card_ids` deduplicado via `new Set([...room.used_card_ids, previewCard.id])` (linha 617).
- [ ] `prefers-reduced-motion` respeitado em `ModalMimeCard` (remover `duration: 0.5` animação quando `window.matchMedia('(prefers-reduced-motion: reduce)').matches`).
- [ ] Modal vertical 5:7 (card layout id `modal-mime-card` já tem `min-h-[380px] sm:min-h-[420px]`; verify CSS `height: 5:7`? — check tailwind config lines ~42‑50; likely needs `aspect-w-5 p-aspect-7`; flag if missing).
- [ ] d20 intact (`handleD20Roll` 264‑282) e single-mode intact (`room.device_mode === 'single' ? handleVerMimica : handleStartMime` linhas 384‑386).

---

## Como abrir o PR

```bash
gh pr create \
  --title "feat(mimica): <micro-commit desc> — <escopo>" \
  --body "## Scope\n- Arquivos: <lista>\n- Linhas: <linhas>\n- Micro-commits:\n  - <commit1>\n  - <commit2>\n\n## Impacto no banco\n- <se se houver>\n\n## Checklist de teste\n- [ ] `git diff` limpo\n- [ ] `npm run typecheck && npm run lint`\n- [ ] branch base atualizada\n"
```

Confirme antes de executar `git push`/`gh pr create`.
