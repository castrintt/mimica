'use client';

import { motion } from 'motion/react';

interface D20DieProps {
  /** Rolled value (1-20), or null while waiting. */
  value: number | null;
  /** True while the roll animation plays. */
  isRolling?: boolean;
  /** Preserved across renders for shared-layout transitions. */
  layoutId?: string;
}

/**
 * Animated d20 die using motion spring physics (stiffness 150, damping 20).
 */
export function D20Die({ value, isRolling = false, layoutId = 'd20-die' }: D20DieProps) {
  return (
    <motion.div
      layoutId={layoutId}
      className="w-24 h-24 rounded-card bg-surface-elevated border-2 border-outline-strong shadow-card flex flex-col items-center justify-center select-none"
      animate={{ rotate: isRolling ? 360 : 0, scale: isRolling ? 1.15 : 1 }}
      transition={{ type: 'spring', stiffness: 150, damping: 20 }}
    >
      <span className="text-3xl font-mono font-bold text-on-surface leading-none">
        {value ?? '?'}
      </span>
      <span className="text-[10px] uppercase tracking-widest text-on-surface-muted mt-1">d20</span>
    </motion.div>
  );
}
