import './globals.css';
import type { ReactNode } from 'react';
import { Nunito, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';

const nunito = Nunito({
  subsets: ['latin'],
  weight: ['700', '800', '900'],
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['700', '800'],
  display: 'swap',
});

export const metadata = {
  title: 'Mímica! — Party Game',
  description: 'Jogo party brasileiro mobile-first, sem login, usando Next.js App Router, Supabase e Tailwind',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const className = `${nunito.className} ${plusJakarta.className} ${jetbrains.className}`;

  return (
    <html lang="pt-BR" className={className}>
      <body className="flex flex-col h-full">
        <div className="flex-1 flex flex-col overflow-hidden">
          <header className="sticky top-0 bg-surface border-b outline-strong">
            <nav className="container mx-auto px-4 py-2 flex justify-between items-center">
              <a href="/" className="text-xl font-display">
                Mímica!
              </a>
              <button
                className="bg-primary text-white py-1 px-3 rounded-lg hover:bg-primary-shadow transition"
              >
                Criar Sala
              </button>
            </nav>
          </header>

          <main className="flex-1 container mx-auto px-4 py-8 flex-1">
            {children}
          </main>

          <footer className="bg-surface border-t border-strong">
            <div className="container mx-auto px-4 py-4 text-center text-sm text-on-surface">
              © 2026 Mímica! — Feito por Castro
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
