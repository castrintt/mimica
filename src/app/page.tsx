'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createRoom, joinRoom } from '@/lib/room';
import { AvatarPicker } from '@/components/AvatarPicker';
import { QRCodeSVG } from 'qrcode.react';
import LoadingOverlay from '@/components/LoadingOverlay';

type Step = 'home' | 'create' | 'join' | 'created';

export default function Home() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('home');

  // create step fields
  const [roomName, setRoomName] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [avatarIndex, setAvatarIndex] = useState(0);
  const [deviceMode, setDeviceMode] = useState<'multi' | 'single'>('multi');
  const [mode, setMode] = useState<'SOLO' | 'TEAMS'>('SOLO');
  const [timerDurationSec, setTimerDurationSec] = useState<60 | 90 | 0>(60);
  const [goalScore, setGoalScore] = useState<15 | 30 | 45 | 60 | 0>(15);

  // When switching to single device, auto-select SOLO mode
  useEffect(() => {
    if (deviceMode === 'single') {
      setMode('SOLO');
    }
  }, [deviceMode]);

  // join step
  const [joinCode, setJoinCode] = useState('');
  const [lockedJoinCode, setLockedJoinCode] = useState(false);
  const [joinName, setJoinName] = useState('');
  const [joinAvatarIndex, setJoinAvatarIndex] = useState(0);

  // created step
  const [createdCode, setCreatedCode] = useState('');

  // toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // overlay de carregamento para ações do usuário
  const [actionCount, setActionCount] = useState(0);
  const [actionLabel, setActionLabel] = useState<string>('');

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2500);
  }, []);

  const resetToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const resetCreateForm = useCallback(() => {
    setRoomName('');
    setPlayerName('');
    setAvatarIndex(0);
    setDeviceMode('multi');
    setMode('SOLO');
    setTimerDurationSec(60);
    setGoalScore(15);
    resetToast();
  }, [resetToast]);

  const resetJoinForm = useCallback(() => {
    setJoinCode('');
    setJoinName('');
    setJoinAvatarIndex(0);
    resetToast();
  }, [resetToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // T-43: detect ?join=CODE in window.location.search and jump directly to join step with locked code
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchParams = new URLSearchParams(window.location.search);
    const joinParam = searchParams.get('join');
    if (!joinParam) return;
    const normalized = joinParam.trim().toUpperCase().slice(0, 4);
    if (!normalized) return;
    setJoinCode(normalized);
    setLockedJoinCode(true);
    setStep('join');
  }, []);

  if (step === 'home') {
    return (
      <div className="surface-enter flex-1 flex flex-col justify-between gap-gutter-lg py-gutter-sm">
        <LoadingOverlay show={actionCount > 0} label={actionLabel} />
        <div className="flex-1 flex flex-col justify-center gap-gutter-lg">
          {/* Playful Brand Logo */}
          <div className="flex flex-col items-center text-center gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs" aria-hidden="true">
              <span className="w-4 h-4 rounded-full bg-cat-pessoa inline-block" />
              <span className="w-4 h-4 rounded-sm bg-cat-objeto inline-block rotate-12" />
              <span className="w-4 h-4 rounded-full bg-cat-acao inline-block" />
              <span className="w-4 h-4 rounded-sm bg-cat-lazer inline-block -rotate-12" />
              <span className="w-4 h-4 rounded-full bg-cat-dificil inline-block" />
            </div>
            <h1 className="text-2xl font-display flex justify-center">
              <img
                src="/mimica-logo.png"
                alt="Mímica!"
                className="logo-playful h-40 sm:h-44 w-auto object-contain drop-shadow-sm"
              />
            </h1>
            <p className="font-body text-body-md text-on-surface-muted text-pretty max-w-xs">
              O clássico jogo de gestos sincronizado no celular de todo mundo.
            </p>
          </div>

          {/* Main Action Card */}
          <div className="w-full bg-surface-elevated text-on-surface-elevated rounded-card border-2 border-outline shadow-card p-gutter-lg flex flex-col gap-gutter-md">
            <button
              onClick={() => {
                resetCreateForm();
                setStep('create');
              }}
              className="state-change w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary font-label text-label-lg px-gutter-lg py-gutter-md rounded-lg border-b-4 border-primary-shadow hover:bg-primary-shadow active:translate-y-0.5 transition"
            >
              Criar Sala
            </button>

            <div className="flex items-center gap-gutter-md px-gutter-sm">
              <div className="flex-1 h-0.5 bg-outline" />
              <span className="font-label text-label-sm text-on-surface-muted uppercase">ou</span>
              <div className="flex-1 h-0.5 bg-outline" />
            </div>

            <button
              onClick={() => {
                resetJoinForm();
                setStep('join');
              }}
              className="state-change w-full inline-flex items-center justify-center gap-gutter-sm bg-surface-elevated text-on-surface font-label text-label-lg px-gutter-lg py-gutter-md rounded-lg border-2 border-outline-strong border-b-4 border-b-outline-strong hover:bg-surface-container active:translate-y-0.5 transition"
            >
              Entrar em uma Sala existente
            </button>
          </div>

          {toast && <div className="text-center text-sm text-primary font-semibold">{toast}</div>}
        </div>

        {/* Footer Category Legend */}
        <div className="flex items-center justify-center gap-gutter-sm pt-gutter-sm" aria-hidden="true">
          <span className="w-8 h-8 rounded-full bg-cat-pessoa-tint text-on-surface font-label text-label-sm flex items-center justify-center border border-outline">P</span>
          <span className="w-8 h-8 rounded-full bg-cat-objeto-tint text-on-surface font-label text-label-sm flex items-center justify-center border border-outline">O</span>
          <span className="w-8 h-8 rounded-full bg-cat-acao-tint text-on-surface font-label text-label-sm flex items-center justify-center border border-outline">A</span>
          <span className="w-8 h-8 rounded-full bg-cat-lazer-tint text-on-surface font-label text-label-sm flex items-center justify-center border border-outline">L</span>
          <span className="w-8 h-8 rounded-full bg-cat-dificil-tint text-on-surface font-label text-label-sm flex items-center justify-center border border-outline">D</span>
        </div>
      </div>
    );
  }

  // Create step
  if (step === 'create') {
    return (
      <main className="surface-enter flex-1 p-6 flex flex-col items-center">
        <LoadingOverlay show={actionCount > 0} label={actionLabel} />
        <h1 className="title-playful text-3xl font-bold tracking-wide text-primary text-center mb-6">
          Criar Sala
        </h1>
        <div className="space-y-4 w-full max-w-sm">
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1">
              Nome da sala
            </label>
            <input
              type="text"
              value={roomName}
              onChange={e => setRoomName(e.target.value)}
              maxLength={20}
              placeholder="Ex.: Partido"
              className="w-full px-3 py-2 text-center placeholder:text-center border rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1">
              Nome do jogador <span className="text-primary font-bold">*</span>
            </label>
            <input
              type="text"
              value={playerName}
              onChange={e => setPlayerName(e.target.value)}
              placeholder="Ex.: Ana"
              className="w-full px-3 py-2 text-center placeholder:text-center border rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1.5">
              Como vão jogar?
            </label>
            <div className="flex items-center p-1 rounded-full bg-surface-container border border-outline">
              <button
                type="button"
                aria-pressed={deviceMode === 'multi'}
                onClick={() => setDeviceMode('multi')}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  deviceMode === 'multi'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                Vários celulares
              </button>
              <button
                type="button"
                aria-pressed={deviceMode === 'single'}
                onClick={() => setDeviceMode('single')}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  deviceMode === 'single'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                1 celular
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1.5">
              Modo de jogo
            </label>
            <div className="flex items-center p-1 rounded-full bg-surface-container border border-outline">
              <button
                type="button"
                aria-pressed={mode === 'SOLO'}
                onClick={() => setMode('SOLO')}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  mode === 'SOLO'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                Free for All
              </button>
              <button
                type="button"
                aria-pressed={mode === 'TEAMS' && deviceMode !== 'single'}
                onClick={() => setMode('TEAMS')}
                disabled={deviceMode === 'single'}
                title={deviceMode === 'single' ? 'Disponível apenas com vários celulares' : undefined}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  mode === 'TEAMS' && deviceMode !== 'single'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                } ${deviceMode === 'single' ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                Times
              </button>
            </div>
          </div>

          {/* Tempo da rodada */}
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1.5">
              Tempo da rodada
            </label>
            <div className="flex items-center gap-gutter-md px-gutter-sm">
              <button
                type="button"
                onClick={() => setTimerDurationSec(60)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  timerDurationSec === 60 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                60s
              </button>
              <button
                type="button"
                onClick={() => setTimerDurationSec(90)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  timerDurationSec === 90 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                90s
              </button>
              <button
                type="button"
                onClick={() => setTimerDurationSec(0)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  timerDurationSec === 0 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                Infinito
              </button>
            </div>
          </div>

          {/* Pontuação meta */}
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1.5">
              Pontuação meta
            </label>
            <div className="flex items-center gap-gutter-md px-gutter-sm">
              <button
                type="button"
                onClick={() => setGoalScore(15)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  goalScore === 15 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                15
              </button>
              <button
                type="button"
                onClick={() => setGoalScore(30)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  goalScore === 30 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                30
              </button>
              <button
                type="button"
                onClick={() => setGoalScore(45)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  goalScore === 45 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                45
              </button>
              <button
                type="button"
                onClick={() => setGoalScore(60)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  goalScore === 60 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                60
              </button>
              <button
                type="button"
                onClick={() => setGoalScore(0)}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition ${
                  goalScore === 0 ? 'bg-white text-primary shadow-sm' : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                Infinito
              </button>
            </div>
          </div>

           <div>
             <label className="block text-sm font-medium text-on-surface text-center mb-2">
               Escolha um avatar
             </label>
             <AvatarPicker selectedKey={avatarIndex} onChange={setAvatarIndex} />
           </div>
           <button
            onClick={async () => {
              if (!playerName.trim()) {
                showToast('Nome do jogador é obrigatório');
                return;
              }
              setActionCount(c => c + 1);
              setActionLabel('Criando sala...');
              try {
                const result = await createRoom(playerName.trim(), avatarIndex, roomName.trim(), {
                  device_mode: deviceMode,
                  mode: deviceMode === 'single' ? 'SOLO' : mode,
                  timer_duration_sec: timerDurationSec,
                  goal_score: goalScore,
                });
                if (result) {
                  if (deviceMode === 'single') {
                    router.push(`/sala/${result.code}`);
                    return;
                  }
                  setCreatedCode(result.code);
                  setStep('created');
                } else {
                  showToast('Erro ao criar sala');
                }
              } catch (e) {
                showToast(e instanceof Error ? e.message : 'Erro ao criar sala');
              } finally {
                setActionCount(c => c - 1);
              }
            }}
            className="state-change w-full bg-primary text-white font-bold py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow"
          >
            Criar Sala
          </button>
          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setStep('home');
            }}
            className="state-change w-full bg-secondary text-white font-semibold py-2.5 rounded-lg hover:bg-secondary-shadow transition border-b-4 border-secondary-shadow text-center"
          >
            Voltar
          </button>
        </div>
        {toast && <div className="mt-4 text-center text-sm text-red-600">{toast}</div>}
      </main>
    );
  }

  // Join step
  if (step === 'join') {
    return (
      <main className="surface-enter flex-1 p-6 flex flex-col items-center">
        <LoadingOverlay show={actionCount > 0} label={actionLabel} />
        <h1 className="title-playful text-3xl font-bold tracking-wide text-primary text-center mb-6">
          Entrar em uma Sala
        </h1>
        <div className="space-y-4 w-full max-w-sm">
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1">
              Código da sala <span className="text-primary font-bold">*</span>
            </label>
            <div className="w-full px-3 py-2 text-center placeholder:text-center border rounded-lg focus:outline-none focus:border-primary">
              <input
                type="text"
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
                maxLength={4}
                placeholder="K7P2"
                disabled={lockedJoinCode}
                className="w-full px-3 py-2 text-center placeholder:text-center border rounded-lg focus:outline-none focus:border-primary disabled:bg-gray-100 disabled:cursor-not-allowed"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-1">
              Nome do jogador <span className="text-primary font-bold">*</span>
            </label>
            <input
              type="text"
              value={joinName}
              onChange={e => setJoinName(e.target.value)}
              placeholder="Ex.: Ana"
              className="w-full px-3 py-2 text-center placeholder:text-center border rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface text-center mb-2">
              Escolha um avatar
            </label>
            <AvatarPicker selectedKey={joinAvatarIndex} onChange={setJoinAvatarIndex} />
          </div>
          <button
            onClick={async () => {
              const c = joinCode.trim().toUpperCase();
              if (!/^[A-HJ-NP-Z2-9]{4}$/.test(c)) {
                showToast('Código inválido');
                return;
              }
              if (!joinName.trim()) {
                showToast('Nome do jogador é obrigatório');
                return;
              }
              setActionCount(prev => prev + 1);
              setActionLabel('Entrando na sala...');
              try {
                const result = await joinRoom(c, joinName.trim(), joinAvatarIndex);
                if (!result) {
                  showToast('Sala não encontrada');
                  return;
                }
                router.push(`/sala/${c}`);
              } finally {
                setActionCount(prev => prev - 1);
              }
            }}
            className="state-change w-full bg-primary text-white font-bold py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow"
          >
            Entrar na sala
          </button>
          <button
            type="button"
            onClick={() => {
              resetJoinForm();
              setLockedJoinCode(false);
              setStep('home');
            }}
            className="state-change w-full bg-secondary text-white font-semibold py-2.5 rounded-lg hover:bg-secondary-shadow transition border-b-4 border-secondary-shadow text-center"
          >
            Voltar
          </button>
        </div>
        {toast && <div className="mt-4 text-center text-sm text-red-600">{toast}</div>}
      </main>
    );
  }

  // Created step
  if (step === 'created' && createdCode) {
    const url = typeof window !== 'undefined' ? `${window.location.origin}/sala/${createdCode}` : '';
    return (
      <main className="flex-1 p-8 flex flex-col items-center gap-4">
        <LoadingOverlay show={actionCount > 0} label={actionLabel} />
        <h1 className="text-xl font-display">Sala criada</h1>
        <div className="text-4xl font-mono font-bold tracking-widest">{createdCode}</div>
        <div className="p-2 bg-white border outline-strong rounded-card">
          <QRCodeSVG value={url} size={180} />
        </div>
        <div className="w-full max-w-sm flex flex-col items-center gap-3">
          <button
            onClick={() => {
              navigator.clipboard.writeText(url);
              showToast('URL copiada para a área de transferência');
            }}
            className="state-change w-full bg-secondary text-white font-semibold px-4 py-3 rounded-lg hover:bg-secondary-shadow transition border-b-4 border-secondary-shadow text-center"
          >
            Copiar URL da sala
          </button>
          <button
            onClick={() => router.push(`/sala/${createdCode}`)}
            className="state-change w-full bg-primary text-white font-bold px-4 py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow text-center"
          >
            Ir para sala
          </button>
        </div>
        {toast && <div className="text-center text-sm text-red-600">{toast}</div>}
      </main>
    );
  }

  return null;
}
