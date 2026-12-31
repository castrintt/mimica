'use client';

import { useEffect, useState } from 'react';

interface LoadingOverlayProps {
  show: boolean;
  label?: string;
}

export default function LoadingOverlay({ show, label }: LoadingOverlayProps) {
  const [isReducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
  }, []);

  if (!show) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/20 backdrop-blur-sm flex items-center justify-center"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="relative">
        <div
          className={isReducedMotion ? "w-12 h-12 border-4 border-primary border-t-transparent rounded-full" : "w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"}
          aria-hidden="true"
          style={isReducedMotion ? { animation: "none" } : undefined}
        />
        <span className="sr-only">{label || 'Carregando...'}</span>
      </div>
    </div>
  );
}