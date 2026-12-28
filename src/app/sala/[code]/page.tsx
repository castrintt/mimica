'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import supabase from '@/lib/supabase';
import { Menu, X, CopyIcon, Share2 } from 'lucide-react';
import type { Room, Player, RoomMode, RoomCategory } from '@/lib/types';
import { avatars } from '@/data/avatars';
import { getPlayerId } from '@/lib/player';
import {
  GamePhase,
  isValidTransition,
  getActivePlayerId,
  resolveD20Order,
} from '@/lib/fsm';
import { D20Die } from '@/components/D20Die';
import { CategoryDice, CATEGORY_FACES } from '@/components/CategoryDice';
import cardsData from '@/data/cards.json';

interface CardData {
  id: number;
  categoria: string;
  palavra: string;
  dica: string;
}
const cards = cardsData as CardData[];

export default function SalaPage({ params }: { params: { code: string } }) {
  const code = params.code;
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [urlModalOpen, setUrlModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const playerId = getPlayerId();
  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  };

  // Local UI animation states
  const [rollRolling, setRollRolling] = useState(false);
  const [categoryRolling, setCategoryRolling] = useState(false);
  const [categoryPreview, setCategoryPreview] = useState<RoomCategory | null>(null);
  const [livreChoiceOpen, setLivreChoiceOpen] = useState(false);
  const [livreChoice, setLivreChoice] = useState<RoomCategory | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [selectedGuesserId, setSelectedGuesserId] = useState<string | null>(null);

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

      const { data: playersData, error: playersError } = await supabase
        .from('players')
        .select('*')
        .eq('room_code', code);
      if (!playersError) setPlayers(playersData || []);
    };

    load();

    channel = supabase.channel(`sala-${code}`);
    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${code}` },
        (payload: { new?: Room }) => {
          if (payload.new) {
            setRoom(payload.new);
            setIsHost(playerId === payload.new.host_id);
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
          if (!error) setPlayers(data || []);
        },
      )
      .subscribe();

    return () => {
      channel && supabase.removeChannel(channel);
    };
  }, [code, playerId]);

  useEffect(() => {
    if (!room || room.phase !== GamePhase.MIME_ACTIVE || !room.timer_ends_at) {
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
        if (!triggered && (playerId === room.host_id || playerId === getActivePlayerId(room.turn_order, room.current_turn_index))) {
          triggered = true;
          supabase
            .from("rooms")
            .update({ phase: GamePhase.ROUND_RESULT })
            .eq("code", code);
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [room?.phase, room?.timer_ends_at, room?.host_id, room?.turn_order, room?.current_turn_index, code, playerId]);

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
    const { error } = await supabase
      .from('rooms')
      .update({ phase: GamePhase.ROLL_D20 })
      .eq('code', code);
    if (error) setError(error.message);
  };

  const handleD20Roll = async (player: Player) => {
    if (player.d20_roll != null) return;
    const roll = Math.floor(Math.random() * 20) + 1;
    await supabase
      .from('players')
      .update({ d20_roll: roll })
      .eq('id', player.id);
    setPlayers(prev =>
      prev.map(p => (p.id === player.id ? { ...p, d20_roll: roll } : p)),
    );
  };

  const resolveTurnOrder = async () => {
    if (!isHost) return;
    const { turnOrder, reRollIds, resolved } = resolveD20Order(players);

    if (!resolved) {
      const reRollPromises = reRollIds.map(id => {
        const player = players.find((p) => p.id === id);
        if (player) {
          const roll = Math.floor(Math.random() * 20) + 1;
          return supabase
            .from('players')
            .update({ d20_roll: roll })
            .eq('id', id);
        }
        return Promise.resolve();
      });
      await Promise.all(reRollPromises);
      const refreshedPlayers = await supabase
        .from('players')
        .select('*')
        .eq('room_code', code);
      setPlayers(refreshedPlayers.data || []);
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

  const handleCategorySelect = async (category: RoomCategory | null) => {
    if (!category) return;
    const selectedCategory = category === 'Livre' ? 'Pessoa' : category;
    await supabase
      .from('rooms')
      .update({ current_category: selectedCategory })
      .eq('code', code);
    setCategoryPreview(selectedCategory);
  };

  const handleCategoryRoll = async () => {
    if (!room || !isHost) return;
    setCategoryRolling(true);
    const categories = CATEGORY_FACES;
    const randomIndex = Math.floor(Math.random() * categories.length);
    const selectedCategory = categories[randomIndex];
    await supabase
      .from('rooms')
      .update({ current_category: selectedCategory })
      .eq('code', code);
    setRoom(prev => (prev ? { ...prev, current_category: selectedCategory } : prev));
    setCategoryPreview(selectedCategory);
    setCategoryRolling(false);
  };

  const handleStartTurn = async () => {
    if (!isHost || !isValidTransition(room.phase as GamePhase, GamePhase.ROLL_CATEGORY)) return;
    const { error } = await supabase
      .from('rooms')
      .update({ phase: GamePhase.ROLL_CATEGORY })
      .eq('code', code);
    if (error) {
      setError(error.message);
      return;
    }
    setRoom(prev => (prev ? { ...prev, phase: GamePhase.ROLL_CATEGORY } : prev));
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

  const handleTimerEnd = async () => {
    if (!isValidTransition(room.phase as GamePhase, GamePhase.ROUND_RESULT)) return;
    await supabase
      .from('rooms')
      .update({ phase: GamePhase.ROUND_RESULT })
      .eq('code', code);
  };

  const handleRoundResult = async (winnerId?: string | null) => {
    if (!isHost) return;
    if (winnerId) {
      const winner = players.find(p => p.id === winnerId);
      if (winner) {
        const nextScore = (winner.score ?? 0) + 1;
        const { error: scoreErr } = await supabase
          .from('players')
          .update({ score: nextScore })
          .eq('id', winnerId);
        if (scoreErr) {
          setError(scoreErr.message);
          return;
        }
        setPlayers(prev => prev.map(p => (p.id === winnerId ? { ...p, score: nextScore } : p)));
      }
    }
    setSelectedGuesserId(null);
    const nextIndex = room.turn_order.length > 0
      ? (room.current_turn_index + 1) % room.turn_order.length
      : 0;
    const { error: roomErr } = await supabase
      .from('rooms')
      .update({
        phase: GamePhase.TURN_READY,
        current_turn_index: nextIndex,
        current_category: null,
      })
      .eq('code', code);
    if (roomErr) setError(roomErr.message);
  };

  const handleEndGame = async () => {
    if (!isHost) return;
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
    await supabase
      .from('rooms')
      .update({
        phase: GamePhase.LOBBY,
        turn_order: [],
        current_turn_index: 0,
        current_card_id: 0,
        current_category: null,
        used_card_ids: [],
      })
      .eq('code', code);
    setSelectedGuesserId(null);
    setPlayers(prev => prev.map(p => ({ ...p, score: 0, d20_roll: null })));
  };

  const activePlayerIdFromFsm = getActivePlayerId(room.turn_order, room.current_turn_index);
  const activePlayer = players.find(p => p.id === activePlayerIdFromFsm) || null;

  const activePlayerId = activePlayer?.id || playerId;

  const renderPlayerList = () => (
    <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
      <h2 className="text-lg font-bold mb-2">Jogadores</h2>
      <ul className="grid grid-cols-1 gap-3">
        {players.map(player => (
          <li key={player.id} className="flex items-center gap-4 p-2 rounded-lg border outline">
            <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center overflow-hidden relative">
              {(() => {
                const avatarKey = Number(player.avatar ?? 0);
                const avatarSvg = avatars.find(a => a.key === avatarKey)?.svg;
                return avatarSvg ? (
                  <span dangerouslySetInnerHTML={{ __html: avatarSvg }} />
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
                  onClick={() => handleAssignTeam(player.id, 'A')}
                >
                  A
                </button>
                <button
                  className={`text-xs px-2 py-1 rounded border ${
                    player.team === 'B' ? 'bg-secondary text-white' : 'bg-surface border outline'
                  }`}
                  onClick={() => handleAssignTeam(player.id, 'B')}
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
              const avatarKey = Number(activePlayer.avatar ?? 0);
              const avatarSvg = avatars.find(a => a.key === avatarKey)?.svg;
              return avatarSvg ? (
                <span dangerouslySetInnerHTML={{ __html: avatarSvg }} />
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
    return (
      <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
        <h2 className="text-lg font-bold mb-2">Rolar d20</h2>
        <div className="grid grid-cols-2 gap-4">
          {players.map(player => (
            <div key={player.id} className="flex items-center gap-3">
              <D20Die value={player.d20_roll} isRolling={false} layoutId={`d20-die-${player.id}`} />
              <button
                onClick={() => handleD20Roll(player)}
                className="bg-gray-100 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300"
              >
                Rolar d20
              </button>
            </div>
          ))}
        </div>
        {players.every(p => p.d20_roll != null) && (
          <button
            onClick={resolveTurnOrder}
            disabled={!isHost}
            className={`w-full py-3 rounded-lg text-white font-bold transition border-b-4 ${
              isHost
                ? 'bg-primary hover:bg-primary-shadow border-primary-shadow'
                : 'bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300'
            }`}
          >
            Definir Ordem e Começar
          </button>
        )}
      </div>
    );
  };

  const renderCategoryPhase = () => {
    return (
      <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
        <h2 className="text-lg font-bold mb-2">Rolar Categoria</h2>
        <div className="flex items-center gap-4 mb-4">
          <CategoryDice isRolling={categoryRolling} currentCategory={categoryPreview} layoutId="category-dice" />
        </div>
        <div className="text-center text-lg font-bold">
          {categoryPreview ? `Categoria atual: ${categoryPreview}` : 'Aguardando...'}
        </div>
        {players.every(p => p.d20_roll != null) && (
          <button
            onClick={handleCategoryRoll}
            disabled={!isHost}
            className={`w-full py-3 rounded-lg text-white font-bold transition border-b-4 ${
              isHost
                ? 'bg-primary hover:bg-primary-shadow border-primary-shadow'
                : 'bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300'
            }`}
          >
            Rolar Dado
          </button>
        )}
        {players.every(p => p.d20_roll != null) && !categoryPreview && (
          <div className="text-center text-gray-500 py-4">
            {activePlayer ? `${activePlayer.name} sortear a categoria...` : 'Aguardando...'}
          </div>
        )}
      </div>
    );
  };

  const renderMIMEActive = () => {
    const isMimePlayer = playerId === activePlayerIdFromFsm;
    const currentCard = cards.find(c => c.id === room.current_card_id) || null;
    const totalMs = Math.max(1000, (room.timer_duration_sec || 60) * 1000);
    const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
    const secondsLeft = Math.ceil(remainingMs / 1000);

    return (
      <div className="bg-surface-elevated border outline-strong rounded-card p-5 shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Mímico Ativo</h2>
          <span className="font-mono font-bold text-lg text-primary">{secondsLeft}s</span>
        </div>

        <div className="w-full h-3 rounded-full bg-surface-container overflow-hidden border outline">
          <div
            className={`h-full transition-colors ${secondsLeft <= 10 ? "bg-red-500" : "bg-primary"}`}
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center overflow-hidden">
            {(() => {
              const avatarKey = Number(activePlayer?.avatar ?? 0);
              const avatarSvg = avatars.find(a => a.key === avatarKey)?.svg;
              return avatarSvg ? (
                <span dangerouslySetInnerHTML={{ __html: avatarSvg }} />
              ) : null;
            })()}
          </div>
          <div className="flex-1">
            <div className="text-lg font-bold">{activePlayer?.name || "Mímico"}</div>
            <div className="text-xs text-on-surface-muted">
              {room.current_category ? `Categoria: ${room.current_category}` : "Categoria livre"}
            </div>
          </div>
        </div>

        {isMimePlayer ? (
          <div className="rounded-card border-2 border-primary bg-surface p-6 text-center space-y-2 shadow-sm">
            <div className="text-xs uppercase tracking-wider font-bold text-primary">
              Sua carta secreta
            </div>
            <div className="text-3xl font-display font-extrabold">
              {currentCard ? currentCard.palavra : "Carta sorteada"}
            </div>
            {currentCard?.dica && (
              <div className="text-sm text-on-surface-muted">
                Dica: {currentCard.dica}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-card border-2 border-dashed outline-strong bg-surface-container p-6 text-center space-y-2">
            <div className="text-4xl select-none" aria-hidden="true">?</div>
            <div className="text-sm font-semibold text-on-surface-muted">
              Carta secreta — adivinha a mímica de {activePlayer?.name || "jogador"}!
            </div>
          </div>
        )}

        {(isHost || isMimePlayer) && (
          <button
            onClick={handleTimerEnd}
            className="w-full py-3 rounded-lg bg-primary text-white font-bold border-b-4 border-primary-shadow hover:bg-primary-shadow transition"
          >
            Encerrar rodada
          </button>
        )}
      </div>
    );
  };

  const renderPhase = () => {
    switch (room.phase) {
      case GamePhase.LOBBY:
        return (
          <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
            <h2 className="text-lg font-bold mb-2">Sala</h2>
            {players.length > 0 ? renderPlayerList() : (
              <div className="text-center text-on-surface-muted py-4">Nenhum jogador ainda.</div>
            )}
            {isHost && (
              <div className="mt-4">
                <button
                  onClick={startGame}
                  className={`w-full py-3 rounded-lg text-white font-bold transition border-b-4 ${
                    isHost
                      ? 'bg-primary hover:bg-primary-shadow border-primary-shadow'
                      : 'bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300'
                  }`}
                >
                  Iniciar Jogo
                </button>
              </div>
            )}
          </div>
        );
      
      case GamePhase.ROLL_D20:
        return renderD20Phase();
      
      case GamePhase.TURN_READY:
        return (
          <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
            {renderActivePlayerHighlight()}
            <div className="mt-4">
              <button
                onClick={handleStartTurn}
                disabled={!isHost}
                className={`w-full py-3 rounded-lg text-white font-bold transition border-b-4 ${
                  isHost
                    ? 'bg-primary hover:bg-primary-shadow border-primary-shadow'
                    : 'bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300'
                }`}
              >
                {activePlayer ? `Começar Turno (${activePlayer.name})` : 'Começar Turno'}
              </button>
            </div>
          </div>
        );
      
      case GamePhase.ROLL_CATEGORY:
        return renderCategoryPhase();
      
      case GamePhase.MIME_ACTIVE:
        return renderMIMEActive();
      
      case GamePhase.ROUND_RESULT: {
        const revealedCard = cards.find(c => c.id === room.current_card_id) || null;
        const guessers = players.filter(p => p.id !== activePlayerIdFromFsm);
        return (
          <div className="bg-surface-elevated border outline-strong rounded-card p-5 shadow-card space-y-4">
            <h2 className="text-lg font-bold">Resultado da Rodada</h2>
            <div className="rounded-lg bg-surface p-4 border outline text-center space-y-1">
              <div className="text-xs uppercase font-bold text-on-surface-muted">
                {room.current_category || "Carta revelada"}
              </div>
              <div className="text-2xl font-display font-extrabold">
                {revealedCard ? revealedCard.palavra : "—"}
              </div>
              {revealedCard?.dica && (
                <div className="text-sm text-on-surface-muted">{revealedCard.dica}</div>
              )}
            </div>

            {isHost ? (
              <div className="space-y-3">
                <div className="text-sm font-semibold">Quem acertou a mímica?</div>
                <div className="grid grid-cols-1 gap-2">
                  {guessers.map(p => {
                    const selected = selectedGuesserId === p.id;
                    const avatarSvg = avatars.find(a => a.key === Number(p.avatar ?? 0))?.svg;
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
                          {avatarSvg && <span dangerouslySetInnerHTML={{ __html: avatarSvg }} />}
                        </div>
                        <span className="flex-1 font-semibold text-sm">{p.name}</span>
                        <span className="text-xs text-on-surface-muted">{p.score} pts</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => handleRoundResult(selectedGuesserId)}
                  className="w-full py-3 rounded-lg bg-primary hover:bg-primary-shadow border-b-4 border-primary-shadow text-white font-bold transition"
                >
                  {selectedGuesserId ? "Confirmar +1 ponto e próxima rodada" : "Ninguém acertou — Próxima rodada"}
                </button>
                <button
                  onClick={handleEndGame}
                  className="w-full py-2 rounded-lg border outline text-sm font-semibold hover:bg-surface-container transition"
                >
                  Encerrar jogo e ver pódio
                </button>
              </div>
            ) : (
              <div className="text-center text-sm text-on-surface-muted py-2">
                Aguardando o host confirmar quem acertou...
              </div>
            )}
          </div>
        );
      }

      case GamePhase.GAME_OVER: {
        const podium = [...players].sort((a, b) => b.score - a.score).slice(0, 3);
        const medals = ["🥇", "🥈", "🥉"];
        return (
          <div className="bg-surface-elevated border outline-strong rounded-card p-5 shadow-card space-y-4">
            <h2 className="text-xl font-display font-extrabold text-center">Fim de Jogo</h2>
            <div className="space-y-2">
              {podium.map((p, idx) => {
                const avatarSvg = avatars.find(a => a.key === Number(p.avatar ?? 0))?.svg;
                return (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 p-3 rounded-lg bg-surface border outline"
                  >
                    <span className="text-2xl w-8 text-center">{medals[idx] || idx + 1}</span>
                    <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center bg-surface-container">
                      {avatarSvg && <span dangerouslySetInnerHTML={{ __html: avatarSvg }} />}
                    </div>
                    <div className="flex-1 font-bold">{p.name}</div>
                    <div className="font-mono font-bold text-primary">{p.score} pts</div>
                  </div>
                );
              })}
            </div>
            <button
              onClick={handleGameOverReset}
              disabled={!isHost}
              className={`w-full py-3 rounded-lg text-white font-bold transition border-b-4 ${
                isHost
                  ? "bg-primary hover:bg-primary-shadow border-primary-shadow"
                  : "bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300"
              }`}
            >
              Jogar novamente
            </button>
          </div>
        );
      }
      
      default:
        return null;
    }
  };

  return (
    <main className="flex-1 p-8">
      <div className="flex items-center gap-4 mb-6">
        <Link href="/" className="text-sm text-on-surface-muted">
          ← Voltar
        </Link>
        <h1 className="text-xl font-display flex-1">Sala {code}</h1>
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="p-2 rounded-lg hover:bg-surface-container"
          aria-label="Menu"
        >
          <Menu className="w-6 h-6" />
        </button>
      </div>

      {menuOpen && (
        <div className="absolute right-8 top-16 bg-surface-elevated border outline-strong rounded-lg shadow-lg p-2 z-50">
          <button
            onClick={() => {
              setMenuOpen(false);
              setUrlModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded hover:bg-surface-container"
          >
            <Share2 className="w-4 h-4" /> Ver URL da sala
          </button>
        </div>
      )}

      {error && <div className="bg-red-100 border border-red-200 text-red-800 rounded-lg p-3 mb-4 text-sm">{error}</div>}
      {toast && <div className="bg-green-100 border border-green-200 text-green-800 rounded-lg p-3 mb-4 text-sm">{toast}</div>}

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

      {renderPhase()}
    </main>
  );
}