'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { Menu, X, CopyIcon, Share2 } from 'lucide-react';
import supabase from '@/lib/supabase';
import type { Room, Player, RoomMode } from '@/lib/types';
import { avatars } from '@/data/avatars';
import { GamePhase, isValidTransition } from '@/lib/fsm';

export default function SalaPage({ params }: { params: { code: string } }) {
  const code = params.code;
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [urlModalOpen, setUrlModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  };

  useEffect(() => {
    let channel: any;

    const load = async () => {
      const { data: roomData, error: roomError } = await supabase.from('rooms').select('*').eq('code', code).single();
      if (roomError || !roomData) {
        setError('Sala não encontrada.');
        return;
      }
      setRoom(roomData);
      const playerId = localStorage.getItem('playerId') || crypto.randomUUID();
      setIsHost(playerId === roomData.host_id);
    };

    load();

    channel = supabase.channel(`players-${code}`);
    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'players', filter: `room_code=eq.${code}` },
        async () => {
          const { data, error } = await supabase.from('players').select('*').eq('room_code', code);
          if (!error) setPlayers(data || []);
        },
      )
      .subscribe();

    return () => {
      channel && supabase.removeChannel(channel);
    };
  }, [code]);

  if (!room) {
    return (
      <main className="flex-1 p-8 flex flex-col items-center justify-center space-y-4">
        <h1 className="text-xl font-display">{error || 'Sala não encontrada.'}</h1>
        <Link href="/" className="text-primary">Voltar para home</Link>
      </main>
    );
  }

  const roomLink = typeof location !== 'undefined' ? `${location.origin}/sala/${code}` : '';

  const startGame = async () => {
    if (!isHost || !isValidTransition(room.phase as GamePhase, GamePhase.ROLL_D20)) return;
    const { error } = await supabase.from('rooms').update({ phase: GamePhase.ROLL_D20 }).eq('code', code);
    if (error) {
      setError(error.message);
    }
  };

  const changeMode = async (mode: RoomMode) => {
    const { error } = await supabase.from('rooms').update({ mode }).eq('code', code);
    if (!error) setRoom(prev => (prev ? { ...prev, mode } : prev));
  };

  const changeTimer = async (seconds: number) => {
    const { error } = await supabase.from('rooms').update({ timer_duration_sec: seconds }).eq('code', code);
    if (!error) setRoom(prev => (prev ? { ...prev, timer_duration_sec: seconds } : prev));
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

      <section className="flex flex-col gap-4 mb-6">
        <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
          <h2 className="text-lg font-bold mb-2">Jogadores</h2>
          <ul className="grid grid-cols-1 gap-3">
            {players.length > 0 ? (
              players.map(p => (
                <li key={p.id} className="flex items-center gap-4 p-2 rounded-lg border outline">
                  <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center overflow-hidden relative">
                    {(() => {
                      const avatarKey = Number(p.avatar ?? 0);
                      const avatarSvg = avatars.find(a => a.key === avatarKey)?.svg;
                      return avatarSvg ? (
                        <span dangerouslySetInnerHTML={{ __html: avatarSvg }} />
                      ) : null;
                    })()}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold">{p.name}</div>
                    <div className="text-xs text-on-surface-muted">
                      {p.team ? `Equipe ${p.team}` : 'SOLO'} · Score {p.score}
                    </div>
                  </div>
                  {isHost && p.id !== room.host_id && room.mode === 'TEAMS' && (
                    <div className="flex items-center gap-2">
                      <button
                        className={`text-xs px-2 py-1 rounded border ${
                          p.team === 'A' ? 'bg-primary text-white' : 'bg-surface border outline'
                        }`}
                        onClick={() => {}}
                      >
                        A
                      </button>
                      <button
                        className={`text-xs px-2 py-1 rounded border ${
                          p.team === 'B' ? 'bg-secondary text-white' : 'bg-surface border outline'
                        }`}
                        onClick={() => {}}
                      >
                        B
                      </button>
                    </div>
                  )}
                </li>
              ))
            ) : (
              <li className="text-center text-on-surface-muted py-4">Nenhum jogador ainda.</li>
            )}
          </ul>
        </div>

        <div className="bg-surface-elevated border outline-strong rounded-card p-4 shadow-card">
          <h2 className="text-lg font-bold mb-2">Ações do Host</h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Modo</label>
              <select
                value={room.mode || 'SOLO'}
                onChange={e => changeMode(e.target.value as RoomMode)}
                disabled={!isHost}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
              >
                <option value="SOLO">SOLO</option>
                <option value="TEAMS">TEAMS</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Timer</label>
              <select
                value={room.timer_duration_sec || 60}
                onChange={e => changeTimer(Number(e.target.value))}
                disabled={!isHost}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
              >
                <option value={60}>60s</option>
                <option value={90}>90s</option>
              </select>
            </div>
          </div>
          <button
            onClick={startGame}
            disabled={!isHost}
            className={`w-full py-3 rounded-lg text-white font-bold transition border-b-4 ${
              isHost
                ? 'bg-primary hover:bg-primary-shadow border-primary-shadow'
                : 'bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300'
            }`}
          >
            {isHost ? 'Iniciar Jogo' : 'Iniciar Jogo (apenas o host)'}
          </button>
        </div>
      </section>

      {urlModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-surface-elevated border outline-strong rounded-card p-6 max-w-sm w-full relative">
            <button
              onClick={() => setUrlModalOpen(false)}
              className="absolute top-2 right-2 p-2 rounded-lg hover:bg-surface-container"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold mb-2">URL da sala</h2>
            <div className="flex justify-center mb-4">
              <QRCodeSVG value={roomLink} size={180} />
            </div>
            <div className="text-center text-3xl font-mono font-bold mb-4">{code}</div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(roomLink);
                  showToast('URL copiada para a área de transferência');
                }}
                className="w-full bg-secondary text-white py-3 rounded-lg hover:bg-secondary-shadow transition border-b-4 border-secondary-shadow"
              >
                <CopyIcon className="w-4 h-4 inline-block mr-2" /> Copiar URL da sala
              </button>
              <button
                onClick={() => {
                  setUrlModalOpen(false);
                  window.location.href = roomLink;
                }}
                className="w-full bg-primary text-white py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow"
              >
                Ir para sala
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
