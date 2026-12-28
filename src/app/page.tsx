'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createRoom, joinRoom } from '@/lib/room';
import { avatars } from '@/data/avatars';
import { QRCodeSVG } from 'qrcode.react';

type Step = 'home' | 'create' | 'join' | 'created';

export default function Home() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('home');

  // create step fields
  const [roomName, setRoomName] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [avatarIndex, setAvatarIndex] = useState(0);

  // join step
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinAvatarIndex, setJoinAvatarIndex] = useState(0);

  // created step
  const [createdCode, setCreatedCode] = useState('');

  // toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimeout = setTimeout(() => setToast(null), 2500);

  const showToast = (message: string) => {
    setToast(message);
    clearTimeout(toastTimeout);
    const id = setTimeout(() => setToast(null), 2500);
    // store id for cleanup? Simple approach is fine.
    void id;
  };

  // Home step: only 2 options
  if (step === 'home') {
    return (
      <main className="flex-1 p-8 flex flex-col items-center gap-4">
        <h1 className="text-2xl font-display">Mímica!</h1>
        <div className="w-full max-w-sm space-y-3">
          <button
            onClick={() => setStep('create')}
            className="w-full bg-primary text-white py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow"
          >
            Criar Lobby
          </button>
          <button
            onClick={() => setStep('join')}
            className="w-full bg-surface-elevated text-on-surface py-3 rounded-lg hover:bg-primary hover:text-white transition border-b-4 border-outline"
          >
            Entrar em um Lobby existente
          </button>
        </div>
        {toast && <div className="text-center text-sm text-red-600">{toast}</div>}
      </main>
    );
  }

  // Create step
  if (step === 'create') {
    return (
      <main className="flex-1 p-8">
        <h1 className="text-xl font-display mb-4">Criar Lobby</h1>
        <div className="space-y-4 max-w-sm">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Nome da sala (opcional, máx. 20 caracteres)</label>
            <input
              type="text"
              value={roomName}
              onChange={e => setRoomName(e.target.value)}
              maxLength={20}
              placeholder="Ex.: Partido"
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Nome do jogador (obrigatório)</label>
            <input
              type="text"
              value={playerName}
              onChange={e => setPlayerName(e.target.value)}
              placeholder="Ex.: Ana"
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Escolha um avatar</label>
            <div className="grid grid-cols-4 gap-2">
              {avatars.map(a => (
                <button
                  key={a.key}
                  onClick={() => setAvatarIndex(a.key)}
                  className={`p-1 rounded-lg border-2 ${avatarIndex === a.key ? 'border-primary' : 'border-outline'}`}
                >
                  <span dangerouslySetInnerHTML={{ __html: a.svg }} />
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={async () => {
              if (!playerName.trim()) {
                showToast('Nome do jogador é obrigatório');
                return;
              }
              try {
                const result = await createRoom(playerName.trim(), avatarIndex, roomName.trim());
                if (result) {
                  setCreatedCode(result.code);
                  setStep('created');
                } else {
                  showToast('Erro ao criar sala');
                }
              } catch (e) {
                showToast(e instanceof Error ? e.message : 'Erro ao criar sala');
              }
            }}
            className="w-full bg-primary text-white py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow"
          >
            Criar Lobby
          </button>
        </div>
        <Link href="/" className="mt-4 inline-block text-sm text-on-surface-muted">Voltar</Link>
      </main>
    );
  }

  // Join step
  if (step === 'join') {
    return (
      <main className="flex-1 p-8">
        <h1 className="text-xl font-display mb-4">Entrar em um Lobby</h1>
        <div className="space-y-4 max-w-sm">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Código da sala (4 caracteres, sem O/0/I/1)</label>
            <input
              type="text"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              maxLength={4}
              placeholder="K7P2"
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Nome do jogador (obrigatório)</label>
            <input
              type="text"
              value={joinName}
              onChange={e => setJoinName(e.target.value)}
              placeholder="Ex.: Ana"
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Escolha um avatar</label>
            <div className="grid grid-cols-4 gap-2">
              {avatars.map(a => (
                <button
                  key={a.key}
                  onClick={() => setJoinAvatarIndex(a.key)}
                  className={`p-1 rounded-lg border-2 ${joinAvatarIndex === a.key ? 'border-primary' : 'border-outline'}`}
                >
                  <span dangerouslySetInnerHTML={{ __html: a.svg }} />
                </button>
              ))}
            </div>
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
              const result = await joinRoom(c, joinName.trim(), joinAvatarIndex);
              if (!result) {
                showToast('Sala não encontrada');
                return;
              }
              router.push(`/sala/${c}`);
            }}
            className="w-full bg-primary text-white py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow"
          >
            Entrar na sala
          </button>
        </div>
        <Link href="/" className="mt-4 inline-block text-sm text-on-surface-muted">Voltar</Link>
      </main>
    );
  }

  // Created step
  if (step === 'created' && createdCode) {
    const url = typeof window !== 'undefined' ? `${window.location.origin}/sala/${createdCode}` : '';
    return (
      <main className="flex-1 p-8 flex flex-col items-center gap-4">
        <h1 className="text-xl font-display">Sala criada</h1>
        <div className="text-4xl font-mono font-bold tracking-widest">{createdCode}</div>
        <div className="p-2 bg-white border outline-strong rounded-card">
          <QRCodeSVG value={url} size={180} />
        </div>
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => {
              navigator.clipboard.writeText(url);
              showToast('URL copiada para a área de transferência');
            }}
            className="w-full max-w-xs bg-secondary text-white py-3 rounded-lg hover:bg-secondary-shadow transition border-b-4 border-secondary-shadow"
          >
            Copiar URL da sala
          </button>
          <button
            onClick={() => router.push(`/sala/${createdCode}`)}
            className="w-full max-w-xs bg-primary text-white py-3 rounded-lg hover:bg-primary-shadow transition border-b-4 border-primary-shadow"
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
