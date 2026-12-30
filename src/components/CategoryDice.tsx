'use client';

import dynamic from 'next/dynamic';
import type { DiceRollPhase, RoomCategory } from '@/lib/types';

const ThreeDiceCanvas = dynamic(
  () => import('./ThreeDiceCanvas').then((m) => m.ThreeDiceCanvas),
  { ssr: false },
);

export const CATEGORY_FACES: RoomCategory[] = [
  'Pessoa',
  'Objeto',
  'Acao',
  'Lazer',
  'Dificil',
  'Filme',
  'Livre',
];

export const CATEGORY_LETTERS: Record<RoomCategory, string> = {
  Pessoa: 'P',
  Objeto: 'O',
  Acao: 'A',
  Lazer: 'L',
  Dificil: 'D',
  Filme: 'F',
  Livre: 'V',
};

export const CATEGORY_COLORS: Record<RoomCategory, string> = {
  Pessoa: '#FF5A5F',
  Objeto: '#3B82F6',
  Acao: '#10B981',
  Lazer: '#F59E0B',
  Dificil: '#EC4899',
  Filme: '#06B6D4',
  Livre: '#8B5CF6',
};

export const CATEGORY_LABELS: Record<RoomCategory, string> = {
  Pessoa: 'Pessoa',
  Objeto: 'Objeto',
  Acao: 'Ação',
  Lazer: 'Lazer',
  Dificil: 'Difícil',
  Filme: 'Filme',
  Livre: 'Livre',
};

export interface CategoryDiceProps {
  rollId?: string | null;
  startedAt?: number | null;
  phase: DiceRollPhase;
  currentCategory?: RoomCategory | null;
  onAnimationComplete?: (rollId: string, targetValue: RoomCategory) => void;
  layoutId?: string;
}

/**
 * Real 3D 6-sided category cube powered by Three.js + cannon-es physics.
 */
export function CategoryDice({
  rollId = null,
  startedAt = null,
  phase,
  currentCategory = null,
  onAnimationComplete,
}: CategoryDiceProps) {
  let ariaLabel = 'Dado de categoria pronto para rolar';
  if (phase === 'rolling') {
    ariaLabel = 'Dado de categoria girando...';
  } else if (phase === 'revealed' && currentCategory) {
    ariaLabel = `Categoria: ${CATEGORY_LABELS[currentCategory]}`;
  }

  return (
    <div
      className="flex items-center justify-center w-48 h-48 select-none"
      role="img"
      aria-label={ariaLabel}
    >
      <ThreeDiceCanvas
        kind="category"
        rollId={rollId}
        startedAt={startedAt}
        phase={phase}
        category={currentCategory}
        size={184}
        onAnimationComplete={
          onAnimationComplete
            ? (id, target) => onAnimationComplete(id, target as RoomCategory)
            : undefined
        }
      />
    </div>
  );
}
