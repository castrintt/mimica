import type { RoomPhase } from './types';

export enum GamePhase {
  LOBBY = 'LOBBY',
  ROLL_D20 = 'ROLL_D20',
  TURN_READY = 'TURN_READY',
  ROLL_CATEGORY = 'ROLL_CATEGORY',
  MIME_ACTIVE = 'MIME_ACTIVE',
  ROUND_RESULT = 'ROUND_RESULT',
  GAME_OVER = 'GAME_OVER',
}

export const PHASE_ORDER: Record<GamePhase, number> = {
  [GamePhase.LOBBY]: 0,
  [GamePhase.ROLL_D20]: 1,
  [GamePhase.TURN_READY]: 2,
  [GamePhase.ROLL_CATEGORY]: 3,
  [GamePhase.MIME_ACTIVE]: 4,
  [GamePhase.ROUND_RESULT]: 5,
  [GamePhase.GAME_OVER]: 6,
};

export function isNextPhase(current: GamePhase, target: GamePhase): boolean {
  return PHASE_ORDER[target] > PHASE_ORDER[current];
}

export function isValidTransition(from: GamePhase, to: GamePhase): boolean {
  return isNextPhase(from, to);
}

// Simple state machine helpers
export async function advancePhase(
  currentPhase: GamePhase,
  action: string,
): Promise<void> {
  // In a full implementation this would update room.phase based on action.
  if (!isValidTransition(currentPhase, GamePhase.LOBBY)) {
    console.log(`Não há transição de ${currentPhase} para ${action}`);
  }
}
