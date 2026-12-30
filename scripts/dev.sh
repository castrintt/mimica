#!/usr/bin/env bash
#
# scripts/dev.sh — Subindo o banco local (Supabase via CLI) e iniciando o Next dev.
#
# Uso:
#   ./scripts/dev.sh          # sobe o banco local se necessário e inicia `next dev`
#   ./scripts/dev.sh reset    # sobe o banco (se necessário), reseta e inicia `next dev`
#
# São aceitas variáveis de ambiente para overrride:
#   SUPA_BIN          binário do Supabase CLI (ex.: supabase | npx supabase)
#   NEXT_BIN          binário do Next (ex.: next | npx next)
#   DEV_SKIP_NEXT=1   para só garantir o banco (útil em CI / para debug)

set -euo pipefail

MODE="${1:-dev}"
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

# ─── Detecta binário do Supabase CLI ───
if [ -n "${SUPA_BIN:-}" ]; then
  SUPA=(${SUPA_BIN})
elif command -v supabase >/dev/null 2>&1; then
  SUPA=(supabase)
elif command -v npx >/dev/null 2>&1; then
  SUPA=(npx --yes supabase)
else
  echo "✗ Supabase CLI não encontrado (nem 'supabase' no PATH nem 'npx')." >&2
  echo "  Instale o Supabase CLI: https://supabase.com/docs/guides/cli" >&2
  exit 1
fi

if ! "${SUPA[@]}" --version >/dev/null 2>&1; then
  echo "✗ Supabase CLI não está disponível ou não consegue ser executado." >&2
  exit 1
fi
echo "› Supabase CLI: $(${SUPA[@]} --version)"

# ─── Verifica Docker ───
if ! command -v docker >/dev/null 2>&1; then
  echo "✗ Docker não encontrado. O Supabase local precisa do Docker." >&2
  echo "  Instale o Docker em https://docs.docker.com/get-docker/ e tente novamente." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "✗ Docker está instalado mas o daemon não está rodando." >&2
  echo "  Inicie o Docker Desktop / serviço e tente novamente." >&2
  exit 1
fi

# ─── Detecta se o banco local já está rodando ───
DB_RUNNING=0
if "${SUPA[@]}" status >/dev/null 2>&1; then
  DB_RUNNING=1
fi

supabase_start_if_needed() {
  if [ "$DB_RUNNING" -eq 1 ]; then
    echo "✓ Banco local já está rodando — seguindo sem reiniciar."
    return 0
  fi
  echo "› Banco local não está rodando — subindo (supabase start)…"
  "${SUPA[@]}" start
}

reset_db() {
  echo "› Resetando banco local (supabase db reset)…"
  "${SUPA[@]}" db reset
}

if [ "$MODE" = "reset" ]; then
  echo "=== Modo: dev:reset ==="
  supabase_start_if_needed
  reset_db
elif [ "$MODE" = "dev" ]; then
  echo "=== Modo: dev ==="
  supabase_start_if_needed
else
  echo "✗ Modo inválido: '$MODE'. Use: dev | reset" >&2
  exit 1
fi

# ─── Inicializa Next dev ───
if [ "${DEV_SKIP_NEXT:-0}" = "1" ]; then
  echo "✓ DEV_SKIP_NEXT=1 — pulando next dev."
  exit 0
fi

if [ -n "${NEXT_BIN:-}" ]; then
  NEXT_CMD=(${NEXT_BIN})
elif [ -x "./node_modules/.bin/next" ]; then
  NEXT_CMD=(./node_modules/.bin/next)
else
  NEXT_CMD=(npx --yes next)
fi

echo "› Iniciando Next.js em modo dev…"
exec "${NEXT_CMD[@]}" dev
