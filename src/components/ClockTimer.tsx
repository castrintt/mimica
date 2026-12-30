import React, { useEffect, useState } from 'react';

type ClockTimerProps = {
  /** remaining time in milliseconds */
  remainingMs: number;
  /** total duration in milliseconds */
  durationMs: number;
  /** diameter of the timer (default ~88 px, works well on mobile) */
  size?: number;
};

export const ClockTimer: React.FC<ClockTimerProps> = ({ remainingMs, durationMs, size = 88 }) => {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const radius = size / 2;
  const circumference = 2 * Math.PI * radius;
  // Arc fills clockwise as time passes: progress = 1 - remaining/total
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / durationMs));
  const dashOffset = circumference * (1 - progress);
  const dashArray = `${circumference} ${circumference}`;

  // Color by seconds remaining
  const secondsLeft = Math.ceil(remainingMs / 1000);
  let color = '#6366f1'; // normal (primary purple)
  if (secondsLeft > 10) {
    color = '#10b981'; // verde/esmeralda (>10s)
  } else if (secondsLeft > 5) {
    color = '#f59e0b'; // amarelo/âmbar (5s-10s)
  } else {
    color = '#ef4444'; // vermelho (≤5s)
  }

  // Light pulse only for critical (≤5s) and when motion is allowed
  const pulse = !reducedMotion && remainingMs <= 5000;

  const [pulseScale, setPulseScale] = useState<number | null>(null);
  useEffect(() => {
    if (!pulse) {
      setPulseScale(null);
      return;
    }
    setPulseScale(1);
    const id = setInterval(() => {
      setPulseScale((s) => (s === null ? 1 : (s === 1 ? 1.1 : 1)));
    }, 1500);
    return () => clearInterval(id);
  }, [pulse]);

  const ticks = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6; // 30-degree steps
    return {
      x1: radius + Math.cos(angle) * (radius - 8),
      y1: radius + Math.sin(angle) * (radius - 8),
      x2: radius + Math.cos(angle) * (radius - 4),
      y2: radius + Math.sin(angle) * (radius - 4),
    };
  });

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${Math.ceil(remainingMs / 1000)}s`}
      className={pulse ? 'clock-timer-shake' : undefined}
    >
      {/* Outer circular border */}
      <circle
        cx={radius}
        cy={radius}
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

      {/* Progress arc – fills clockwise as time passes */}
      <circle
        cx={radius}
        cy={radius}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray={dashArray}
        strokeDashoffset={dashOffset}
      />

      {/* Central numeric display: "XXs" with tabular-nums */}
      <text
        x={radius}
        y={radius + radius / 2 - 4}
        textAnchor="middle"
        fontSize={Math.round(size / 4)}
        fontFamily="monospace"
        fill={color}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {Math.ceil(remainingMs / 1000)}s
      </text>
    </svg>
  );
};
