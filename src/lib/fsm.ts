import type { Player } from './types';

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

// Enhanced transition validator
export function isValidTransition(current: GamePhase, target: GamePhase): boolean {
  // Always allow forward transitions
  if (PHASE_ORDER[target] > PHASE_ORDER[current]) return true;
  
  // Allow round loop: ROUND_RESULT -> TURN_READY
  if (current === GamePhase.ROUND_RESULT && target === GamePhase.TURN_READY) return true;
  
  // Allow GAME_OVER -> LOBBY reset
  if (current === GamePhase.GAME_OVER && target === GamePhase.LOBBY) return true;
  
  return false;
}

// activePlayerId selector
export function getActivePlayerId(turn_order: string[], current_turn_index: number): string | null {
  if (!turn_order || current_turn_index < 0 || current_turn_index >= turn_order.length) return null;
  return turn_order[current_turn_index];
}

// deterministic tie-breaker sorting for d20_roll
// descending d20_roll, tie-break by joined_at ascending / player id
export function sortD20Results(players: Player[]): Player[] {
  return [...players].sort((a, b) => {
    const ra = a.d20_roll ?? -1;
    const rb = b.d20_roll ?? -1;
    if (rb !== ra) return rb - ra; // descending roll value
    // tie-break by joined_at ascending
    const ja = new Date(a.joined_at).getTime();
    const jb = new Date(b.joined_at).getTime();
    if (jb !== ja) return ja - jb;
    // final tie-break by player id
    return String(a.id).localeCompare(String(b.id));
  });
}

// resolve turn order from players, handling ties via auto-re-roll
export function resolveD20Order(
  players: Player[], 
  maxReRollAttempts: number = 5
): { turnOrder: string[]; reRollIds: string[]; resolved: boolean; resolvedPlayers: Player[] } {
  let attempts = 0;
  let currentPlayers = [...players];
  
  while (attempts < maxReRollAttempts) {
    const withRolls = currentPlayers.filter(p => p.d20_roll != null);
    const withoutRolls = currentPlayers.filter(p => p.d20_roll == null);
    
    // If anyone hasn't rolled, can't resolve yet
    if (withoutRolls.length > 0) {
      return { turnOrder: [], reRollIds: withoutRolls.map(p => p.id), resolved: false, resolvedPlayers: [] };
    }
    
    const sorted = sortD20Results(currentPlayers);
    const topRoll = sorted[0].d20_roll!;
    const tied = sorted.filter(p => p.d20_roll === topRoll);
    
    if (tied.length === 1) {
      // No tie — resolved
      return { turnOrder: sorted.map(p => p.id), reRollIds: [], resolved: true, resolvedPlayers: currentPlayers };
    }
    
    // Tie at top — re-roll tied players
    attempts++;
    const reRollIds = tied.map(p => p.id);
    // Generate new random rolls for tied players
    currentPlayers = currentPlayers.map(p =>
      reRollIds.includes(p.id) 
        ? { ...p, d20_roll: Math.floor(Math.random() * 20) + 1 }
        : p
    );
  }
  
  // Fallback after max attempts — use deterministic sort
  const sorted = sortD20Results(currentPlayers);
  return { turnOrder: sorted.map(p => p.id), reRollIds: [], resolved: true, resolvedPlayers: sorted };
}

// TEAMS mode (stage 1): compare team leaders' d20_roll, re-rolling on tie until resolved
export function resolveLeadersWinner(
  leaderA: Player,
  leaderB: Player
): { winnerTeam: 'A' | 'B'; tied: boolean; rolls: Record<string, number> } {
  let rollA = leaderA.d20_roll ?? Math.floor(Math.random() * 20) + 1;
  let rollB = leaderB.d20_roll ?? Math.floor(Math.random() * 20) + 1;
  let tied = false;

  while (rollA === rollB) {
    tied = true;
    rollA = Math.floor(Math.random() * 20) + 1;
    rollB = Math.floor(Math.random() * 20) + 1;
  }

  return {
    winnerTeam: rollA > rollB ? 'A' : 'B',
    tied,
    rolls: {
      [leaderA.id]: rollA,
      [leaderB.id]: rollB,
    },
  };
}

// TEAMS mode (stage 2): sort each team internally via resolveD20Order, then interleave starting with firstTeam
export function resolveTeamTurnOrder(
  players: Player[],
  firstTeam: 'A' | 'B'
): { order: string[]; updatedRolls: Record<string, number> } {
  const teamA = players.filter(p => p.team === 'A');
  const teamB = players.filter(p => p.team === 'B');

  const resA = teamA.length > 0 ? resolveD20Order(teamA) : { turnOrder: [], resolvedPlayers: [] };
  const resB = teamB.length > 0 ? resolveD20Order(teamB) : { turnOrder: [], resolvedPlayers: [] };

  const originalRolls = new Map<string, number | null>(
    players.map(p => [p.id, p.d20_roll])
  );
  const updatedRolls: Record<string, number> = {};

  for (const p of [...resA.resolvedPlayers, ...resB.resolvedPlayers]) {
    if (p.d20_roll != null && p.d20_roll !== originalRolls.get(p.id)) {
      updatedRolls[p.id] = p.d20_roll;
    }
  }

  const firstOrder = firstTeam === 'A' ? resA.turnOrder : resB.turnOrder;
  const secondOrder = firstTeam === 'A' ? resB.turnOrder : resA.turnOrder;

  const order: string[] = [];
  const maxLen = Math.max(firstOrder.length, secondOrder.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < firstOrder.length) order.push(firstOrder[i]);
    if (i < secondOrder.length) order.push(secondOrder[i]);
  }

  return { order, updatedRolls };
}