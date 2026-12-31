'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

const COLORS = ['#7C3AED', '#EC4899', '#F59E0B', '#10B981', '#06B6D4', '#FF5A5F'];

interface ConfettiPiece {
  id: number;
  x: number;
  dx: number;
  dy: number;
  rot: number;
  color: string;
  size: number;
}

export function ConfettiBurst({ trigger, points }: { trigger: number; points?: number }) {
  const prefersReducedMotion = useReducedMotion();
  const [pieces, setPieces] = useState<ConfettiPiece[]>([]);
  const [showBadge, setShowBadge] = useState(false);

  useEffect(() => {
    if (!trigger) return;
    setShowBadge(true);
    if (!prefersReducedMotion) {
      const next: ConfettiPiece[] = Array.from({ length: 24 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.3;
        const speed = 70 + Math.random() * 110;
        return {
          id: i,
          x: 50,
          dx: Math.cos(angle) * speed,
          dy: Math.sin(angle) * speed - 40,
          rot: (Math.random() - 0.5) * 720,
          color: COLORS[i % COLORS.length],
          size: 7 + Math.random() * 5,
        };
      });
      setPieces(next);
    }
    const timer = window.setTimeout(() => {
      setPieces([]);
      setShowBadge(false);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [trigger, prefersReducedMotion]);

  if (!showBadge && pieces.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden" aria-hidden="true">
      {pieces.map((p) => (
        <motion.span
          key={`${trigger}-${p.id}`}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }}
          animate={{ x: p.dx, y: p.dy + 120, opacity: 0, rotate: p.rot, scale: 0.6 }}
          transition={{ duration: 0.95, ease: 'easeOut' }}
          style={{
            position: 'absolute',
            width: p.size,
            height: p.size * 0.7,
            backgroundColor: p.color,
            borderRadius: 2,
          }}
        />
      ))}
      {showBadge && points != null && (
        <motion.div
          initial={{ y: 10, opacity: 0, scale: 0.7 }}
          animate={{ y: -60, opacity: 1, scale: 1.15 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.85, ease: 'easeOut' }}
          className="font-headline font-extrabold text-3xl text-primary drop-shadow-md bg-white/95 border-2 border-primary rounded-full px-5 py-2"
        >
          +{points} {points === 1 ? 'pt' : 'pts'}!
        </motion.div>
      )}
    </div>
  );
}
