"use client";

import { useSoundEngine } from "@/lib/use-sound-engine";

export function SoundToggle() {
  const { muted, toggleMute, unlock } = useSoundEngine();

  return (
    <button
      type="button"
      onClick={() => {
        unlock();
        toggleMute();
      }}
      aria-label={muted ? "Ativar som" : "Silenciar som"}
      aria-pressed={muted}
      className="state-change inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-elevated text-on-surface border-2 border-outline border-b-4 border-b-outline-strong hover:bg-surface-container active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-transform duration-100 ease-out"
    >
      {muted ? (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5L6 9H2v6h4l5 4V5z" />
          <line x1="23" y1="9" x2="17" y2="15" />
          <line x1="17" y1="9" x2="23" y2="15" />
        </svg>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5L6 9H2v6h4l5 4V5z" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </svg>
      )}
    </button>
  );
}
