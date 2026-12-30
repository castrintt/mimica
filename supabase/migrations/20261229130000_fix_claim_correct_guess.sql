-- ============================================================
-- T-36: Fix RPC claim_correct_guess - columns id vs code
--
-- The 'rooms' table uses 'code' as PK (not 'id'). The previous migration
-- had 'returning id' which caused "column id does not exist".
-- This migration corrects the RETURNING clause and re-applies the function.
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

-- Atualiza o cache do PostgREST para expor a nova função imediatamente.
notify pgrst, 'reload schema';

-- Concede execução da RPC para clientes anon e autenticados.
grant execute on function public.claim_correct_guess(text, uuid, int) to anon, authenticated;
