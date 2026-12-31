'use client';

import { motion } from 'motion/react';
import type { RoomCategory } from '@/lib/types';

export const CATEGORY_FACES: RoomCategory[] = [
  'Pessoa',
  'Objeto',
  'Acao',
  'Lazer',
  'Dificil',
  'Livre',
];

export const CATEGORY_LETTERS: Record<RoomCategory, string> = {
  Pessoa: 'P',
  Objeto: 'O',
  Acao: 'A',
  Lazer: 'L',
  Dificil: 'D',
  Livre: '*',
};

export const CATEGORY_COLORS: Record<RoomCategory, string> = {
  Pessoa: '#FF5A5F',
  Objeto: '#3B82F6',
  Acao: '#10B981',
  Lazer: '#F59E0B',
  Dificil: '#8B5CF6',
  Livre: '#6366F1',
};

export const CATEGORY_LABELS: Record<RoomCategory, string> = {
  Pessoa: 'Pessoa',
  Objeto: 'Objeto',
  Acao: 'Ação',
  Lazer: 'Lazer',
  Dificil: 'Difícil',
  Livre: 'Livre',
};

interface CategoryDiceProps {
  isRolling?: boolean;
  currentCategory?: RoomCategory | null;
  layoutId?: string;
}

/**
 * Animated category dice (motion spring/flip physics) with the 6 faces:
 * Pessoa, Objeto, Ação, Lazer, Difícil, Livre.
 */
export function CategoryDice({
  isRolling = false,
  currentCategory,
  layoutId = 'category-dice',
}: CategoryDiceProps) {
  return (
    <motion.div
      layoutId={layoutId}
      className="w-24 h-24 rounded-full flex items-center justify-center bg-white shadow-sm"
      animate={{ rotate: isRolling ? 720 : 0, scale: isRolling ? 1.25 : 1 }}
      transition={{ type: 'spring', stiffness: 120, damping: 20 }}
      whileHover={{ rotate: 90 }}
    >
      {currentCategory ? (
        <span
          className="rounded-full px-4 py-2 font-bold"
          style={{ backgroundColor: CATEGORY_COLORS[currentCategory], color: '#fff' }}
        >
          {CATEGORY_LETTERS[currentCategory]}
        </span>
      ) : (
        <span className="text-on-surface-muted">?</span>
      )}
    </motion.div>
  );
}
