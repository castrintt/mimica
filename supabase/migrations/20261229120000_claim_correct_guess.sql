-- ============================================================
-- T-34: Concorrência atômica no palpite certo via RPC
--
-- claim_correct_guess grava o acertador de forma atômica:
-- 1. Só atualiza a sala se ela estiver em MIME_ACTIVE e ainda
--    sem acertador (condição na própria UPDATE).
-- 2. Se a UPDATE afetou 1 linha, credita pontos do vencedor no
--    mesmo bloco (mesma transação da função).
-- 3. Retorna { won, winner_id } para o cliente decidir o feedback.
-- ============================================================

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
  -- 1. Reivindicação atômica: apenas se a sala está na fase ativa
  --    e ainda não tem acertador registrado.
  with claim as (
    update public.rooms
       set correct_guesser_id = p_player_id,
           phase = 'ROUND_RESULT'
     where code = p_room_code
       and phase = 'MIME_ACTIVE'
       and correct_guesser_id is null
    returning id
  )
  select count(*) into v_rows from claim;
  v_won := v_rows = 1;

  -- 2. Se este cliente venceu, credita os pontos do vencedor
  --    dentro da mesma transação da função.
  if v_won then
    update public.players
       set score = score + GREATEST(p_points, 0)
     where id = p_player_id;
  end if;

  -- 3. Retorna quem venceu: p_player_id se foi este cliente,
  --    caso contrário o correct_guesser_id já existente na sala
  --    (pode ser null se a sala não estava em MIME_ACTIVE).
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

-- Atualiza o cache do PostgREST para expor a nova função imediatamente.
notify pgrst, 'reload schema';

-- Concede execução da RPC para clientes anon e autenticados.
grant execute on function public.claim_correct_guess(text, uuid, int) to anon, authenticated;
