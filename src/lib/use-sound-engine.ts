"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MUTE_KEY = "mimica:muted";
const MASTER_GAIN = 0.5;

export interface SoundEngine {
  muted: boolean;
  unlocked: boolean;
  toggleMute: () => void;
  unlock: () => void;
  playDiceChirp: () => void;
  playCardPop: () => void;
  playScoreDing: () => void;
}

export function useSoundEngine(): SoundEngine {
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const [muted, setMuted] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MUTE_KEY);
      if (saved === "true") setMuted(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  const ensureContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    if (!ctxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = muted ? 0 : MASTER_GAIN;
      gain.connect(ctx.destination);
      ctxRef.current = ctx;
      gainRef.current = gain;
    }
    return ctxRef.current;
  }, [muted]);

  useEffect(() => {
    if (gainRef.current && ctxRef.current) {
      gainRef.current.gain.setValueAtTime(
        muted ? 0 : MASTER_GAIN,
        ctxRef.current.currentTime
      );
    }
  }, [muted]);

  const unlock = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().then(() => setUnlocked(true)).catch(() => {});
    } else {
      setUnlocked(true);
    }
  }, [ensureContext]);

  useEffect(() => {
    const onGesture = () => unlock();
    window.addEventListener("pointerdown", onGesture, { once: true, passive: true });
    window.addEventListener("keydown", onGesture, { once: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [unlock]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MUTE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const playDiceChirp = useCallback(() => {
    if (muted) return;
    const ctx = ensureContext();
    if (!ctx || !gainRef.current) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.2);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.8, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(env);
    env.connect(gainRef.current);
    osc.start(now);
    osc.stop(now + 0.21);
  }, [muted, ensureContext]);

  const playCardPop = useCallback(() => {
    if (muted) return;
    const ctx = ensureContext();
    if (!ctx || !gainRef.current) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.08);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.7, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(env);
    env.connect(gainRef.current);
    osc.start(now);
    osc.stop(now + 0.1);
  }, [muted, ensureContext]);

  const playScoreDing = useCallback(() => {
    if (muted) return;
    const ctx = ensureContext();
    if (!ctx || !gainRef.current) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523, now);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.9, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(env);
    env.connect(gainRef.current);
    osc.start(now);
    osc.stop(now + 0.21);
  }, [muted, ensureContext]);

  return {
    muted,
    unlocked,
    toggleMute,
    unlock,
    playDiceChirp,
    playCardPop,
    playScoreDing,
  };
}
