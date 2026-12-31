'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import LoadingOverlay from '@/components/LoadingOverlay';
import Link from 'next/link';
import supabase from '@/lib/supabase';
import { Menu, X, CopyIcon, Share2, Share, Copy, Check, Clock, Play, Crown, Dice1 as Dice } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  D6_ROLL_DURATION_MS,
  D20_ROLL_DURATION_MS,
  DICE_STALE_GRACE_MS,
} from '@/lib/types';
import type {
  Room,
  Player,
  RoomMode,
  RoomCategory,
  CardData,
  DiceRollState,
  CategoryRollEvent,
} from '@/lib/types';
import { avatars } from '@/data/avatars';
import { AvatarPicker } from '@/components/AvatarPicker';
import { getPlayerId } from '@/lib/player';
import {
  GamePhase,
  isValidTransition,
  getActivePlayerId,
  resolveD20Order,
  resolveLeadersWinner,
  resolveTeamTurnOrder,
} from '@/lib/fsm';
import { claimCorrectGuess } from '@/lib/room';
import { D20Die } from '@/components/D20Die';
import { CategoryDice, CATEGORY_FACES, CATEGORY_LABELS } from '@/components/CategoryDice';
import { MimeCard } from '@/components/MimeCard';
import { ClockTimer } from '@/components/ClockTimer';
import { ModalMimeCard } from '@/components/ModalMimeCard';
import { ConfettiBurst } from '@/components/ConfettiBurst';
import { createPortal } from 'react-dom';
import cardsData from '@/data/cards.json';

const cards = cardsData as CardData[];

const IDLE_CATEGORY_ROLL: DiceRollState<RoomCategory> = {
  rollId: null,
  targetValue: null,
  startedAt: null,
  phase: 'idle',
  rolledBy: null,
};

const IDLE_D20_ROLL: DiceRollState<number> = {
  rollId: null,
  targetValue: null,
  startedAt: null,
  phase: 'idle',
  rolledBy: null,
};

function generateRollId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function parseIsoMs(value?: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function isRollStale(startedAtMs: number | null, durationMs: number): boolean {
  if (startedAtMs == null) return true;
  return Date.now() - startedAtMs > durationMs + DICE_STALE_GRACE_MS;
}

function isMissingColumnError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false;
  if (err.code === 'PGRST204') return true;
  const msg = (err.message || '').toLowerCase();
  return (
    msg.includes('column') ||
    msg.includes('category_roll_id') ||
    msg.includes('category_roll_started_at')
  );
}

export default function SalaPage({ params }: { params: { code: string } }) {
  const code = params.code;
  const router = useRouter();
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [playersLoaded, setPlayersLoaded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [urlModalOpen, setUrlModalOpen] = useState(false);
  const [rankingModalOpen, setRankingModalOpen] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerAvatar, setNewPlayerAvatar] = useState<number | null>(null);
  const [singleCardRevealed, setSingleCardRevealed] = useState(false);
  const [singleRoundStarted, setSingleRoundStarted] = useState(false);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [singleWinnerModalOpen, setSingleWinnerModalOpen] = useState(false);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const [confettiPoints, setConfettiPoints] = useState<number>(1);
  const [toast, setToast] = useState<string | null>(null);
  const [guessError, setGuessError] = useState<string | null>(null);
  const [shakeGuess, setShakeGuess] = useState(false);

  const playerId = getPlayerId();
  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  };

  const runAction = async (label: string, fn: () => unknown | Promise<unknown>) => {
    setActionCount(c => c + 1);
    setActionLabel(label);
    try {
      await fn();
    } finally {
      setActionCount(c => Math.max(0, c - 1));
    }
  };

  // Local UI animation states (serverRoll decoupled from displayedRoll)
  const [categoryRoll, setCategoryRoll] = useState<DiceRollState<RoomCategory>>(IDLE_CATEGORY_ROLL);
  const categoryRollRef = useRef<DiceRollState<RoomCategory>>(IDLE_CATEGORY_ROLL);
  const seenCategoryRollIdsRef = useRef<Set<string>>(new Set());
  const categoryFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [myD20Roll, setMyD20Roll] = useState<DiceRollState<number>>(IDLE_D20_ROLL);
  const myD20RollRef = useRef<DiceRollState<number>>(IDLE_D20_ROLL);
  const myD20FallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [livreChoiceOpen, setLivreChoiceOpen] = useState(false);
  const [livreChoice, setLivreChoice] = useState<RoomCategory | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [selectedGuesserId, setSelectedGuesserId] = useState<string | null>(null);
  const [nextRoundReadyIds, setNextRoundReadyIds] = useState<Set<string>>(new Set());
  const [copiedLink, setCopiedLink] = useState(false);
  const [actionCount, setActionCount] = useState(0);
  const [actionLabel, setActionLabel] = useState<string>('');

  const [guessInput, setGuessInput] = useState('');
  // Trava o input/botão Conferir durante a requisição atômica (contra duplo clique)
  const [isChecking, setIsChecking] = useState(false);
  const [mimeSecretModalOpen, setMimeSecretModalOpen] = useState(false);
  const [mimeSecretRevealed, setMimeSecretRevealed] = useState(false);
  const [previewCard, setPreviewCard] = useState<CardData | null>(null);
  const mimeSecretTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frozenRemainingMsRef = useRef<number | null>(null);
  const roomChannelRef = useRef<any>(null);

  useEffect(() => {
    categoryRollRef.current = categoryRoll;
  }, [categoryRoll]);

  useEffect(() => {
    myD20RollRef.current = myD20Roll;
  }, [myD20Roll]);

  const clearCategoryFallbackTimer = useCallback(() => {
    if (categoryFallbackTimerRef.current) {
      clearTimeout(categoryFallbackTimerRef.current);
      categoryFallbackTimerRef.current = null;
    }
  }, []);

  const clearMyD20FallbackTimer = useCallback(() => {
    if (myD20FallbackTimerRef.current) {
      clearTimeout(myD20FallbackTimerRef.current);
      myD20FallbackTimerRef.current = null;
    }
  }, []);

  const applyCategoryRollEvent = useCallback(
    (event: {
      rollId: string;
      targetValue: RoomCategory;
      startedAt: number | null;
      rolledBy: string | null;
    }) => {
      if (!event.rollId || !event.targetValue) return;
      if (
        categoryRollRef.current.rollId === event.rollId ||
        seenCategoryRollIdsRef.current.has(event.rollId)
      ) {
        return;
      }
      seenCategoryRollIdsRef.current.add(event.rollId);
      clearCategoryFallbackTimer();

      const stale = isRollStale(event.startedAt, D6_ROLL_DURATION_MS);
      const nextState: DiceRollState<RoomCategory> = {
        rollId: event.rollId,
        targetValue: event.targetValue,
        startedAt: event.startedAt,
        phase: stale ? 'revealed' : 'rolling',
        rolledBy: event.rolledBy,
      };
      categoryRollRef.current = nextState;
      setCategoryRoll(nextState);

      if (!stale) {
        categoryFallbackTimerRef.current = setTimeout(() => {
          categoryFallbackTimerRef.current = null;
          setCategoryRoll(prev => {
            if (prev.rollId !== event.rollId || prev.phase !== 'rolling') return prev;
            const revealed: DiceRollState<RoomCategory> = { ...prev, phase: 'revealed' };
            categoryRollRef.current = revealed;
            return revealed;
          });
        }, D6_ROLL_DURATION_MS + 700);
      }
    },
    [clearCategoryFallbackTimer],
  );

  const handleCategoryAnimationComplete = useCallback(
    (rollId: string | null, _targetValue: RoomCategory | null) => {
      if (!rollId) return;
      clearCategoryFallbackTimer();
      setCategoryRoll(prev => {
        if (prev.rollId !== rollId || prev.phase !== 'rolling') return prev;
        const revealed: DiceRollState<RoomCategory> = { ...prev, phase: 'revealed' };
        categoryRollRef.current = revealed;
        return revealed;
      });
    },
    [clearCategoryFallbackTimer],
  );

  const syncCategoryFromRoom = useCallback(
    (nextRoom: Room) => {
      if (!nextRoom.current_category) {
        if (nextRoom.phase !== GamePhase.ROLL_CATEGORY) {
          clearCategoryFallbackTimer();
          categoryRollRef.current = IDLE_CATEGORY_ROLL;
          setCategoryRoll(IDLE_CATEGORY_ROLL);
        }
        return;
      }

      if (nextRoom.category_roll_id) {
        applyCategoryRollEvent({
          rollId: nextRoom.category_roll_id,
          targetValue: nextRoom.current_category,
          startedAt: parseIsoMs(nextRoom.category_roll_started_at),
          rolledBy: null,
        });
        return;
      }

      // Banco legado sem colunas category_roll_id / category_roll_started_at:
      // não revela prematuramente se já há animação em andamento via broadcast.
      if (categoryRollRef.current.phase === 'rolling') return;
      if (
        categoryRollRef.current.phase === 'revealed' &&
        categoryRollRef.current.targetValue === nextRoom.current_category
      ) {
        return;
      }
      clearCategoryFallbackTimer();
      const revealed: DiceRollState<RoomCategory> = {
        rollId: `legacy-category-${nextRoom.current_turn_index}-${nextRoom.current_category}`,
        targetValue: nextRoom.current_category,
        startedAt: null,
        phase: 'revealed',
        rolledBy: null,
      };
      categoryRollRef.current = revealed;
      setCategoryRoll(revealed);
    },
    [applyCategoryRollEvent, clearCategoryFallbackTimer],
  );

  const handleD20AnimationComplete = useCallback(
    (rollId: string | null, _targetValue: number | null) => {
      if (!rollId || myD20RollRef.current.rollId !== rollId) return;
      clearMyD20FallbackTimer();
      setMyD20Roll(prev => {
        if (prev.rollId !== rollId || prev.phase !== 'rolling') return prev;
        const revealed: DiceRollState<number> = { ...prev, phase: 'revealed' };
        myD20RollRef.current = revealed;
        return revealed;
      });
    },
    [clearMyD20FallbackTimer],
  );

  // Persistência retrocompatível: tenta gravar colunas de roll e faz fallback silencioso se ausentes.
  const updateRoomWithRollFallback = async (
    payloadWithRoll: Record<string, unknown>,
    legacyPayload: Record<string, unknown>,
  ) => {
    const res = await supabase.from('rooms').update(payloadWithRoll).eq('code', code);
    if (res.error && isMissingColumnError(res.error)) {
      return supabase.from('rooms').update(legacyPayload).eq('code', code);
    }
    return res;
  };

  // Helpers para normalizar entrada do palpite (ignora maiúsculas/minúsculas,
  // espaços extras internos e diacríticos)
  const normalizeGuess = (s: string): string => {
    return s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  useEffect(() => {
    let channel: any;

    const load = async () => {
      const { data: roomData, error: roomError } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', code)
        .single();
      if (roomError || !roomData) {
        setError('Sala não encontrada.');
        return;
      }
      setRoom(roomData);
      setIsHost(playerId === roomData.host_id);
      syncCategoryFromRoom(roomData);

      const { data: playersData, error: playersError } = await supabase
        .from('players')
        .select('*')
        .eq('room_code', code);
      if (!playersError) {
        const list = playersData || [];
        setPlayers(list);
      }
      setPlayersLoaded(true);
    };

    load();

    channel = supabase.channel(`sala-${code}`);
    roomChannelRef.current = channel;
    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${code}` },
        (payload: { new?: Room }) => {
          if (payload.new) {
            setRoom(payload.new);
            setIsHost(playerId === payload.new.host_id);
            syncCategoryFromRoom(payload.new);
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'players', filter: `room_code=eq.${code}` },
        async () => {
          const { data, error } = await supabase
            .from('players')
            .select('*')
            .eq('room_code', code);
          if (!error) {
            const list = data || [];
            setPlayers(list);
          }
        },
      )
      // Broadcast v2 do Supabase: o conteúdo vem em `msg?.payload ?? msg`.
      .on(
        'broadcast',
        { event: 'category-roll' },
        (msg: { payload?: Partial<CategoryRollEvent> } & Partial<CategoryRollEvent>) => {
          const ev = (msg?.payload ?? msg) as Partial<CategoryRollEvent>;
          if (!ev?.rollId || !ev?.targetValue) return;
          applyCategoryRollEvent({
            rollId: ev.rollId,
            targetValue: ev.targetValue as RoomCategory,
            startedAt: typeof ev.startedAt === 'number' ? ev.startedAt : Date.now(),
            rolledBy: ev.rolledBy ?? null,
          });
        },
      )
      // Broadcast v2: confirmação de próximo round via ready-check (sem coluna nova no banco).
      .on(
        'broadcast',
        { event: 'next_round_ready' },
        (msg: { payload?: { playerId: string; round: number | null } }) => {
          const ev = (msg?.payload ?? msg) as { playerId?: string; round?: number | null };
          if (!ev || !ev.playerId) return;
          const evPlayerId = ev.playerId;
          setNextRoundReadyIds(prev => {
            const next = new Set(prev);
            if (evPlayerId === playerId) return next;
            next.add(evPlayerId);
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      if (roomChannelRef.current) { roomChannelRef.current = null; }
      channel && supabase.removeChannel(channel);
    };
  }, [code, playerId, applyCategoryRollEvent, syncCategoryFromRoom]);

  // T-43: se a sala carregou e o usuário não está cadastrado nela (link/QR sem join),
  // redireciona para a tela de entrar na sala com o código pré-preenchido.
  useEffect(() => {
    if (!room || error || redirecting || !playersLoaded) return;
    if (room.device_mode === 'single') return;
    const me = players.find(p => p.id === playerId);
    if (!me) {
      setRedirecting(true);
      router.replace(`/?join=${encodeURIComponent(code)}`);
    }
  }, [room, players, error, redirecting, playersLoaded, playerId, code, router]);

  // Reset de confirmação ao entrar/sair de ROUND_RESULT ou ao mudar de rodada.
  useEffect(() => {
    setNextRoundReadyIds(new Set());
  }, [room?.phase, room?.current_turn_index]);

  // Auto-sugestão de líder quando em modo TEAMS e equipe tem jogadores mas sem líder válido
  // NOTA: Auto-assign de times removido — seleção manual via clique nos cards TIME A/B (joinTeam).
  useEffect(() => {
    if (!room || room.mode !== 'TEAMS' || !isHost) return;
    if (room.phase !== GamePhase.LOBBY) return;
    const teamAPlayers = players.filter(p => p.team === 'A');
    const teamBPlayers = players.filter(p => p.team === 'B');
    const setLeader = (team: 'A' | 'B', leaderId: string) => {
      const field = team === 'A' ? 'team_a_leader_id' : 'team_b_leader_id';
      supabase.from('rooms')
        .update({ [field]: leaderId })
        .eq('code', code)
        .then(() => {});
    };
    const needsA = teamAPlayers.length > 0 && !room.team_a_leader_id;
    const needsB = teamBPlayers.length > 0 && !room.team_b_leader_id;
    if (needsA) {
      const firstA = teamAPlayers[0].id;
      setLeader('A', firstA);
    }
    if (needsB) {
      const firstB = teamBPlayers[0].id;
      setLeader('B', firstB);
    }
  }, [room, players, isHost, code]);

  // T-39: reset da modal de carta secreta e estado de rolagem d6 ao sair de ROLL_CATEGORY.
  useEffect(() => {
    if (!room) return;
    if (room.phase !== GamePhase.ROLL_CATEGORY) {
      setMimeSecretModalOpen(false);
      setMimeSecretRevealed(false);
      setPreviewCard(null);
      clearCategoryFallbackTimer();
      categoryRollRef.current = IDLE_CATEGORY_ROLL;
      setCategoryRoll(IDLE_CATEGORY_ROLL);
      if (mimeSecretTimerRef.current) clearTimeout(mimeSecretTimerRef.current);
      mimeSecretTimerRef.current = null;
    }
    if (room.phase === GamePhase.LOBBY) {
      clearMyD20FallbackTimer();
      seenCategoryRollIdsRef.current.clear();
      myD20RollRef.current = IDLE_D20_ROLL;
      setMyD20Roll(IDLE_D20_ROLL);
    }
  }, [room?.phase, room?.current_turn_index, code, clearCategoryFallbackTimer, clearMyD20FallbackTimer]);

  // Limpa input e feedback de palpite ao mudar de fase, turno ou quando alguém acerta.
  useEffect(() => {
    setGuessInput('');
    setGuessError(null);
    setShakeGuess(false);
  }, [room?.phase, room?.current_turn_index, room?.correct_guesser_id]);

  // T-38: reset da modal e timers quando desmontar
  useEffect(() => {
    return () => {
      clearCategoryFallbackTimer();
      clearMyD20FallbackTimer();
      if (mimeSecretTimerRef.current) clearTimeout(mimeSecretTimerRef.current);
      mimeSecretTimerRef.current = null;
    };
  }, [clearCategoryFallbackTimer, clearMyD20FallbackTimer]);

  // T-38: revela a carta (flip) logo após abrir a modal; reseta quando fecha.
  useEffect(() => {
    if (!mimeSecretModalOpen) {
      setMimeSecretRevealed(false);
      return;
    }
    const raf = requestAnimationFrame(() => setMimeSecretRevealed(true));
    return () => cancelAnimationFrame(raf);
  }, [mimeSecretModalOpen]);

  // Reset myD20Roll and players when ORDER stage starts so that ALL
  // participants (including leaders) can roll the d20 again.
  useEffect(() => {
    if (room?.d20_stage === 'ORDER') {
      clearMyD20FallbackTimer();
      myD20RollRef.current = IDLE_D20_ROLL;
      setMyD20Roll(IDLE_D20_ROLL);
      setPlayers(prev => prev.map(p => ({ ...p, d20_roll: null })));
    }
  }, [room?.d20_stage]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (singleWinnerModalOpen) {
      return;
    }
    if (
      !room ||
      room.phase !== GamePhase.MIME_ACTIVE ||
      !room.timer_ends_at ||
      room.timer_duration_sec === 0 ||
      room.correct_guesser_id != null
    ) {
      setRemainingMs(0);
      return;
    }
    let rafId = 0;
    const endTime = new Date(room.timer_ends_at).getTime();
    let triggered = false;

    const tick = () => {
      const left = Math.max(0, endTime - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        if (!triggered) {
          triggered = true;
          supabase
            .from('rooms')
            .update({ phase: GamePhase.ROUND_RESULT, correct_guesser_id: null })
            .eq('code', code)
            .eq('phase', GamePhase.MIME_ACTIVE)
            .is('correct_guesser_id', null)
            .then(({ error }) => {
              if (error) {
                console.error('Erro ao finalizar timer:', error.message);
                setError(error.message);
              } else {
                setRoom(prev => (prev ? { ...prev, phase: GamePhase.ROUND_RESULT, correct_guesser_id: null } : prev));
                setRemainingMs(0);
              }
            });
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    room?.phase,
    room?.timer_ends_at,
    room?.timer_duration_sec,
    room?.correct_guesser_id,
    room?.host_id,
    room?.turn_order,
    room?.current_turn_index,
    code,
    playerId,
    singleWinnerModalOpen,
  ]);

  if (!room) {
    return (
      <main className="flex-1 p-8 flex flex-col items-center justify-center space-y-4">
        <h1 className="text-xl font-display">{error || 'Sala não encontrada.'}</h1>
        <Link href="/" className="text-primary">Voltar para home</Link>
      </main>
    );
  }

  const startGame = async () => {
    if (!isHost || !isValidTransition(room.phase as GamePhase, GamePhase.ROLL_D20)) return;

    // Validação para modo TEAMS: pelo menos um jogador em cada equipe e líderes definidos
    if (room.mode === 'TEAMS') {
      const teamAPlayers = players.filter(p => p.team === 'A');
      const teamBplayers = players.filter(p => p.team === 'B');
      if (teamAPlayers.length === 0 || teamBplayers.length === 0) {
        setError('Cada equipe precisa ter pelo menos um jogador.');
        return;
      }
      if (!room.team_a_leader_id || !room.team_b_leader_id) {
        setError('Cada equipe precisa ter um líder sorteado.');
        return;
      }
    }

    const { error } = await supabase
      .from('rooms')
      .update({
        phase: GamePhase.ROLL_D20,
        d20_stage: 'LEADERS',
        first_team: null,
      })
      .eq('code', code);

    if (error) setError(error.message);

    // Zero os d20_roll dos jogadores
    await supabase
      .from('players')
      .update({ d20_roll: null })
      .eq('room_code', code);

    // Reset local myD20Roll
    setMyD20Roll(IDLE_D20_ROLL);
    myD20RollRef.current = IDLE_D20_ROLL;
  };

  const handleD20Roll = async (player: Player) => {
    if (player.d20_roll != null || myD20RollRef.current.phase === 'rolling') {
      return;
    }
    const targetValue = Math.floor(Math.random() * 20) + 1;
    const rollId = generateRollId();
    const startedAt = Date.now();

    clearMyD20FallbackTimer();
    const nextState: DiceRollState<number> = {
      rollId,
      targetValue,
      startedAt,
      phase: 'rolling',
      rolledBy: player.id,
    };
    myD20RollRef.current = nextState;
    setMyD20Roll(nextState);

    myD20FallbackTimerRef.current = setTimeout(() => {
      myD20FallbackTimerRef.current = null;
      setMyD20Roll(prev => {
        if (prev.rollId !== rollId || prev.phase !== 'rolling') return prev;
        const revealed: DiceRollState<number> = { ...prev, phase: 'revealed' };
        myD20RollRef.current = revealed;
        return revealed;
      });
    }, D20_ROLL_DURATION_MS + 700);

    const { error } = await supabase
      .from('players')
      .update({ d20_roll: targetValue })
      .eq('id', player.id);
    if (error) {
      setError(error.message);
      clearMyD20FallbackTimer();
      myD20RollRef.current = IDLE_D20_ROLL;
      setMyD20Roll(IDLE_D20_ROLL);
      return;
    }

    setPlayers(prev =>
      prev.map(p => (p.id === player.id ? { ...p, d20_roll: targetValue } : p)),
    );
  };

  const resolveTurnOrder = async () => {
    if (!isHost) return;

    // TEAMS mode: ORDER stage usao resolveTeamTurnOrder
    if (room.mode === 'TEAMS' && room.d20_stage === 'ORDER') {
      const firstTeam = room.first_team || 'A';
      const { order, updatedRolls } = resolveTeamTurnOrder(players, firstTeam);

      const tieUpdates = Object.entries(updatedRolls).map(([id, roll]) =>
        supabase.from('players').update({ d20_roll: roll }).eq('id', id),
      );
      if (tieUpdates.length > 0) await Promise.all(tieUpdates);

      await supabase
        .from('rooms')
        .update({
          turn_order: order,
          current_turn_index: 0,
          phase: GamePhase.TURN_READY,
          d20_stage: null,
        })
        .eq('code', code);

      setRoom(prev =>
        prev
          ? { ...prev, turn_order: order, current_turn_index: 0, phase: GamePhase.TURN_READY, d20_stage: null }
          : prev,
      );
      setPlayers(prev =>
        prev.map(p => ({ ...p, d20_roll: updatedRolls[p.id] ?? p.d20_roll })),
      );
      return;
    }

    const { turnOrder, reRollIds, resolved } = resolveD20Order(players);

    if (!resolved) {
      const reRollPromises = reRollIds.map(id => {
        const player = players.find((p) => p.id === id);
        if (player) {
          const roll = Math.floor(Math.random() * 20) + 1;
          return supabase.from('players').update({ d20_roll: roll }).eq('id', id);
        }
        return Promise.resolve();
      });
      await Promise.all(reRollPromises);
      const refreshedPlayers = await supabase
        .from('players')
        .select('*')
        .eq('room_code', code);
      const list = refreshedPlayers.data || [];
      setPlayers(list);
      return;
    }

    await supabase
      .from('rooms')
      .update({
        turn_order: turnOrder,
        current_turn_index: 0,
        phase: GamePhase.TURN_READY,
      })
      .eq('code', code);

    setRoom(prev => (prev ? { ...prev, turn_order: turnOrder, current_turn_index: 0, phase: GamePhase.TURN_READY } : prev));
    setPlayers(players.map(p => (turnOrder.includes(p.id) ? { ...p, d20_roll: p.d20_roll ?? 0 } : p)));
  };

  const resolveLeadersInitial = async () => {
    if (!isHost) return;
    const leaderA = players.find(p => p.id === room.team_a_leader_id);
    const leaderB = players.find(p => p.id === room.team_b_leader_id);
    if (!leaderA || !leaderB) return;

    const { winnerTeam } = resolveLeadersWinner(leaderA, leaderB);

    await supabase
      .from('rooms')
      .update({
        first_team: winnerTeam,
        d20_stage: 'ORDER',
      })
      .eq('code', code);

    await supabase
      .from('players')
      .update({ d20_roll: null })
      .eq('room_code', code);

    setRoom(prev => (prev ? { ...prev, first_team: winnerTeam, d20_stage: 'ORDER' } : prev));
    setPlayers(prev => prev.map(p => ({ ...p, d20_roll: null })));
    clearMyD20FallbackTimer();
    setMyD20Roll(IDLE_D20_ROLL);
    myD20RollRef.current = IDLE_D20_ROLL;
  };

  const handleCategorySelect = async (category: RoomCategory | null) => {
    if (!category) return;
    await updateRoomWithRollFallback(
      {
        current_category: category,
        category_roll_id: null,
        category_roll_started_at: null,
      },
      { current_category: category },
    );
    const revealed: DiceRollState<RoomCategory> = {
      rollId: generateRollId(),
      targetValue: category,
      startedAt: null,
      phase: 'revealed',
      rolledBy: playerId,
    };
    categoryRollRef.current = revealed;
    setCategoryRoll(revealed);
  };

  const handleCategoryRoll = async () => {
    const activeId = getActivePlayerId(room?.turn_order || [], room?.current_turn_index || 0);
    const canAct =
      room?.device_mode === 'single'
        ? isHost
        : playerId === activeId;
    if (!room || !canAct || categoryRollRef.current.phase === 'rolling') return;

    const categories = CATEGORY_FACES;
    const randomIndex = Math.floor(Math.random() * categories.length);
    const selectedCategory = categories[randomIndex];
    const rollId = generateRollId();
    const startedAt = Date.now();
    const startedAtIso = new Date(startedAt).toISOString();

    const event: CategoryRollEvent = {
      kind: 'category',
      rollId,
      targetValue: selectedCategory,
      startedAt,
      rolledBy: playerId,
    };

    // Inicia animação localmente (NUNCA revela a categoria antes de onAnimationComplete).
    applyCategoryRollEvent(event);

    // Sincroniza o evento completo via broadcast v2 com todos os dispositivos da sala.
    roomChannelRef.current?.send({
      type: 'broadcast',
      event: 'category-roll',
      payload: event,
    });

    const { error } = await updateRoomWithRollFallback(
      {
        current_category: selectedCategory,
        category_roll_id: rollId,
        category_roll_started_at: startedAtIso,
      },
      { current_category: selectedCategory },
    );
    if (error) {
      setError(error.message);
      clearCategoryFallbackTimer();
      categoryRollRef.current = IDLE_CATEGORY_ROLL;
      setCategoryRoll(IDLE_CATEGORY_ROLL);
      return;
    }

    setRoom(prev =>
      prev
        ? {
            ...prev,
            current_category: selectedCategory,
            category_roll_id: rollId,
            category_roll_started_at: startedAtIso,
          }
        : prev,
    );
  };

  const handleStartMime = async () => {
    const activeId = getActivePlayerId(room?.turn_order || [], room?.current_turn_index || 0);
    const canAct =
      room?.device_mode === 'single'
        ? isHost
        : playerId === activeId;
    if (!room || !canAct || categoryRollRef.current.phase !== 'revealed') return;
    const chosenCategory = categoryRoll.targetValue || room.current_category || 'Pessoa';
    const usedIds = new Set(room.used_card_ids || []);
    const matchingUnused = cards.filter(
      c => c.categoria.toLowerCase() === chosenCategory.toLowerCase() && !usedIds.has(c.id),
    );
    const anyUnused = cards.filter(c => !usedIds.has(c.id));
    const pool = matchingUnused.length > 0 ? matchingUnused : anyUnused.length > 0 ? anyUnused : cards;
    const chosenCard = pool[Math.floor(Math.random() * pool.length)];
    const nextUsedIds = [...(room.used_card_ids || []), chosenCard.id];
    // T-38: o timer 60s só começa quando o mímico clica em 'Ver Mímica'
    // (modo multi) ou via handleStartSingleTimer (modo single).
    const timerEndsAt = null;

    const { error } = await supabase
      .from('rooms')
      .update({
        phase: GamePhase.MIME_ACTIVE,
        current_category: chosenCategory,
        current_card_id: chosenCard.id,
        used_card_ids: nextUsedIds,
        timer_ends_at: timerEndsAt,
      })
      .eq('code', code);

    if (error) {
      setError(error.message);
      return;
    }
    clearCategoryFallbackTimer();
    categoryRollRef.current = IDLE_CATEGORY_ROLL;
    setCategoryRoll(IDLE_CATEGORY_ROLL);
    setSingleCardRevealed(false);
    setSingleRoundStarted(false);
    setRoom(prev =>
      prev
        ? {
            ...prev,
            phase: GamePhase.MIME_ACTIVE,
            current_category: chosenCategory,
            current_card_id: chosenCard.id,
            used_card_ids: nextUsedIds,
            timer_ends_at: timerEndsAt,
          }
        : prev,
    );
  };

  const handleStartTurn = async () => {
    if (!isValidTransition(room.phase as GamePhase, GamePhase.ROLL_CATEGORY)) return;
    // No modo multi só o jogador da vez (mímico) inicia o turno; no modo
    // single o host controla tudo normalmente.
    const activeId = getActivePlayerId(room.turn_order || [], room.current_turn_index || 0);
    const canStartTurn =
      room.device_mode === 'single'
        ? isHost
        : activeId != null && playerId === activeId;
    if (!canStartTurn) return;
    const { error } = await updateRoomWithRollFallback(
      {
        phase: GamePhase.ROLL_CATEGORY,
        current_category: null,
        category_roll_id: null,
        category_roll_started_at: null,
      },
      {
        phase: GamePhase.ROLL_CATEGORY,
        current_category: null,
      },
    );
    if (error) {
      setError(error.message);
      return;
    }
    clearCategoryFallbackTimer();
    categoryRollRef.current = IDLE_CATEGORY_ROLL;
    setCategoryRoll(IDLE_CATEGORY_ROLL);
    setRoom(prev =>
      prev
        ? {
            ...prev,
            phase: GamePhase.ROLL_CATEGORY,
            current_category: null,
            category_roll_id: null,
            category_roll_started_at: null,
          }
        : prev,
    );
  };

  const handleAssignTeam = async (targetPlayerId: string, team: 'A' | 'B') => {
    if (!isHost) return;
    const { error } = await supabase
      .from('players')
      .update({ team })
      .eq('id', targetPlayerId);
    if (error) {
      setError(error.message);
      return;
    }
    setPlayers(prev => prev.map(p => (p.id === targetPlayerId ? { ...p, team } : p)));
  };

  const joinTeam = async (team: 'A' | 'B') => {
    if (!room) return;
    const me = players.find(p => p.id === playerId);
    if (!me) return;
    const prevTeam = me.team;
    if (prevTeam === team) return;

    const prevLeaderField = prevTeam === 'A' ? 'team_a_leader_id' : prevTeam === 'B' ? 'team_b_leader_id' : null;
    const wasLeader = prevLeaderField != null && room[prevLeaderField] === playerId;

    // Optimistic update: assign to new team
    setPlayers(prev => prev.map(p => (p.id === playerId ? { ...p, team } : p)));
    // Clear leader status if I was leader of previous team
    if (wasLeader && prevLeaderField) {
      setRoom(prev => (prev ? { ...prev, [prevLeaderField]: null } : prev));
    }

    // Persist to Supabase
    const { error } = await supabase.from('players').update({ team }).eq('id', playerId);
    if (error) {
      setError(error.message);
      // Rollback
      setPlayers(prev => prev.map(p => (p.id === playerId ? { ...p, team: prevTeam } : p)));
      if (wasLeader && prevLeaderField) {
        setRoom(prev => (prev ? { ...prev, [prevLeaderField]: playerId } : prev));
      }
      return;
    }

    // Clear leader on server if I was leader
    if (wasLeader && prevLeaderField) {
      const { error: roomErr } = await supabase
        .from('rooms')
        .update({ [prevLeaderField]: null })
        .eq('code', code);
      if (roomErr) setError(roomErr.message);
    }
  };

  const handleModeChange = async (mode: RoomMode) => {
    if (!isHost || room.mode === mode) return;
    const { error } = await supabase
      .from('rooms')
      .update({ mode })
      .eq('code', code);
    if (error) {
      setError(error.message);
      return;
    }
    setRoom(prev => (prev ? { ...prev, mode } : prev));
  };

  const setTeamLeader = async (playerId: string, team: 'A' | 'B') => {
    if (!isHost) return;
    const field = team === 'A' ? 'team_a_leader_id' : 'team_b_leader_id';
    const { error } = await supabase
      .from('rooms')
      .update({ [field]: playerId })
      .eq('code', code);
    if (error) setError(error.message);
  };

  const sortLeaders = async () => {
    if (!isHost) return;
    const teamAPlayers = players.filter(p => p.team === 'A');
    const teamBPlayers = players.filter(p => p.team === 'B');
    const updates: { team_a_leader_id?: string; team_b_leader_id?: string } = {};
    if (teamAPlayers.length > 0) {
      updates.team_a_leader_id = teamAPlayers[Math.floor(Math.random() * teamAPlayers.length)].id;
    }
    if (teamBPlayers.length > 0) {
      updates.team_b_leader_id = teamBPlayers[Math.floor(Math.random() * teamBPlayers.length)].id;
    }
    if (Object.keys(updates).length === 0) {
      showToast('Adicione jogadores aos times primeiro.');
      return;
    }
    setRoom(prev => (prev ? { ...prev, ...updates } : prev));
    const { error } = await supabase
      .from('rooms')
      .update(updates)
      .eq('code', code);
    if (error) {
      setError(error.message);
      showToast('Erro ao sortear líderes.');
      return;
    }
    showToast('Líderes sorteados!');
  };

  const handleTimerDurationChange = async (timer_duration_sec: 0 | 60 | 90) => {
    if (!isHost || room.timer_duration_sec === timer_duration_sec) return;
    const { error } = await supabase
      .from('rooms')
      .update({ timer_duration_sec })
      .eq('code', code);
    if (error) {
      setError(error.message);
      return;
    }
    setRoom(prev => (prev ? { ...prev, timer_duration_sec } : prev));
  };

  const handleGoalScoreChange = async (goal_score: 0 | 15 | 30 | 45 | 60) => {
    if (!isHost || room.goal_score === goal_score) return;
    const { error } = await supabase
      .from('rooms')
      .update({ goal_score })
      .eq('code', code);
    if (error) {
      setError(error.message);
      return;
    }
    setRoom(prev => (prev ? { ...prev, goal_score } : prev));
  };

  const handleAddLocalPlayer = async () => {
    if (!isHost || room.device_mode !== 'single') return;
    const trimmed = newPlayerName.trim();
    if (!trimmed) {
      showToast('Digite o nome do jogador');
      return;
    }
    if (newPlayerAvatar === null) {
      showToast('Escolha um avatar');
      return;
    }
    // Gera UUID único para o novo jogador — o host já tem seu playerId
    // persistido em localStorage (gerado em createRoom). Esse novo UUID
    // é apenas o ID na tabela players; o host continua usando seu own id.
    const newId = crypto.randomUUID();
    const { error } = await supabase.from('players').insert({
      id: newId,
      room_code: code,
      name: trimmed,
      avatar: String(newPlayerAvatar),
      team: room.mode === 'TEAMS' ? (players.length % 2 === 0 ? 'A' : 'B') : null,
      score: 0,
      d20_roll: null,
      joined_at: new Date().toISOString(),
    });
    if (error) {
      setError(error.message);
      return;
    }
    setNewPlayerName('');
    setNewPlayerAvatar(null);
  };

  const handleStartSingleTimer = async () => {
    setSingleCardRevealed(false);
    setSingleRoundStarted(true);
    if (room.timer_duration_sec > 0) {
      const timerEndsAt = new Date(Date.now() + room.timer_duration_sec * 1000).toISOString();
      await supabase.from('rooms').update({ timer_ends_at: timerEndsAt }).eq('code', code);
      setRoom(prev => (prev ? { ...prev, timer_ends_at: timerEndsAt } : prev));
    }
  };

  const roomUrl = typeof window !== 'undefined' ? `${window.location.origin}/sala/${code}` : `/sala/${code}`;

  const handleCopyLink = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(roomUrl);
    }
    setCopiedLink(true);
    showToast('Link copiado!');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: room.name || `Sala ${code}`, url: roomUrl });
        return;
      } catch {
        // user cancelled or share unavailable — fall through to modal
      }
    }
    setUrlModalOpen(true);
  };

  const handleTimerEnd = async () => {
    if (!isValidTransition(room.phase as GamePhase, GamePhase.ROUND_RESULT)) return;
    // No modo multi somente o mímico (jogador da vez) encerra a rodada;
    // no modo single o host controla tudo.
    const activeId = getActivePlayerId(room.turn_order || [], room.current_turn_index || 0);
    const canEnd = room.device_mode === 'single' ? isHost : playerId === activeId;
    if (!canEnd) return;
    const { error } = await supabase
      .from('rooms')
      .update({ phase: GamePhase.ROUND_RESULT, timer_ends_at: null, correct_guesser_id: null })
      .eq('code', code);
    if (error) {
      console.error('Erro ao encerrar mímica:', error.message);
      setError(error.message);
      return;
    }
    setRemainingMs(0);
    setRoom(prev => (prev ? { ...prev, phase: GamePhase.ROUND_RESULT, timer_ends_at: null, correct_guesser_id: null } : prev));
  };

  const handleAcertei = () => {
    if (!room || !room.timer_ends_at) return;
    const now = Date.now();
    const endTime = new Date(room.timer_ends_at).getTime();
    const remainingMs = Math.max(0, endTime - now);
    frozenRemainingMsRef.current = remainingMs;
    const newEnd = new Date(now + remainingMs).toISOString();
    setRoom(prev => (prev ? { ...prev, timer_ends_at: newEnd } : prev));
    supabase.from('rooms').update({ timer_ends_at: newEnd }).eq('code', code).then(({ error }) => {
      if (error) console.error('Erro ao congelar timer:', error.message);
    });
    setSingleWinnerModalOpen(true);
  };

  const handleCancelAcertei = () => {
    const frozen = frozenRemainingMsRef.current ?? remainingMs;
    const newEnd = new Date(Date.now() + frozen).toISOString();
    setRoom(prev => (prev ? { ...prev, timer_ends_at: newEnd } : prev));
    supabase.from('rooms').update({ timer_ends_at: newEnd }).eq('code', code).then(({ error }) => {
      if (error) console.error('Erro ao restaurar timer:', error.message);
    });
    setSingleWinnerModalOpen(false);
    frozenRemainingMsRef.current = null;
  };

  const handleAcerteiMulti = async () => {
    if (!room || room.device_mode === 'single') return;
    if (isChecking || room.correct_guesser_id) return;
    const activePlayerObj = players.find(p => p.id === activePlayerIdFromFsm);
    const currentPlayerObj = players.find(p => p.id === playerId);
    if (!currentPlayerObj || currentPlayerObj.id === activePlayerIdFromFsm) return;
    if (room.mode === 'TEAMS') {
      const activeObj = players.find(p => p.id === activePlayerIdFromFsm);
      const meObj = players.find(p => p.id === playerId);
      // Opção B: só o time oposto ao do mímico pode reivindicar o acerto;
      // bloqueia se algum player não tiver time definido ou se for o mesmo time do mímico.
      if (
        !activeObj ||
        !meObj ||
        activeObj.team == null ||
        meObj.team == null ||
        meObj.team === activeObj.team
      )
        return;
    }
    const currentCard = cards.find(c => c.id === room.current_card_id) || null;
    const points = currentCard?.points ?? 1;
    setIsChecking(true);
    try {
      const { won, winner_id } = await claimCorrectGuess(code, playerId, points);
      if (won) {
        setConfettiPoints(points);
        setConfettiTrigger(prev => prev + 1);
        setRoom(prev => (prev ? { ...prev, correct_guesser_id: playerId, phase: GamePhase.ROUND_RESULT } : prev));
      } else if (winner_id && winner_id !== playerId) {
        const winnerName = players.find(p => p.id === winner_id)?.name || 'alguém';
        showToast(`Boa! Você também acertou, mas ${winnerName} foi mais rápido!`);
      } else {
        showToast('A rodada já foi encerrada.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao confirmar o acerto.');
    } finally {
      setIsChecking(false);
    }
  };

  const handleWinnerSelected = async (winnerId: string) => {
    if (room.correct_guesser_id) return;
    const currentCard = cards.find(c => c.id === room.current_card_id) || null;
    const points = currentCard?.points ?? 1;
    try {
      const { won } = await claimCorrectGuess(code, winnerId, points);
      if (!won) {
        setToast('Ainda não é hora de acertar!');
        return;
      }
    } catch (e: any) {
      setError(e?.message || 'Erro ao registrar acerto');
      return;
    }
    const newPhase = GamePhase.ROUND_RESULT;
    await supabase.from('rooms').update({ correct_guesser_id: winnerId, phase: newPhase }).eq('code', code).then(({ error }) => {
      if (error) {
        setError(error.message);
        return;
      }
      setRoom(prev => (prev ? { ...prev, correct_guesser_id: winnerId, phase: newPhase } : prev));
      setRemainingMs(0);
      setSingleWinnerModalOpen(false);
    });
  };

  // T-39: abre a modal de carta secreta (clique em 'Ver Mímica') SEM transicionar
  // fase nem tocar no Supabase; a carta é sorteada localmente (previewCard).
  const handleVerMimica = async () => {
    const activeId = getActivePlayerId(room?.turn_order || [], room?.current_turn_index || 0);
    const canAct =
      room?.device_mode === 'single'
        ? isHost
        : playerId === activeId;
    if (!room || !canAct) return;
    if (room.phase !== GamePhase.ROLL_CATEGORY || mimeSecretModalOpen) return;
    if (categoryRollRef.current.phase !== 'revealed') return;
    
    // Sorteia a carta localmente do pool unused (mesma lógica do handleStartMime)
    const chosenCategory = categoryRoll.targetValue || room.current_category || 'Pessoa';
    const usedIds = new Set(room.used_card_ids || []);
    const matchingUnused = cards.filter(
      c => c.categoria.toLowerCase() === chosenCategory.toLowerCase() && !usedIds.has(c.id),
    );
    const anyUnused = cards.filter(c => !usedIds.has(c.id));
    const pool = matchingUnused.length > 0 ? matchingUnused : anyUnused.length > 0 ? anyUnused : cards;
    if (!pool.length) return;
    
    const chosenCard = pool[Math.floor(Math.random() * pool.length)];
    setPreviewCard(chosenCard);
    setMimeSecretModalOpen(true);
    setMimeSecretRevealed(false);
  };

  const handleMimeReady = async () => {
    if (!room) return;
    if (!previewCard) return;
    const chosenCategory = categoryRoll.targetValue || room.current_category || 'Pessoa';
    const nextUsedIds = [...(room.used_card_ids || []), previewCard.id];
    const timerEndsAt = new Date(Date.now() + (room.timer_duration_sec || 60) * 1000).toISOString();
    const { error } = await supabase
      .from('rooms')
      .update({
        phase: GamePhase.MIME_ACTIVE,
        current_category: chosenCategory,
        current_card_id: previewCard.id,
        used_card_ids: nextUsedIds,
        timer_ends_at: timerEndsAt,
      })
      .eq('code', code);
    if (error) {
      setError(error.message);
      return;
    }
    setRoom(prev =>
      prev
        ? {
            ...prev,
            phase: GamePhase.MIME_ACTIVE,
            current_category: chosenCategory,
            current_card_id: previewCard.id,
            used_card_ids: nextUsedIds,
            timer_ends_at: timerEndsAt,
          }
        : prev,
    );
    setMimeSecretModalOpen(false);
    setMimeSecretRevealed(false);
    setPreviewCard(null);
  };

  // Transição idempotente para o próximo turno (fase TURN_READY), com guard .eq('phase', ROUND_RESULT).
  const advanceToNextRound = async () => {
    const nextIndex = room.turn_order.length > 0
      ? (room.current_turn_index + 1) % room.turn_order.length
      : 0;
    const { error } = await supabase
      .from('rooms')
      .update({
        phase: GamePhase.TURN_READY,
        current_turn_index: nextIndex,
        current_category: null,
        correct_guesser_id: null,
      })
      .eq('code', code)
      .eq('phase', GamePhase.ROUND_RESULT); // guard idempotente
    if (error) setError(error.message);
  };

  const handleRoundResult = async (winnerId?: string | null) => {
    const activeId = getActivePlayerId(room.turn_order || [], room.current_turn_index || 0);
    if (room.device_mode !== "single" && playerId !== activeId) return;
    const currentCard = cards.find(c => c.id === room.current_card_id) || null;
    const roundPoints = currentCard?.points ?? 1;
    let updatedPlayers = players;
    // Se o acerto foi reivindicado (correct_guesser_id preenchido), os pontos
    // já foram creditados no momento do claim — não creditar de novo.
    const alreadyCredited = !!room.correct_guesser_id && winnerId === room.correct_guesser_id;
    if (alreadyCredited) {
      const { data } = await supabase.from('players').select('*').eq('room_code', code);
      if (data) {
        updatedPlayers = data;
        setPlayers(data);
      }
    }
    if (winnerId && !alreadyCredited) {
      const winner = players.find(p => p.id === winnerId);
      if (winner) {
        const nextScore = (winner.score ?? 0) + roundPoints;
        const { error: scoreErr } = await supabase
          .from('players')
          .update({ score: nextScore })
          .eq('id', winnerId);
        if (scoreErr) {
          setError(scoreErr.message);
          return;
        }
        updatedPlayers = players.map(p => (p.id === winnerId ? { ...p, score: nextScore } : p));
        setPlayers(updatedPlayers);
      }
    }
    setSelectedGuesserId(null);

    const goal = room.goal_score ?? 15;
    const reachedGoal =
      goal > 0 &&
      (room.mode === 'TEAMS'
        ? (() => {
            const teamA = updatedPlayers.filter(p => p.team === 'A').reduce((s, p) => s + p.score, 0);
            const teamB = updatedPlayers.filter(p => p.team === 'B').reduce((s, p) => s + p.score, 0);
            return teamA >= goal || teamB >= goal;
          })()
        : updatedPlayers.some(p => p.score >= goal));

    if (reachedGoal) {
      const { error: gameOverErr } = await supabase
        .from('rooms')
        .update({ phase: GamePhase.GAME_OVER, correct_guesser_id: null })
        .eq('code', code);
      if (gameOverErr) setError(gameOverErr.message);
      return;
    }
    // Modo single: sem ready-check — avança direto para ROLL_CATEGORY
    // (próximo jogador, limpa carta/timer/correct_guesser_id/nextRoundReadyIds).
    if (room.device_mode === 'single') {
      const turnOrder = room.turn_order || [];
      const nextIndex = turnOrder.length > 0 ? (room.current_turn_index + 1) % turnOrder.length : 0;
      const { error: advanceErr } = await supabase
        .from('rooms')
        .update({
          phase: GamePhase.ROLL_CATEGORY,
          current_turn_index: nextIndex,
          current_category: null,
          category_roll_id: null,
          category_roll_started_at: null,
          current_card_id: 0,
          timer_ends_at: null,
          correct_guesser_id: null,
        })
        .eq('code', code)
        .eq('phase', GamePhase.ROUND_RESULT);
      if (advanceErr) {
        console.error('Falha ao avançar para próxima rodada (single):', advanceErr);
        setError(advanceErr.message);
        return;
      }
      setNextRoundReadyIds(new Set());
      clearCategoryFallbackTimer();
      categoryRollRef.current = IDLE_CATEGORY_ROLL;
      setCategoryRoll(IDLE_CATEGORY_ROLL);
      setRoom(prev =>
        prev
          ? {
              ...prev,
              phase: GamePhase.ROLL_CATEGORY,
              current_turn_index: nextIndex,
              current_category: null,
              category_roll_id: null,
              category_roll_started_at: null,
              current_card_id: 0,
              timer_ends_at: null,
              correct_guesser_id: null,
            }
          : prev,
      );
    }
    // Modo multi: o avanço continua controlado pelo ready-check (handleNextRoundReady).
  };

  // Ready-check: marca o jogador atual como pronto para próxima rodada.
  // Quando todos confirmam, avança automaticamente.
  // Opcionalmente, recebe winnerId para confirmar pontuação (apenas mímico ativo).
  const handleNextRoundReady = async (winnerId?: string | null) => {
    // Se há winnerId e o jogador atual é o mímico ativo, finaliza a pontuação primeiro.
    if (winnerId) {
      const activeId = getActivePlayerId(room?.turn_order || [], room?.current_turn_index || 0);
      if (playerId === activeId) {
        await handleRoundResult(winnerId);
      }
    }

    if (!room || nextRoundReadyIds.has(playerId)) return;

    // Adiciona o próprio ID ao conjunto local
    setNextRoundReadyIds(prev => {
      const next = new Set(prev);
      next.add(playerId);
      return next;
    });

    // Broadcast via Realtime para sincronizar com outros clientes
    roomChannelRef.current?.send({
      type: 'broadcast',
      event: 'next_round_ready',
      payload: { playerId, round: room.current_turn_index },
    });

    // Se todos os jogadores já confirmaram, dispara transição
    const totalPlayers = players.length;
    const confirmedCount = nextRoundReadyIds.size + 1; // +1 pelo próprio jogador
    if (totalPlayers > 0 && confirmedCount >= totalPlayers) {
      await advanceToNextRound();
    }
  };

  // Auto-avança quando todos confirmaram (cobre confirmação chegada via broadcast).
  // useEffect(() => {
  //   if (!room) return;

  const handleEndGame = async () => {
    const activeId = getActivePlayerId(room.turn_order || [], room.current_turn_index || 0);
    const canEndGame = isHost || (room.device_mode !== 'single' && playerId === activeId);
    if (!canEndGame) return;
    const { error: roomErr } = await supabase
      .from('rooms')
      .update({ phase: GamePhase.GAME_OVER })
      .eq('code', code);
    if (roomErr) setError(roomErr.message);
  };

  const handleGameOverReset = async () => {
    if (!isHost) return;
    await supabase
      .from('players')
      .update({ score: 0, d20_roll: null })
      .eq('room_code', code);
    await updateRoomWithRollFallback(
      {
        phase: GamePhase.LOBBY,
        turn_order: [],
        current_turn_index: 0,
        current_card_id: 0,
        current_category: null,
        category_roll_id: null,
        category_roll_started_at: null,
        used_card_ids: [],
        first_team: null,
        d20_stage: null,
      },
      {
        phase: GamePhase.LOBBY,
        turn_order: [],
        current_turn_index: 0,
        current_card_id: 0,
        current_category: null,
        used_card_ids: [],
      },
    );
    clearCategoryFallbackTimer();
    clearMyD20FallbackTimer();
    seenCategoryRollIdsRef.current.clear();
    categoryRollRef.current = IDLE_CATEGORY_ROLL;
    myD20RollRef.current = IDLE_D20_ROLL;
    setCategoryRoll(IDLE_CATEGORY_ROLL);
    setMyD20Roll(IDLE_D20_ROLL);
    setSelectedGuesserId(null);
    setPlayers(prev =>
      prev.map(p => ({
        ...p,
        score: 0,
        d20_roll: null,
      })),
    );
  };

  const activePlayerIdFromFsm = getActivePlayerId(room.turn_order, room.current_turn_index);
  const activePlayer = players.find(p => p.id === activePlayerIdFromFsm) || null;

  const activePlayerId = activePlayer?.id || playerId;
  // T-39: mímico em modo multi-device (usado pela modal da carta secreta)
  const isMultiMime = room.device_mode !== 'single' && playerId === activePlayerIdFromFsm;

  const renderPlayerList = () => (
    <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
      <h2 className="text-lg font-bold mb-2">Jogadores</h2>
      <ul className="grid grid-cols-1 gap-3">
        {players.map(player => (
          <li key={player.id} className="flex items-center gap-4 p-2 rounded-lg border outline">
            <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center overflow-hidden relative">
              {(() => {
                const avatarItem = avatars.find(a => a.key === Number(player.avatar ?? 0));
                return avatarItem ? (
                  <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-1" />
                ) : null;
              })()}
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold">{player.name}</div>
              <div className="text-xs text-on-surface-muted">
                {player.team ? `Equipe ${player.team}` : 'SOLO'} · Score {player.score}
              </div>
            </div>
            {isHost && player.id !== room.host_id && room.mode === 'TEAMS' && (
              <div className="flex items-center gap-2">
                <button
                  className={`text-xs px-2 py-1 rounded border ${
                    player.team === 'A' ? 'bg-primary text-white' : 'bg-surface border outline'
                  }`}
                  onClick={() => void runAction('Entrando no time A...', () => handleAssignTeam(player.id, 'A'))}
                >
                  A
                </button>
                <button
                  className={`text-xs px-2 py-1 rounded border ${
                    player.team === 'B' ? 'bg-secondary text-white' : 'bg-surface border outline'
                  }`}
                  onClick={() => void runAction('Entrando no time B...', () => handleAssignTeam(player.id, 'B'))}
                >
                  B
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  const renderActivePlayerHighlight = () => {
    if (!activePlayer) return null;
    return (
      <div className="bg-surface-elevated border outline-strong rounded-lg shadow-lg p-4 mb-4">
        <h2 className="text-lg font-bold mb-2">Turno Atual</h2>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center overflow-hidden">
            {(() => {
              const avatarItem = avatars.find(a => a.key === Number(activePlayer.avatar ?? 0));
              return avatarItem ? (
                <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-1" />
              ) : null;
            })()}
          </div>
          <div className="flex-1">
            <div className="text-xl font-bold">{activePlayer.name}</div>
            <div className="text-xs text-on-surface-muted">
              {activePlayer.team ? `Equipe ${activePlayer.team}` : 'SOLO'} · Score {activePlayer.score}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderD20Phase = () => {
    const me = players.find(p => p.id === playerId) || players[0] || null;
    const isTeams = room.mode === 'TEAMS';
    const leadersStage = isTeams && room.d20_stage === 'LEADERS';
    const orderStage = isTeams && room.d20_stage === 'ORDER';
    const isSingle = room.device_mode === 'single';

    // Participants for this stage
    const leaderA = players.find(p => p.id === room.team_a_leader_id) || null;
    const leaderB = players.find(p => p.id === room.team_b_leader_id) || null;
    const leaders = [leaderA, leaderB].filter(Boolean) as Player[];
    const participants = leadersStage ? leaders : players;

    // Check if current player is a participant
    const isParticipant = leadersStage
      ? (me && (me.id === room.team_a_leader_id || me.id === room.team_b_leader_id))
      : true;

    const getRevealedD20 = (p: Player): number | null => {
      if (me && p.id === me.id) {
        if (myD20Roll.phase === 'rolling') return null;
        if (myD20Roll.phase === 'revealed') return myD20Roll.targetValue ?? p.d20_roll ?? null;
        return p.d20_roll ?? null;
      }
      return p.d20_roll ?? null;
    };

    const dieState: DiceRollState<number> =
      myD20Roll.phase === 'rolling' || myD20Roll.phase === 'revealed'
        ? myD20Roll
        : me?.d20_roll != null && isParticipant
        ? {
            rollId: null,
            targetValue: me.d20_roll,
            startedAt: null,
            phase: 'revealed',
            rolledBy: me.id,
          }
        : IDLE_D20_ROLL;

    const isMyD20Rolling = dieState.phase === 'rolling';
    const myRevealedD20 = me && isParticipant ? getRevealedD20(me) : null;
    const myHasRolled = isMyD20Rolling || myRevealedD20 != null;

    const allRolled = participants.length > 0 && participants.every(p => getRevealedD20(p) != null);

    // Single mode: find next player to roll (first without d20_roll)
    const nextRoller = isSingle && !isTeams && !leadersStage && !orderStage
      ? participants.find(p => getRevealedD20(p) === null)
      : null;

    const sortedParticipants = [...participants].sort(
      (a, b) => (getRevealedD20(b) ?? -1) - (getRevealedD20(a) ?? -1),
    );

    // For ORDER stage, group by team with firstTeam first
    const renderLeaderboard = () => {
      if (orderStage) {
        const firstTeam = room.first_team || 'A';
        const teamA = participants.filter(p => p.team === 'A');
        const teamB = participants.filter(p => p.team === 'B');
        const sortedA = [...teamA].sort(
          (a, b) => (getRevealedD20(b) ?? -1) - (getRevealedD20(a) ?? -1),
        );
        const sortedB = [...teamB].sort(
          (a, b) => (getRevealedD20(b) ?? -1) - (getRevealedD20(a) ?? -1),
        );
        const first = firstTeam === 'A' ? sortedA : sortedB;
        const second = firstTeam === 'A' ? sortedB : sortedA;
        return [...first, ...second];
      }
      return sortedParticipants;
    };

    const displayPlayers = renderLeaderboard();

    return (
      <div className="flex flex-col gap-gutter-lg">
        {/* Header */}
        <header className="text-center flex flex-col gap-gutter-xs pt-gutter-sm">
          {orderStage && (
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-purple uppercase">
                {room.first_team === 'B' ? 'Time B começa!' : 'Time A começa!'}
              </span>
              <h2 className="font-headline text-headline-lg-mobile text-on-surface">
                Definindo a ordem dos times
              </h2>
              <p className="font-body text-body-md text-on-surface-muted">
                Todos rolam o d20 para definir a ordem dentro de cada time
              </p>
            </div>
          )}
          {!orderStage && (
            <>
              <span className="font-label text-label-sm text-purple uppercase">
                {leadersStage ? 'Definindo líderes' : 'Sorteio Inicial'}
              </span>
              <h2 className="font-headline text-headline-lg-mobile text-on-surface">
                {leadersStage ? 'Líderes rolam o d20' : 'Definindo a ordem!'}
              </h2>
              <p className="font-body text-body-md text-on-surface-muted">
                {leadersStage
                  ? 'Apenas os líderes de cada time rolam para definir quem começa'
                  : 'Quem tirar o maior número começa fazendo mímica'}
              </p>
            </>
          )}
        </header>

        {/* Center Stage: Geometric d20 Die */}
        <section className="bg-surface-elevated rounded-card border-2 border-outline shadow-card p-gutter-lg flex flex-col items-center gap-gutter-md">
          <D20Die
            rollId={dieState.rollId}
            startedAt={dieState.startedAt}
            phase={dieState.phase}
            value={dieState.targetValue}
            onAnimationComplete={handleD20AnimationComplete}
          />

          {!isSingle && (
            isParticipant ? (
            <button
              type="button"
              onClick={() => void runAction('Rolar dado...', () => me && handleD20Roll(me))}
              disabled={!me || myHasRolled}
              className={`state-change w-full inline-flex items-center justify-center gap-gutter-sm font-label text-label-lg px-gutter-lg py-gutter-md rounded-lg border-b-4 transition-transform duration-100 active:translate-y-0.5 ${
                me && !myHasRolled
                  ? 'bg-purple text-on-purple border-purple-shadow hover:opacity-95'
                  : 'bg-surface-container text-on-surface-muted border-outline cursor-default'
              }`}
            >
              <span>
                {isMyD20Rolling
                  ? 'Rolando...'
                  : myRevealedD20 != null
                  ? `Você tirou ${myRevealedD20}!`
                  : 'Rolar d20'}
              </span>
            </button>
            ) : (
              <p className="font-body text-body-md text-on-surface-muted text-center">
                {leadersStage ? 'Aguardando os líderes rolarem...' : 'Aguardando sua vez...'}
              </p>
            )
          )}

          {/* Single mode: roll for next player who hasn't rolled yet */}
          {isSingle && !isTeams && !leadersStage && !orderStage && nextRoller && (
            <div className="w-full flex flex-col gap-gutter-sm mt-2">
              <div className="flex items-center justify-center gap-gutter-sm bg-surface-container rounded-full px-gutter-md py-gutter-xs">
                <span className="font-label text-label-sm text-on-surface-muted">Vez de</span>
                <span className="font-label text-label-sm font-bold text-purple">
                  {nextRoller.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void runAction('Rolar dado...', () => handleD20Roll(nextRoller))}
                disabled={isMyD20Rolling}
                className={`state-change w-full inline-flex items-center justify-center gap-gutter-sm font-label text-label-lg px-gutter-lg py-gutter-md rounded-lg border-b-4 transition-transform duration-100 active:translate-y-0.5 ${
                  isMyD20Rolling
                    ? 'bg-surface-container text-on-surface-muted border-outline cursor-default'
                    : 'bg-purple text-on-purple border-purple-shadow hover:opacity-95'
                }`}
              >
                <span>
                  {isMyD20Rolling
                    ? 'Rolando...'
                    : `Rolar d20 para ${nextRoller.name}`}
                </span>
              </button>
            </div>
          )}
        </section>

        {/* Live Leaderboard */}
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-title text-title-lg text-on-surface">
              {orderStage ? 'Ordem por time' : 'Ordem da partida'}
            </h3>
            <span className="font-label text-label-sm text-on-surface-muted">
              {orderStage
                ? `${room.first_team === 'B' ? 'Time B' : 'Time A'} primeiro, depois ${room.first_team === 'B' ? 'Time A' : 'Time B'}`
                : 'Maior para menor'}
            </span>
          </div>

          <ol className="flex flex-col gap-gutter-sm">
            {displayPlayers.map((player, idx) => {
              const avatarItem = avatars.find(a => a.key === Number(player.avatar ?? 0));
              const revealedValue = getRevealedD20(player);
              const isLeader = idx === 0 && revealedValue != null;
              return (
                <li
                  key={player.id}
                  className={`bg-surface-elevated rounded-card border-2 p-gutter-md flex items-center justify-between gap-gutter-sm ${
                    isLeader ? 'border-purple' : 'border-outline'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className={`w-7 h-7 rounded-full font-mono text-label-sm flex items-center justify-center tabular-nums shrink-0 ${
                        isLeader
                          ? 'bg-cat-lazer-tint text-cat-lazer-ink'
                          : 'bg-surface-container text-on-surface-muted'
                      }`}
                    >
                      {idx + 1}º
                    </span>
                    <div className="w-10 h-10 rounded-full bg-surface-container border-2 border-outline flex items-center justify-center overflow-hidden shrink-0">
                      {avatarItem && <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-1" />}
                    </div>
                    <span className="font-title text-body-lg text-on-surface truncate">
                      {player.name}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded-full shrink-0 ${
                      isLeader
                        ? 'bg-purple text-on-purple'
                        : 'bg-surface-container text-on-surface'
                    }`}
                  >
                    <span className="font-mono text-label-lg tabular-nums">
                      {revealedValue ?? '—'}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Action Buttons */}
        {leadersStage && allRolled && (
          <button
            type="button"
            onClick={resolveLeadersInitial}
            disabled={!isHost}
            className={`state-change w-full py-3.5 px-6 rounded-lg font-label text-label-lg text-white transition border-b-4 ${
              isHost
                ? 'bg-primary hover:bg-primary-shadow border-primary-shadow active:translate-y-0.5'
                : 'bg-surface-container text-on-surface-muted cursor-not-allowed border-outline'
            }`}
          >
            {isHost ? 'Definir equipe inicial' : 'Aguardando o host...'}
          </button>
        )}

        {orderStage && allRolled && (
          <button
            type="button"
            onClick={resolveTurnOrder}
            disabled={!isHost}
            className={`state-change w-full py-3.5 px-6 rounded-lg font-label text-label-lg text-white transition border-b-4 ${
              isHost
                ? 'bg-primary hover:bg-primary-shadow border-primary-shadow active:translate-y-0.5'
                : 'bg-surface-container text-on-surface-muted cursor-not-allowed border-outline'
            }`}
          >
            {isHost ? 'Definir Ordem e Começar' : 'Aguardando o host iniciar...'}
          </button>
        )}

        {!isTeams && allRolled && (
          <button
            type="button"
            onClick={resolveTurnOrder}
            disabled={!isHost}
            className={`state-change w-full py-3.5 px-6 rounded-lg font-label text-label-lg text-white transition border-b-4 ${
              isHost
                ? 'bg-primary hover:bg-primary-shadow border-primary-shadow active:translate-y-0.5'
                : 'bg-surface-container text-on-surface-muted cursor-not-allowed border-outline'
            }`}
          >
            {isHost ? 'Definir Ordem e Começar' : 'Aguardando o host iniciar...'}
          </button>
        )}
      </div>
    );
  };

  const renderCategoryPhase = () => {
    const isSingle = room.device_mode === 'single';
    const isCategoryRolling = categoryRoll.phase === 'rolling';
    const revealedCategory =
      categoryRoll.phase === 'revealed'
        ? (categoryRoll.targetValue ?? room.current_category)
        : null;
    const canActCategory = room.device_mode === 'single' ? isHost : playerId === activePlayerIdFromFsm;
    const activeAvatar = avatars.find(a => a.key === Number(activePlayer?.avatar ?? 0));
    const legendItems: { key: RoomCategory; letter: string; label: string; bg: string }[] = [
      { key: 'Pessoa', letter: 'P', label: 'Pessoa', bg: 'bg-cat-pessoa' },
      { key: 'Objeto', letter: 'O', label: 'Objeto', bg: 'bg-cat-objeto' },
      { key: 'Acao', letter: 'A', label: 'Ação', bg: 'bg-cat-acao' },
      { key: 'Lazer', letter: 'L', label: 'Lazer', bg: 'bg-cat-lazer' },
      { key: 'Dificil', letter: 'D', label: 'Difícil', bg: 'bg-cat-dificil' },
      { key: 'Filme', letter: 'F', label: 'Filme', bg: 'bg-cat-filme' },
    ];

    return (
      <div className="flex flex-col gap-gutter-lg">
        {/* Top Banner: Active Player */}
        <header className="bg-surface-elevated rounded-card border-2 border-outline p-gutter-md flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-12 h-12 rounded-full bg-surface-container border-2 border-purple flex items-center justify-center overflow-hidden shrink-0">
              {activeAvatar && <img src={activeAvatar.src} alt={activeAvatar.label} className="w-full h-full object-contain p-1" />}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-sm text-on-surface-muted">
                {activePlayer?.team ? `Time ${activePlayer.team}` : 'Free for All'}
              </span>
              <h2 className="font-headline text-headline-md text-on-surface truncate">
                {activePlayer ? `Vez de ${activePlayer.name}!` : 'Vez do Mímico!'}
              </h2>
            </div>
          </div>
          <span className="px-gutter-sm py-gutter-xs rounded-full bg-cat-dificil-tint text-purple font-label text-label-sm shrink-0">
            Mímico
          </span>
        </header>

        {/* Center Stage: Stylized 6-sided Category Die */}
        <section className="bg-surface-elevated rounded-card border-2 border-outline shadow-card p-gutter-lg w-full flex flex-col items-center gap-gutter-md">
          <CategoryDice
            rollId={categoryRoll.rollId}
            startedAt={categoryRoll.startedAt}
            phase={categoryRoll.phase}
            currentCategory={categoryRoll.targetValue}
            onAnimationComplete={handleCategoryAnimationComplete}
          />

          <div className="text-center flex flex-col gap-gutter-xs">
            <span className="font-headline text-headline-lg-mobile text-purple">
              {isCategoryRolling
                ? 'Sorteando...'
                : revealedCategory === 'Filme'
                ? 'Filme & Série'
                : revealedCategory || 'Sorteie!'}
            </span>
            <p className="font-body text-body-md text-on-surface-muted">
              {isCategoryRolling
                ? 'Aguarde o dado parar...'
                : revealedCategory
                ? 'Categoria sorteada para esta rodada'
                : 'Role o dado para sortear a categoria'}
            </p>
          </div>

          {/* 6 Color-Coded Categories Legend */}
          <div className="w-full pt-gutter-sm border-t-2 border-outline grid grid-cols-3 sm:grid-cols-6 gap-y-3 gap-x-2">
            {legendItems.map(item => {
              const active = revealedCategory === item.key;
              return (
                <div key={item.key} className="flex flex-col items-center gap-gutter-xs">
                  <span
                    className={`w-9 h-9 rounded-full ${item.bg} font-label text-label-sm flex items-center justify-center ${
                      active ? 'text-on-purple ring-4 ring-cat-dificil-tint' : 'text-on-surface'
                    }`}
                  >
                    {item.letter}
                  </span>
                  <span
                    className={`text-label-sm ${
                      active ? 'font-label text-purple' : 'font-body text-on-surface-muted'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Action Stack */}
        <div className="flex flex-col gap-gutter-sm">
          {!isCategoryRolling && revealedCategory != null && !mimeSecretModalOpen ? (
            <button
              type="button"
              onClick={() => void runAction('Abrindo mímica...', room.device_mode !== 'single' ? handleVerMimica : handleStartMime)}
              disabled={!canActCategory}
              className={`state-change w-full inline-flex items-center justify-center gap-gutter-sm font-label text-label-lg px-gutter-lg py-gutter-md rounded-lg border-b-4 transition-transform duration-100 active:translate-y-0.5 ${
                canActCategory
                  ? 'bg-primary text-on-primary border-primary-shadow hover:bg-primary-shadow'
                  : 'bg-surface-container text-on-surface-muted border-outline cursor-not-allowed'
              }`}
            >
              <span>{!isSingle ? 'Ver Mímica' : (canActCategory ? 'Começar Mímica' : 'Aguardando o mímico começar...')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void runAction('Rolando categoria...', handleCategoryRoll)}
              disabled={!canActCategory || isCategoryRolling}
              className={`state-change w-full inline-flex items-center justify-center gap-gutter-sm font-label text-label-lg px-gutter-lg py-gutter-md rounded-lg border-b-4 transition-transform duration-100 active:translate-y-0.5 ${
                canActCategory && !isCategoryRolling
                  ? 'bg-purple text-on-purple border-purple-shadow hover:opacity-95'
                  : 'bg-surface-container text-on-surface-muted border-outline cursor-not-allowed'
              }`}
            >
              <span>
                {isCategoryRolling
                  ? 'Rolando...'
                  : canActCategory
                  ? 'Rolar Dado'
                  : `Aguardando ${activePlayer?.name || 'o mímico'} rolar os dados...`}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderMIMEActive = () => {
    const isSingle = room.device_mode === 'single';
    const isMimePlayer = !isSingle && playerId === activePlayerIdFromFsm;
    const canGuess =
      !isSingle &&
      !isMimePlayer &&
      (room.mode === 'TEAMS'
        ? (() => {
            const activeObj = players.find(p => p.id === activePlayerIdFromFsm);
            const meObj = players.find(p => p.id === playerId);
            // Opção B: só o time oposto ao do mímico pode acertar; ambos precisam de time definido
            return (
              !!activeObj &&
              !!meObj &&
              activeObj.team != null &&
              meObj.team != null &&
              meObj.team !== activeObj.team
            );
          })()
        : true);
    const currentCard = cards.find(c => c.id === room.current_card_id) || null;
    const cardPoints = currentCard?.points ?? 1;
    const isNoTimer = room.timer_duration_sec === 0;
    const waitingSingleStart = isSingle && !singleRoundStarted;
    const totalMs = Math.max(1000, (room.timer_duration_sec || 60) * 1000);
    const showCardFace = isSingle ? singleCardRevealed : isMimePlayer;

    return (
      <>
      <div className="bg-surface-elevated border-2 border-outline rounded-card p-gutter-lg shadow-card space-y-4">
        <h2 className="font-headline text-title-lg text-on-surface truncate">
          {isSingle
            ? waitingSingleStart
              ? `Passe o celular para ${activePlayer?.name || 'o mímico'}!`
              : 'Mímica em andamento!'
            : isMimePlayer
            ? 'Sua vez de fazer mímica!'
            : 'Adivinhe a mímica!'}
        </h2>

        {!isNoTimer && (
          <div className="flex justify-center">
            <ClockTimer remainingMs={remainingMs} durationMs={totalMs} />
          </div>
        )}

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-surface border border-outline">
          <div className="w-11 h-11 rounded-full bg-surface-container flex items-center justify-center overflow-hidden shrink-0 ring-2 ring-outline">
            {(() => {
              const avatarItem = avatars.find(a => a.key === Number(activePlayer?.avatar ?? 0));
              return avatarItem ? (
                <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-1" />
              ) : null;
            })()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-base text-on-surface truncate">
              {activePlayer?.name || 'Mímico'}
            </div>
            <div className="text-xs font-semibold text-on-surface-muted">
              {room.current_category ? `Categoria: ${room.current_category === 'Filme' ? 'Filme & Série' : CATEGORY_LABELS[room.current_category]}` : 'Categoria livre'}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-cat-lazer-tint text-cat-lazer-ink font-mono text-xs font-bold border border-cat-lazer shrink-0">
            +{cardPoints} {cardPoints === 1 ? 'pt' : 'pts'}
          </span>
        </div>

        <MimeCard
            revealed={showCardFace}
            label="Sua carta secreta"
            word={currentCard ? currentCard.palavra : 'Carta sorteada'}
            hint={currentCard?.dica}
            hiddenText={
              isSingle
                ? waitingSingleStart
                  ? `Toque abaixo para ${activePlayer?.name || 'o mímico'} ver a carta!`
                  : `Jogador ${activePlayer?.name || 'jogador'} está fazendo a mímica`
                : `Jogador ${activePlayer?.name || 'jogador'} está fazendo a mímica`
            }
          />

        {!isSingle && !isMimePlayer && (
          <div className="w-full space-y-1.5">
            {canGuess && (
              <div className="w-full space-y-1.5">
                <button
                  type="button"
                  onClick={() => void runAction('Confirmando acerto...', handleAcerteiMulti)}
                  disabled={isChecking}
                  className="flex-1 py-2.5 rounded-2xl bg-success text-white font-label text-label-lg border-2 border-on-surface shadow-button active:translate-y-0.5 active:shadow-none transition disabled:opacity-60 disabled:cursor-not-allowed h-full overflow-hidden"
                >
                  <span>{isChecking ? 'Verificando…' : 'Acertei!'}</span>
                </button>
              </div>
            )}
            {canGuess && (
              <span
                className="text-sm font-semibold text-cat-pessoa whitespace-nowrap ${
                  shakeGuess ? 'animate-shake' : ''
                }"
              >
                {guessError}
              </span>
            )}
          </div>
        )}

        {isSingle && waitingSingleStart && !singleCardRevealed && (
          <button
            type="button"
            onClick={() => setSingleCardRevealed(true)}
            className="state-change w-full py-3.5 rounded-2xl bg-primary text-white font-label text-label-lg border-b-4 border-primary-shadow hover:bg-primary-hover active:translate-y-0.5 transition"
          >
            Virar carta
          </button>
        )}

        {isSingle && waitingSingleStart && singleCardRevealed && (
          <button
            type="button"
            onClick={() => void runAction('Iniciando mímica...', handleStartSingleTimer)}
            className="state-change w-full py-3.5 rounded-2xl bg-success text-white font-label text-label-lg border-b-4 border-success-shadow hover:opacity-95 active:translate-y-0.5 transition"
          >
            Entendi, esconder carta e começar
          </button>
        )}

        {!isSingle ? isMimePlayer : (isHost && singleRoundStarted) && (
          <div className="bottom-action-bar flex gap-2">
            <button
              type="button"
              onClick={() => void runAction('Encerrando mímica...', handleTimerEnd)}
              className="state-change w-full py-3.5 px-3 rounded-2xl bg-primary text-white font-label text-label-lg border-b-4 border-primary-shadow hover:bg-primary-hover active:translate-y-0.5 transition"
            >
              Encerrar mímica
            </button>
            {isSingle && (
              <button
                type="button"
                onClick={() => void runAction('Confirmando acerto...', handleAcertei)}
                disabled={singleWinnerModalOpen || room.correct_guesser_id != null}
                className="state-change w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-label text-label-lg border-b-4 border-emerald-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Acertei!
              </button>
            )}
          </div>
        )}
      </div>
      {singleWinnerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-surface-elevated rounded-card border-2 border-outline shadow-card p-gutter-lg w-full max-w-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-on-surface text-center">
              Quem acertou?
            </h2>
            <div className="flex flex-col gap-gutter-sm max-h-64 overflow-y-auto">
              {players.filter(p => p.id !== activePlayer?.id).map(p => {
                const avatarItem = avatars.find(a => a.key === Number(p.avatar ?? 0));
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void runAction('Registrando acerto...', () => handleWinnerSelected(p.id))}
                    className="flex items-center gap-gutter-sm p-3 rounded-xl bg-surface border border-outline hover:bg-surface-container transition text-left"
                  >
                    <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center overflow-hidden shrink-0">
                      {avatarItem ? <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-1" /> : null}
                    </div>
                    <span className="font-bold text-on-surface truncate">{p.name}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void runAction('Cancelando...', handleCancelAcertei)}
              className="state-change w-full py-2.5 rounded-xl bg-surface-container text-on-surface font-label text-label-lg border-2 border-outline hover:bg-surface transition"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
      </>
    );
  };

  const renderPhase = () => {
    switch (room.phase) {
      case GamePhase.LOBBY: {
        const teamAPlayers = players.filter(p => p.team === 'A');
        const teamBPlayers = players.filter(p => p.team === 'B');
        const unassignedPlayers = players.filter(p => p.team == null);
        const me = players.find(p => p.id === playerId) || null;
        return (
          <div className="flex flex-col gap-5 pb-28">
            {/* 1. Header */}
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-on-surface-muted tracking-wide">
                  Sala da Família
                </p>
                <h1 className="text-2xl font-display font-extrabold text-on-surface truncate leading-tight">
                  {room.name || 'Sala'}
                </h1>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {room.device_mode !== 'single' && (
                  <>
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-surface-container border border-outline font-mono text-sm font-bold tracking-widest uppercase text-on-surface">
                      {code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void runAction('Compartilhando...', handleShare)}
                      aria-label="Compartilhar sala"
                      className="w-9 h-9 rounded-full bg-surface-elevated border border-outline shadow-sm flex items-center justify-center text-on-surface hover:bg-surface-container transition"
                    >
                      <Share className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </header>

            {/* 2. QR Code & Invite Card (oculto no modo 1 celular) */}
            {room.device_mode !== 'single' && (
            <section className="bg-surface-elevated rounded-3xl border border-outline shadow-card p-4 flex items-center gap-4">
              <div className="p-2 bg-white rounded-2xl border border-outline shrink-0">
                <QRCodeSVG value={roomUrl} size={96} />
              </div>
              <div className="flex-1 flex flex-col gap-3 min-w-0">
                <p className="text-sm text-on-surface-muted leading-snug">
                  Aponte a câmera para entrar na sala
                </p>
                <button
                  type="button"
                  onClick={() => void runAction('Copiando link...', handleCopyLink)}
                  className="state-change w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition active:translate-y-0.5"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" />
                      Copiar Link
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

            {room.device_mode === 'single' && (
              <div className="bg-surface-elevated rounded-2xl border border-outline shadow-card p-4 flex flex-col gap-3 mb-4">
                <button
                  type="button"
                  onClick={() => setShowAddPlayer(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-primary text-white font-bold transition"
                >
                  Adicionar jogador
                </button>
                {showAddPlayer && (
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={newPlayerName}
                      onChange={(e) => setNewPlayerName(e.target.value)}
                      placeholder="Nome do jogador"
                      className="w-full px-3 py-2 rounded-xl border border-outline bg-surface-elevated text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <AvatarPicker selectedKey={newPlayerAvatar} onChange={setNewPlayerAvatar} />
                    <button
                      type="button"
                      onClick={() => void runAction('Adicionando jogador...', handleAddLocalPlayer)}
                      className="w-full py-2.5 px-4 rounded-full bg-primary text-white font-bold"
                      disabled={!newPlayerName.trim() || newPlayerAvatar === null}
                    >
                      Adicionar
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4. Jogadores na sala */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-on-surface uppercase tracking-wider">
                  Jogadores na sala
                </h2>
                <span className="text-xs font-semibold text-on-surface-muted">
                  {players.length} {players.length === 1 ? 'jogador' : 'jogadores'}
                </span>
              </div>

              {room.mode === 'TEAMS' ? (
                <>
                  <div className="grid grid-cols-1 gap-3">
                    <section
                      onClick={() => joinTeam('A')}
                      className={`rounded-2xl border-2 p-4 cursor-pointer transition overflow-hidden ${
                        me?.team === 'A'
                          ? 'bg-blue-100/80 border-blue-500 ring-2 ring-blue-400'
                          : 'bg-blue-50/70 border-blue-200 hover:bg-blue-100/60 hover:border-blue-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-bold text-blue-700 uppercase tracking-wider">Time A</h3>
                        {me?.team === 'A' && (
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-200 px-2 py-0.5 rounded-full">Você</span>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        {teamAPlayers.map(player => {
                          const avatarItem = avatars.find(a => a.key === Number(player.avatar ?? 0));
                          const isLeader = room.team_a_leader_id === player.id;
                          const crownClass = isLeader
                            ? 'bg-amber-500 text-amber-950 rounded-full w-5 h-5 font-mono text-sm font-bold'
                            : 'bg-outline rounded-full w-5 h-5 font-mono text-sm text-on-surface cursor-pointer hover:bg-amber-100';
                          return (
                            <div
                              key={player.id}
                              className={`flex items-center gap-3 p-2 bg-white rounded-xl border shadow-sm ${
                                player.id === playerId ? 'border-blue-500' : 'border-blue-200'
                              }`}
                            >
                              {avatarItem && (
                                <img
                                  src={avatarItem.src}
                                  alt={avatarItem.label}
                                  className="w-10 h-10 rounded-full object-contain p-1 bg-surface-container"
                                />
                              )}
                              <span className="font-semibold text-on-surface truncate flex-1 min-w-0">
                                {player.name}
                                {player.id === playerId && (
                                  <span className="text-blue-600 text-xs font-normal ml-1">(você)</span>
                                )}
                              </span>
                              {isLeader && (
                                <Crown className="w-5 h-5 shrink-0 text-amber-500 fill-amber-200" />
                              )}
                              {isHost && (
                                <>
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      void runAction('Entrando no time B...', () => handleAssignTeam(player.id, 'B'));
                                    }}
                                    className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700 hover:bg-red-200 transition shrink-0"
                                    title="Mover para Time B"
                                  >
                                    → B
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={isLeader ? 'Remover líder do Time A' : 'Definir como líder do Time A'}
                                    onClick={e => {
                                      e.stopPropagation();
                                      setTeamLeader(player.id, 'A');
                                    }}
                                    className="shrink-0"
                                  >
                                    <Crown className={crownClass} />
                                  </button>
                                </>
                              )}
                            </div>
                          );
                        })}
                        {teamAPlayers.length === 0 && (
                          <div className="text-center text-xs text-blue-500 py-4 border-2 border-dashed border-blue-300 rounded-xl">
                            Toque para entrar no Time A
                          </div>
                        )}
                      </div>
                    </section>

                    <section
                      onClick={() => joinTeam('B')}
                      className={`rounded-2xl border-2 p-4 cursor-pointer transition overflow-hidden ${
                        me?.team === 'B'
                          ? 'bg-red-100/80 border-red-500 ring-2 ring-red-400'
                          : 'bg-red-50/70 border-red-200 hover:bg-red-100/60 hover:border-red-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-bold text-red-700 uppercase tracking-wider">Time B</h3>
                        {me?.team === 'B' && (
                          <span className="text-[10px] font-bold text-red-700 bg-red-200 px-2 py-0.5 rounded-full">Você</span>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        {teamBPlayers.map(player => {
                          const avatarItem = avatars.find(a => a.key === Number(player.avatar ?? 0));
                          const isLeader = room.team_b_leader_id === player.id;
                          const crownClass = isLeader
                            ? 'bg-amber-500 text-amber-950 rounded-full w-5 h-5 font-mono text-sm font-bold'
                            : 'bg-outline rounded-full w-5 h-5 font-mono text-sm text-on-surface cursor-pointer hover:bg-amber-100';
                          return (
                            <div
                              key={player.id}
                              className={`flex items-center gap-3 p-2 bg-white rounded-xl border shadow-sm ${
                                player.id === playerId ? 'border-red-500' : 'border-red-200'
                              }`}
                            >
                              {avatarItem && (
                                <img
                                  src={avatarItem.src}
                                  alt={avatarItem.label}
                                  className="w-10 h-10 rounded-full object-contain p-1 bg-surface-container"
                                />
                              )}
                              <span className="font-semibold text-on-surface truncate flex-1 min-w-0">
                                {player.name}
                                {player.id === playerId && (
                                  <span className="text-red-600 text-xs font-normal ml-1">(você)</span>
                                )}
                              </span>
                              {isLeader && (
                                <Crown className="w-5 h-5 shrink-0 text-amber-500 fill-amber-200" />
                              )}
                              {isHost && (
                                <>
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      void runAction('Entrando no time A...', () => handleAssignTeam(player.id, 'A'));
                                    }}
                                    className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700 hover:bg-blue-200 transition shrink-0"
                                    title="Mover para Time A"
                                  >
                                    → A
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={isLeader ? 'Remover líder do Time B' : 'Definir como líder do Time B'}
                                    onClick={e => {
                                      e.stopPropagation();
                                      setTeamLeader(player.id, 'B');
                                    }}
                                    className="shrink-0"
                                  >
                                    <Crown className={crownClass} />
                                  </button>
                                </>
                              )}
                            </div>
                          );
                        })}
                        {teamBPlayers.length === 0 && (
                          <div className="text-center text-xs text-red-500 py-4 border-2 border-dashed border-red-300 rounded-xl">
                            Toque para entrar no Time B
                          </div>
                        )}
                      </div>
                    </section>
                  </div>

                  {unassignedPlayers.length > 0 && (
                    <div className="text-center text-xs font-semibold text-on-surface-muted bg-surface-elevated border border-dashed border-outline rounded-xl py-2 px-3">
                      Sem time: {unassignedPlayers.map(p => p.name).join(', ')}
                    </div>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      onClick={sortLeaders}
                      className="w-full py-2.5 px-4 rounded-xl bg-white border-2 border-purple-500 text-purple-700 hover:bg-purple-50 active:scale-[0.99] transition font-semibold text-sm flex items-center justify-center gap-2 shadow-sm"
                    >
                      <Dice className="w-4 h-4" />
                      Sortear líderes
                    </button>
                  )}
                </>
              ) : players.length > 0 ? (
                <ul className="grid grid-cols-2 gap-3">
                  {players.map(player => {
                    const isPlayerHost = player.id === room.host_id;
                    const avatarItem = avatars.find(a => a.key === Number(player.avatar ?? 0));
                    const ringClass =
                      player.team === 'A'
                        ? 'ring-2 ring-blue-500'
                        : player.team === 'B'
                        ? 'ring-2 ring-red-500'
                        : 'ring-2 ring-outline';
                    return (
                      <li
                        key={player.id}
                        className="bg-surface-elevated rounded-2xl border border-outline shadow-sm p-3 flex items-center gap-2.5 min-w-0"
                      >
                        <div className="relative shrink-0">
                          <div
                            className={`w-10 h-10 rounded-full bg-surface-container flex items-center justify-center overflow-hidden ${ringClass}`}
                          >
                            {avatarItem ? (
                              <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-1" />
                            ) : null}
                          </div>
                          {isPlayerHost && (
                            <span
                              title="Host"
                              aria-label="Host"
                              className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-500 border-2 border-white"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col items-start gap-0.5">
                          <span className="text-sm font-bold text-on-surface truncate w-full">
                            {player.name}
                          </span>
                          {room.mode === 'TEAMS' && (
                            <button
                              type="button"
                              disabled={!isHost}
                              onClick={() =>
                                void runAction('Alternando time...', () =>
                                  handleAssignTeam(player.id, player.team === 'A' ? 'B' : 'A')
                                )
                              }
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold transition ${
                                player.team === 'B'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-blue-100 text-blue-700'
                              } ${isHost ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                            >
                              {player.team === 'B' ? 'Time B' : 'Time A'}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="bg-surface-elevated rounded-2xl border border-outline p-6 text-center text-sm text-on-surface-muted">
                  Nenhum jogador ainda.
                </div>
              )}
            </section>

            {/* 5. Sticky/Bottom Action Bar */}
            <div className="fixed bottom-0 left-0 right-0 bg-surface/95 backdrop-blur border-t border-outline p-4 z-40">
              <div className="max-w-lg mx-auto">
                <button
                  type="button"
                  onClick={() => void runAction('Iniciando partida...', startGame)}
                  disabled={!isHost}
                  className={`state-change w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl text-white font-bold transition border-b-4 ${
                    isHost
                      ? 'bg-primary hover:bg-primary-shadow border-primary-shadow active:translate-y-0.5'
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed border-gray-400'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>
                    Iniciar Partida ({players.length} {players.length === 1 ? 'jogador' : 'jogadores'})
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      }

      case GamePhase.ROLL_D20:
        return renderD20Phase();
      
      case GamePhase.TURN_READY: {
        const isSingle = room.device_mode === 'single';
        const canStartTurn = isSingle ? isHost : playerId === activePlayerIdFromFsm;
        return (
          <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
            {renderActivePlayerHighlight()}
            <div className="mt-4">
              <button
                onClick={() => void runAction('Começando turno...', handleStartTurn)}
                disabled={!canStartTurn}
                className={`w-full py-3 rounded-lg text-white font-bold transition border-b-4 ${
                  canStartTurn
                    ? 'bg-primary hover:bg-primary-shadow border-primary-shadow'
                    : 'bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300'
                }`}
              >
                {canStartTurn
                  ? activePlayer
                    ? `Começar Turno (${activePlayer.name})`
                    : 'Começar Turno'
                  : activePlayer
                  ? `Aguardando ${activePlayer.name} começar o turno...`
                  : 'Aguardando o jogador da vez...'}
              </button>
            </div>
          </div>
        );
      }
      
      case GamePhase.ROLL_CATEGORY:
        return renderCategoryPhase();
      
      case GamePhase.MIME_ACTIVE:
        return renderMIMEActive();
      
      case GamePhase.ROUND_RESULT: {
        const revealedCard = cards.find(c => c.id === room.current_card_id) || null;
        const activeId = getActivePlayerId(room.turn_order || [], room.current_turn_index || 0);
        const activePlayerForResult = players.find(p => p.id === activeId) || null;
        const guessers = players.filter(
          p =>
            p.id !== activeId &&
            (room.mode !== 'TEAMS' || !activePlayerForResult || p.team !== activePlayerForResult.team),
        );
        const correctGuesser = players.find(p => p.id === room.correct_guesser_id) || null;
        const roundPoints = revealedCard?.points ?? 1;
        const timerEndsAtMs = parseIsoMs(room.timer_ends_at);
        const timedOutWithoutWinner =
          !correctGuesser &&
          room.timer_duration_sec > 0 &&
          (timerEndsAtMs != null
            ? Date.now() + 1500 >= timerEndsAtMs
            : true); // manual "Encerrar mímica" zera timer_ends_at → sem vencedor
        const noWinnerBanner = (
          <div className="flex flex-col items-center justify-center py-4 px-4 rounded-2xl border-2 border-red-400 bg-red-50 -rotate-1 shadow-sm">
            <span className="font-display font-extrabold text-2xl sm:text-3xl text-red-600 tracking-wide drop-shadow-sm text-center">
              Ninguém Acertou!
            </span>
          </div>
        );

        // Ready-check: todos os jogadores confirmam para avançar
        const confirmedCount = nextRoundReadyIds.size;
        const totalPlayers = players.length;
        const allConfirmed = totalPlayers > 0 && confirmedCount >= totalPlayers;
        const hasConfirmed = nextRoundReadyIds.has(playerId);

        return (
          <div className="bg-surface-elevated border outline-strong rounded-card p-5 shadow-card space-y-4">
            <h2 className="text-lg font-bold">Resultado da Rodada</h2>
            <MimeCard
              revealed={true}
              label={room.current_category ? CATEGORY_LABELS[room.current_category] : "Carta revelada"}
              word={revealedCard ? revealedCard.palavra : "—"}
              hint={revealedCard?.dica}
            />

            {/* Se houve acerto, mostra quem acertou */}
            {correctGuesser ? (
              <div className="flex items-center gap-3 p-2 rounded-lg border-2 border-success bg-cat-acao-tint">
                <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center bg-surface-container shrink-0">
                  {(() => {
                    const avatarItem = avatars.find(a => a.key === Number(correctGuesser.avatar ?? 0));
                    return avatarItem ? <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-0.5" /> : null;
                  })()}
                </div>
                <span className="flex-1 font-semibold text-sm">{correctGuesser.name}</span>
                <span className="text-xs text-on-surface-muted">{correctGuesser.score ?? 0} pts</span>
              </div>
            ) : timedOutWithoutWinner ? (
              noWinnerBanner
            ) : (
              <>
                <div className="text-sm font-semibold">Quem acertou a mímica?</div>
                <div className="grid grid-cols-1 gap-2">
                  {guessers.map(p => {
                    const selected = selectedGuesserId === p.id;
                    const avatarItem = avatars.find(a => a.key === Number(p.avatar ?? 0));
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedGuesserId(selected ? null : p.id)}
                        className={`flex items-center gap-3 p-2 rounded-lg border-2 text-left transition ${
                          selected
                            ? "border-primary bg-primary/10"
                            : "border-transparent bg-surface outline"
                        }`}
                      >
                        <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center bg-surface-container">
                          {avatarItem && <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-0.5" />}
                        </div>
                        <span className="flex-1 font-semibold text-sm">{p.name}</span>
                        <span className="text-xs text-on-surface-muted">{p.score} pts</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Ready-check button - TODOS os jogadores veem e clicam */}
            {room.device_mode === 'single' ? (
              <button
                type="button"
                onClick={() => void runAction('Finalizando rodada...', () => handleRoundResult(correctGuesser ? correctGuesser.id : selectedGuesserId ?? null))}
                className="w-full py-3 rounded-lg text-white font-bold transition bg-primary hover:bg-primary-shadow border-b-4 border-primary-shadow"
              >
                Próxima rodada
              </button>
            ) : (
              <>
            <button
              type="button"
              onClick={() => void runAction('Próxima rodada...', () => handleNextRoundReady(correctGuesser ? correctGuesser.id : selectedGuesserId ?? null))}
              disabled={hasConfirmed || allConfirmed}
              className={`w-full py-3 rounded-lg text-white font-bold transition ${
                hasConfirmed || allConfirmed
                  ? 'bg-gray-200 text-gray-500 cursor-not-allowed border-b-4 border-gray-300'
                  : 'bg-primary hover:bg-primary-shadow border-b-4 border-primary-shadow'
              }`}
            >
              {hasConfirmed
                ? `Aguardando demais... (${confirmedCount}/${totalPlayers})`
                : allConfirmed
                ? 'Avançando...'
                : 'Próxima rodada'}
            </button>

            {/* Lista discreta de quem já confirmou */}
            {confirmedCount > 0 && (
              <div className="text-center text-xs text-on-surface-muted">
                Confirmados: {Array.from(nextRoundReadyIds).map(id => {
                  const p = players.find(pl => pl.id === id);
                  return p ? p.name : id.slice(0, 6);
                }).join(', ')}
              </div>
            )}
              </>
            )}

            {(isHost || (room.device_mode !== 'single' && playerId === activePlayerIdFromFsm)) && (
              <button
                type="button"
                onClick={() => void runAction('Encerrando jogo...', handleEndGame)}
                className="w-full py-2 rounded-lg border outline text-sm font-semibold hover:bg-surface-container transition"
              >
                Encerrar / Ver pódio
              </button>
            )}
          </div>
        );
      }

      case GamePhase.GAME_OVER: {
        const podium = [...players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 3);
        const medals = ['🥇', '🥈', '🥉'];
        return (
          <div className="bg-surface-elevated border outline-strong rounded-card p-5 shadow-card space-y-4">
            <h2 className="text-xl font-display font-extrabold text-center">Fim de Jogo</h2>
            <div className="space-y-2">
              {podium.map((p, idx) => {
                const avatarItem = avatars.find(a => a.key === Number(p.avatar ?? 0));
                return (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 p-3 rounded-lg bg-surface border outline"
                  >
                    <span className="text-2xl w-8 text-center">{medals[idx] || idx + 1}</span>
                    <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center bg-surface-container">
                      {avatarItem && <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-0.5" />}
                    </div>
                    <div className="flex-1 font-bold">{p.name}</div>
                    <div className="font-mono font-bold text-primary">{p.score ?? 0} pts</div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void runAction('Resetando jogo...', handleGameOverReset)}
              disabled={!isHost}
              className={`state-change w-full py-3.5 rounded-2xl font-label text-label-lg text-white transition border-b-4 ${
                isHost
                  ? 'bg-primary hover:bg-primary-shadow border-primary-shadow active:translate-y-0.5'
                  : 'bg-surface-container text-on-surface-muted cursor-not-allowed border-outline'
              }`}
            >
              {isHost ? 'Jogar novamente' : 'Aguardando o host...'}
            </button>
          </div>
        );
      }
      
      default:
        return null;
    }
  };

  return (
    <main className={`flex-1 ${room.phase === GamePhase.LOBBY ? 'p-4 sm:p-6' : 'p-8'}`}>
      <LoadingOverlay show={redirecting} label="Redirecionando para entrar na sala..." />
      {room.phase !== GamePhase.LOBBY && (
        <div className="grid grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 mb-6">
          <Link href="/" className="text-sm text-on-surface-muted justify-self-start whitespace-nowrap">
            ← Voltar
          </Link>
          <h1 className="text-xl font-display font-bold text-center truncate whitespace-nowrap overflow-hidden text-ellipsis min-w-0">
            {room.name || code}
          </h1>
          <div ref={menuRef} className="relative justify-self-end">
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="p-2 rounded-lg hover:bg-surface-container"
              aria-label="Menu"
              aria-expanded={menuOpen}
            >
              <Menu className="w-6 h-6" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full mt-2 bg-surface-elevated border-2 border-outline rounded-2xl shadow-card p-2 z-50 whitespace-nowrap flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setRankingModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-surface-container text-on-surface"
                >
                  <span>🏆 Ranking de pontos</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setUrlModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-surface-container text-on-surface"
                >
                  <Share2 className="w-4 h-4" /> Ver URL da sala
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {error && <div className="bg-red-100 border border-red-200 text-red-800 rounded-lg p-3 mb-4 text-sm">{error}</div>}
      {toast && <div className="bg-green-100 border border-green-200 text-green-800 rounded-lg p-3 mb-4 text-sm">{toast}</div>}

      {rankingModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-elevated border-2 border-outline rounded-card p-6 max-w-sm w-full shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-headline font-bold">Ranking de pontos</h2>
              <button
                type="button"
                onClick={() => setRankingModalOpen(false)}
                className="p-1 rounded hover:bg-surface-container"
                aria-label="Fechar ranking"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-on-surface-muted font-semibold">
              Meta da partida:{' '}
              <span className="font-mono text-primary font-bold">
                {(room.goal_score ?? 15) === 0 ? 'Sem limite' : `${room.goal_score ?? 15} pts`}
              </span>
            </p>
            <div className="space-y-2">
              {[...players]
                .sort((a, b) => b.score - a.score)
                .map((p, idx) => {
                  const avatarItem = avatars.find(a => a.key === Number(p.avatar ?? 0));
                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 p-2.5 rounded-2xl bg-surface border border-outline"
                    >
                      <span className="w-6 text-center font-mono text-xs font-bold text-on-surface-muted">
                        {idx + 1}º
                      </span>
                      <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center bg-surface-container shrink-0">
                        {avatarItem && (
                          <img src={avatarItem.src} alt={avatarItem.label} className="w-full h-full object-contain p-0.5" />
                        )}
                      </div>
                      <span className="flex-1 text-sm font-bold truncate">{p.name}</span>
                      <span className="font-mono text-sm font-extrabold text-primary">
                        {p.score} pts
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {urlModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-elevated border outline-strong rounded-card p-6 max-w-sm w-full shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">URL da Sala</h2>
              <button
                onClick={() => setUrlModalOpen(false)}
                className="p-1 rounded hover:bg-surface-container"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm font-mono break-all bg-surface p-2 rounded border outline">
              {typeof window !== 'undefined' ? `${window.location.origin}/sala/${code}` : `/sala/${code}`}
            </p>
            <button
              onClick={() => {
                const url = typeof window !== 'undefined' ? `${window.location.origin}/sala/${code}` : `/sala/${code}`;
                navigator.clipboard.writeText(url);
                showToast('URL copiada!');
              }}
              className="w-full flex items-center justify-center gap-2 bg-primary text-white py-2 rounded-lg font-bold hover:bg-primary-shadow transition"
            >
              <CopyIcon className="w-4 h-4" /> Copiar URL
            </button>
          </div>
        </div>
      )}

      <ConfettiBurst trigger={confettiTrigger} points={confettiPoints} />

      {/* T-39/T-40: modal da carta secreta (somente modo multi, para o mímico).
          Renderizado via portal para fora de qualquer container com transform/overflow,
          com overlay full-screen e card estilo baralho (5:7). */}
      {isMultiMime && mimeSecretModalOpen && typeof document !== 'undefined' && (
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
            <div className="bg-surface-elevated border-2 border-outline rounded-card p-4 shadow-card space-y-4 flex flex-col items-center">
              <ModalMimeCard
                revealed={mimeSecretRevealed}
                word={previewCard ? previewCard.palavra : null}
                hint={previewCard ? previewCard.dica : null}
                category={room.current_category ? CATEGORY_LABELS[room.current_category] : 'Mímica'}
              />
              {mimeSecretRevealed && (
                <button
                  type="button"
                  onClick={() => void runAction('Preparando mímica...', handleMimeReady)}
                  className="state-change w-full py-3.5 rounded-2xl bg-primary text-white font-label text-label-lg border-b-4 border-primary-shadow hover:bg-primary-hover active:translate-y-0.5 transition"
                >
                  Começar Mímica
                </button>
              )}
            </div>
          </div>,
          document.body,
        )
      )}

      <div key={room.phase} className="surface-enter">
        <LoadingOverlay show={actionCount > 0} label={actionLabel} />
        {renderPhase()}
      </div>
    </main>
  );
}