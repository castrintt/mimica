"use client";

import { motion } from "motion/react";

export interface ModalMimeCardProps {
  revealed: boolean;
  word: string | null | undefined;
  hint: string | null | undefined;
  category?: string;
  layoutId?: string;
}

export function ModalMimeCard({
  revealed,
  word,
  hint,
  category = "MÍMICA",
  layoutId = "modal-mime-card",
}: ModalMimeCardProps) {
  return (
    <motion.div
      layoutId={layoutId}
      initial={false}
      animate={{ rotateY: revealed ? 0 : 180 }}
      transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      style={{ transformStyle: "preserve-3d", perspective: 1200 }}
      className="w-[270px] sm:w-[300px] h-[390px] sm:h-[420px] relative"
    >
      {/* Verso (costas) */}
      <div
        style={{
          backfaceVisibility: "hidden",
          WebkitBackfaceVisibility: "hidden",
          transform: "rotateY(180deg)",
        }}
        className="absolute inset-0 w-full h-full rounded-2xl border-2 border-primary bg-gradient-to-br from-purple-600 via-purple-700 to-purple-800 text-white flex flex-col items-center justify-between p-6 overflow-hidden shadow-card"
      >
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute -top-4 -right-4 w-12 h-12 bg-white/10 rounded-full rotate-45" />
          <div className="absolute -bottom-4 -left-4 w-8 h-8 bg-white/10 rounded-full rotate-45" />
          <div className="absolute top-8 left-8 w-6 h-6 bg-white/10 rounded-full rotate-45" />
          <div className="absolute bottom-12 right-12 w-4 h-4 bg-white/10 rounded-full rotate-45" />
        </div>
        <div className="text-[10px] font-bold tracking-widest uppercase bg-white/10 px-2 py-1 rounded-md backdrop-blur-sm border border-white/10">
          MÍMICA
        </div>
        <div className="flex items-center gap-2 bg-white/15 px-3 py-1.5 rounded-full border border-white/20 backdrop-blur-sm">
          <span className="text-[10px] font-bold tracking-wider">MÍMICA</span>
          <span className="text-2xl">🎭</span>
        </div>
        <div className="absolute bottom-4 right-4 text-[10px] font-bold tracking-wider">
          {category}
        </div>
      </div>

      {/* Frente */}
      <div
        style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
        className="absolute inset-0 w-full h-full rounded-2xl border-2 border-primary bg-white text-on-surface flex flex-col items-center justify-between p-6 shadow-card"
      >
        {/* Índice topo-esquerdo (compacto) */}
        <div className="absolute top-3 left-3 flex items-center gap-1 text-primary">
          <span className="text-sm font-extrabold leading-none">{category[0]}</span>
          <span className="text-xs leading-none">🎭</span>
        </div>

        {/* Índice canto inferior direito (invertido 180deg, compacto) */}
        <div
          className="absolute bottom-3 right-3 flex items-center gap-1 text-primary"
          style={{ transform: "rotate(180deg)" }}
        >
          <span className="text-sm font-extrabold leading-none">{category[0]}</span>
          <span className="text-xs leading-none">🎭</span>
        </div>

        {/* Conteúdo central */}
        <div className="flex-1 w-full flex flex-col items-center justify-center gap-3 pt-6">
          <div className="text-sm font-bold text-primary uppercase tracking-wide text-center w-full">{category}</div>
          <div className="w-full px-2 text-2xl sm:text-3xl font-display font-extrabold text-center tracking-tight leading-tight whitespace-normal break-words text-balance">
            {word || '—'}
          </div>
          {hint && (
            <div className="w-full px-2 text-sm font-medium text-on-surface-muted text-center leading-relaxed whitespace-normal break-words">
              Dica: {hint}
            </div>
          )}
        </div>

        {/* Rodapé do app Mimica (centralizado com folga) */}
        <div className="w-full flex items-center justify-center text-[9px] font-mono text-on-surface-muted opacity-60 border-t border-t-primary/20 pt-3 pb-1">
          <span>MÍMICA</span>
        </div>
      </div>
    </motion.div>
  );
}
