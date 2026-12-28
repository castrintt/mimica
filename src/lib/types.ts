export type RoomCode = string;

export type RoomCategory = 'Pessoa' | 'Objeto' | 'Acao' | 'Lazer' | 'Dificil' | 'Livre';

export type RoomMode = 'SOLO' | 'TEAMS';

export type RoomPhase =
  | 'LOBBY'
  | 'ROLL_D20'
  | 'TURN_READY'
  | 'ROLL_CATEGORY'
  | 'MIME_ACTIVE'
  | 'ROUND_RESULT'
  | 'GAME_OVER';

export type PlayerTeam = 'A' | 'B' | null;

export interface Room {
  code: RoomCode;
  name: string | null;
  host_id: string | null;
  mode: RoomMode;
  phase: RoomPhase;
  turn_order: string[];
  current_turn_index: number;
  current_card_id: number;
  current_category: RoomCategory | null;
  timer_duration_sec: number;
  timer_ends_at: string | null;
  used_card_ids: number[];
  created_at: string;
}

export interface Player {
  id: string;
  room_code: RoomCode;
  name: string;
  avatar: string; // "0".."15" (schema text index)
  team: PlayerTeam;
  score: number;
  d20_roll: number | null;
  joined_at: string;
}

export interface LobbyRoom {
  code: string;
  name: string | null;
  phase: RoomPhase;
  mode: RoomMode;
  host_id: string | null;
  players: Player[];
}