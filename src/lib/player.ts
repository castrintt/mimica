import supabase from './supabase';
import { joinRoom } from './room';
import type { Player, Room } from './types';

let currentRoomCode: string | null = null;

export function getPlayerId(): string {
  let id = localStorage.getItem('playerId');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('playerId', id);
  }
  return id;
}

export async function upsertPlayer(roomCode: string, name: string, avatarIndex: number) {
  const id = await getPlayerId();

  // Upsert into Supabase players table by room_code and name (or id)
  const { error: supabaseError } = await supabase.from('players').upsert({
    id: id,
    room_code: roomCode,
    name,
    avatar: String(avatarIndex),
    team: null,
    score: 0,
    d20_roll: null,
    joined_at: new Date().toISOString(),
  });

  if (supabaseError) {
    console.error('Erro ao sincronizar jogador:', supabaseError);
  }
  return id;
}

export async function joinRoomAndSync(roomCode: string, playerName: string, avatarIndex: number) {
  const playerId = await getPlayerId();
  const result = await joinRoom(roomCode, playerName, avatarIndex);

  if (!result) return null;

  const syncedId = await upsertPlayer(result.code, playerName, avatarIndex);
  return { code: result.code, playerId: syncedId };
}