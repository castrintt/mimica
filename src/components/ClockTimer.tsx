import React, { useEffect, useState } from 'react';

type ClockTimerProps = {
  /** remaining time in milliseconds */
  remainingMs: number;
  /** total duration in milliseconds */
  durationMs: number;
  /** diameter of the timer (default ~116 px) */
  size?: number;
};

export const ClockTimer: React.FC<ClockTimerProps> = ({ remainingMs, durationMs, size = 116 }) => {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Color by seconds remaining (normal = system primary purple #7C3AED)
  const secondsLeft = Math.ceil(remainingMs / 1000);
  let color = '#7C3AED'; // >10s
  if (secondsLeft > 10) {
    color = '#7C3AED';
  } else if (secondsLeft > 5) {
    color = '#f59e0b'; // amarelo (5s-10s)
  } else {
    color = '#ef4444'; // vermelho (≤5s)
  }

  // Light shake only for critical (≤5s) and when motion is allowed
  const isCritical = !reducedMotion && secondsLeft <= 5;

  const maxStrokeWidth = 8; // progress arc (strokeWidth=8)
  const margin = maxStrokeWidth / 2 + 4; // safe gap
  const radius = size / 2 - margin - maxStrokeWidth / 2; // outer stroke stays inside with margin
  const center = size / 2; // true center of the viewBox
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / durationMs));
  const dashOffset = circumference * (1 - progress);
  const dashArray = `${circumference} ${circumference}`;

  const ticks = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6; // 30-degree steps
    return {
      x1: center + Math.cos(angle) * (radius - 8),
      y1: center + Math.sin(angle) * (radius - 8),
      x2: center + Math.cos(angle) * (radius - 4),
      y2: center + Math.sin(angle) * (radius - 4),
    };
  });

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${isCritical ? 'clock-timer-shake' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${secondsLeft}s`}
        className="block"
        style={{ overflow: 'visible' }}
      >
        {/* Outer circular border (thin track) */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={2}
        />

        {/* Tick marks */}
        <g stroke={color} strokeWidth={1}>
          {ticks.map((t, i) => (
            <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} />
          ))}
        </g>

        {/* Progress arc – starts at 12 o'clock (top), fills clockwise */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={dashArray}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </svg>

      {/* Number only: secondsLeft (no 's' suffix) */}
      <span
        className="pointer-events-none absolute inset-0 m-0 flex items-center justify-center p-0 font-bold leading-none tabular-nums"
        style={{
          color,
          fontSize: Math.round(size * 0.3),
          fontFamily: 'monospace',
          lineHeight: 1,
        }}
      >
        {secondsLeft}
      </span>
    </div>
  );
};