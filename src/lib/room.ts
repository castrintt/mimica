import supabase from './supabase';
import type { Room, DeviceMode, RoomMode } from './types';

const CHARSET = 'ABCDEFGHJKMPTNRZYXWVBDSVZC';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    const ch = CHARSET.charAt(Math.floor(Math.random() * CHARSET.length));
    code += ch;
  }
  return code;
}

function ensurePlayerId(): string {
  if (typeof window === 'undefined') return crypto.randomUUID();
  let id = window.localStorage.getItem('playerId');
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem('playerId', id);
  }
  return id;
}

function createFreshPlayerId(): string {
  const id = crypto.randomUUID();
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('playerId', id);
  }
  return id;
}

export async function createRoom(
  hostName: string,
  avatarIndex: number,
  roomName?: string,
  options?: { device_mode?: DeviceMode; goal_score?: number; mode?: RoomMode; timer_duration_sec?: number },
): Promise<{ code: string; roomName: string } | null> {
  // 1. Generate a fresh playerId (uuid) and persist in localStorage so creating a new room
  // never collides with an existing row in players from a previous room.
  const playerId = createFreshPlayerId();
  const avatarStr = String(avatarIndex);

  // 2. Validate room name length (max 20 chars)
  const trimmedRoomName = roomName?.trim() || '';
  if (trimmedRoomName.length > 20) {
    throw new Error('Room name must be 20 characters or fewer');
  }

  // 3. Insert room with host_id = null (FK will be satisfied later)
  const generatedCode = generateRoomCode();
  const finalRoomName = trimmedRoomName || generatedCode;
  const timerDurationSec = options?.timer_duration_sec ?? 60;
  const goalScore = options?.goal_score ?? 15;
  const { error: roomError, data: roomData } = await supabase.from('rooms').insert({
    code: generatedCode,
    name: finalRoomName,
    host_id: null,
    mode: options?.mode ?? 'SOLO',
    phase: 'LOBBY',
    turn_order: [],
    current_turn_index: 0,
    current_card_id: 0,
    current_category: null,
    timer_duration_sec: timerDurationSec,
    timer_ends_at: timerDurationSec > 0 ? new Date(Date.now() + timerDurationSec * 1000).toISOString() : null,
    goal_score: goalScore,
    device_mode: options?.device_mode ?? 'multi',
    used_card_ids: [],
    created_at: new Date().toISOString(),
  }).select('code').single();

  if (roomError || !roomData) {
    console.error('Erro ao criar sala:', roomError);
    return null;
  }

  const roomCode = roomData.code;

  // 4. Insert player (host) with the stable playerId
  const { error: playerError } = await supabase.from('players').insert({
    id: playerId,
    room_code: roomData.code,
    name: hostName,
    avatar: avatarStr,
    team: null,
    score: 0,
    d20_roll: null,
    joined_at: new Date().toISOString(),
  });

  if (playerError) {
    console.error('Erro ao criar jogador:', playerError);
    return null;
  }

  // 5. Update room host_id to point to the player
  const { error: updateError } = await supabase.from('rooms').update({ host_id: playerId }).eq('code', roomData.code);
  if (updateError) {
    console.error('Erro ao atualizar host_id da sala:', updateError);
    return null;
  }

  return { code: roomData.code, roomName: finalRoomName };
}

export async function joinRoom(roomCode: string, playerName: string, avatarIndex: number) {
  const playerId = ensurePlayerId();

  const { error: roomError } = await supabase.from('rooms').select('*').eq('code', roomCode).single();
  if (roomError) {
    console.error('Sala não encontrada:', roomError);
    return null;
  }

  // Ensure player is stored in localStorage
  if (!window.localStorage.getItem('playerId')) {
    window.localStorage.setItem('playerId', playerId);
  }

  const { error: playerError } = await supabase.from('players').upsert({
    id: playerId,
    room_code: roomCode,
    name: playerName,
    avatar: String(avatarIndex),
    team: null,
    score: 0,
    d20_roll: null,
    joined_at: new Date().toISOString(),
  });

  if (playerError) {
    console.error('Erro ao entrar na sala:', playerError);
    return null;
  }

  return { code: roomCode, playerId: playerId };
}

export async function getRoom(roomCode: string) {
  const { data, error } = await supabase.from('rooms').select('*').eq('code', roomCode).single();
  if (error || !data) return null;
  return data as unknown as Room;
}

/**
 * Chama a RPC `claim_correct_guess(p_room_code, p_player_id, p_points)`
 * que atomicamente:
 *   - grava correct_guesser_id e phase=ROUND_RESULT na sala,
 *   - credita os pontos do vencedor (GREATEST(points, 0)),
 *   - retorna { won, winner_id }.
 */
export async function claimCorrectGuess(
  roomCode: string,
  playerId: string,
  points: number,
): Promise<{ won: boolean; winner_id: string | null }> {
  const { data, error } = await supabase.rpc('claim_correct_guess', {
    p_room_code: roomCode,
    p_player_id: playerId,
    p_points: points,
  });
  if (error) {
    throw new Error(error.message);
  }
  const result = (data ?? {}) as { won?: boolean; winner_id?: string | null };
  return {
    won: Boolean(result.won),
    winner_id: result.winner_id ?? null,
  };
}
