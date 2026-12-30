"use client";

import { motion } from "motion/react";

interface MimeCardProps {
  revealed: boolean;
  label?: string;
  word?: string;
  hint?: string | null;
  hiddenText?: string;
  layoutId?: string;
}

export function MimeCard({
  revealed,
  label = "Carta secreta",
  word,
  hint,
  hiddenText = "Carta secreta",
  layoutId = "mime-card",
}: MimeCardProps) {
  return (
    <motion.div
      layoutId={layoutId}
      initial={false}
      animate={{ rotateY: revealed ? 0 : 180 }}
      transition={{ duration: 0.36, ease: [0.2, 0.8, 0.2, 1] }}
      style={{ transformStyle: "preserve-3d", perspective: 1000 }}
      className="w-full"
    >
      {revealed ? (
        <div
          style={{ backfaceVisibility: "hidden" }}
          className="rounded-card border-2 border-primary bg-surface p-6 text-center space-y-2 shadow-sm"
        >
          <div className="text-xs uppercase tracking-wider font-bold text-primary">
            {label}
          </div>
          <div className="w-full px-2 text-2xl sm:text-3xl font-display font-extrabold text-center leading-tight whitespace-normal break-words text-balance">
            {word || "—"}
          </div>
          {hint && (
            <div className="w-full px-2 text-sm text-on-surface-muted text-center whitespace-normal break-words">
              Dica: {hint}
            </div>
          )}
        </div>
      ) : (
        <div
          style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          className="rounded-card border-2 border-dashed outline-strong bg-surface-container p-6 text-center space-y-2"
        >
          <div className="text-4xl select-none" aria-hidden="true">?</div>
          <div className="text-sm font-semibold text-on-surface-muted">
            {hiddenText}
          </div>
        </div>
      )}
    </motion.div>
  );
}
