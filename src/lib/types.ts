export type RoomCode = string;

export type RoomCategory = 'Pessoa' | 'Objeto' | 'Acao' | 'Lazer' | 'Dificil' | 'Livre' | 'Filme';

export type RoomMode = 'SOLO' | 'TEAMS';

export type DeviceMode = 'multi' | 'single';

export type CardDifficulty = 'facil' | 'media' | 'dificil';

export interface CardData {
  id: number;
  categoria: string;
  palavra: string;
  dica: string;
  difficulty: CardDifficulty;
  points: 1 | 2 | 3;
}

export type RoomPhase =
  | 'LOBBY'
  | 'ROLL_D20'
  | 'TURN_READY'
  | 'ROLL_CATEGORY'
  | 'MIME_ACTIVE'
  | 'ROUND_RESULT'
  | 'GAME_OVER';

export type PlayerTeam = 'A' | 'B' | null;

export type D20Stage = 'LEADERS' | 'ORDER';

export interface Room {
  code: RoomCode;
  name: string | null;
  host_id: string | null;
  correct_guesser_id: string | null;
  mode: RoomMode;
  phase: RoomPhase;
  turn_order: string[];
  current_turn_index: number;
  current_card_id: number;
  current_category: RoomCategory | null;
  category_roll_id?: string | null;
  category_roll_started_at?: string | null;
  timer_duration_sec: number;
  timer_ends_at: string | null;
  goal_score: number;
  device_mode: DeviceMode;
  team_a_leader_id?: string | null;
  team_b_leader_id?: string | null;
  first_team?: Exclude<PlayerTeam, null> | null;
  d20_stage?: D20Stage | null;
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

export type DiceRollPhase = 'idle' | 'rolling' | 'revealed';

export interface DiceRollState<T extends number | RoomCategory> {
  rollId: string | null;
  targetValue: T | null;
  startedAt: number | null;
  phase: DiceRollPhase;
  rolledBy: string | null;
}

export interface CategoryRollEvent {
  kind: 'category';
  rollId: string;
  targetValue: RoomCategory;
  startedAt: number;   // epoch ms
  rolledBy: string;    // player.id
}

export const D6_ROLL_DURATION_MS = 1400;
export const D20_ROLL_DURATION_MS = 1700;
export const DICE_STALE_GRACE_MS = 1000;