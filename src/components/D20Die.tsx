'use client';

import dynamic from 'next/dynamic';
import type { DiceRollPhase } from '@/lib/types';

const ThreeDiceCanvas = dynamic(
  () => import('./ThreeDiceCanvas').then((m) => m.ThreeDiceCanvas),
  { ssr: false },
);

export interface D20DieProps {
  rollId?: string | null;
  startedAt?: number | null;
  phase: DiceRollPhase;
  value: number | null;
  onAnimationComplete?: (rollId: string, targetValue: number) => void;
  layoutId?: string;
}

/**
 * Real 3D icosahedron d20 die powered by Three.js + cannon-es physics.
 */
export function D20Die({
  rollId = null,
  startedAt = null,
  phase,
  value,
  onAnimationComplete,
}: D20DieProps) {
  let ariaLabel = 'Dado d20 pronto para rolar';
  if (phase === 'rolling') {
    ariaLabel = 'Dado d20 girando...';
  } else if (phase === 'revealed' && value != null) {
    ariaLabel = `Resultado do d20: ${value}`;
  }

  return (
    <div
      className="relative flex items-center justify-center w-48 h-48 rounded-full bg-cat-dificil-tint select-none"
      role="img"
      aria-label={ariaLabel}
    >
      <ThreeDiceCanvas
        kind="d20"
        rollId={rollId}
        startedAt={startedAt}
        phase={phase}
        value={value}
        size={184}
        onAnimationComplete={
          onAnimationComplete
            ? (id, target) => onAnimationComplete(id, target as number)
            : undefined
        }
      />
    </div>
  );
}
