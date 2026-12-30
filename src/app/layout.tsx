import './globals.css';
import type { ReactNode } from 'react';
import type { Viewport } from 'next';
import { Nunito, Plus_Jakarta_Sans, JetBrains_Mono, Fredoka } from 'next/font/google';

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

const fredoka = Fredoka({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-fun',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['700', '800'],
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#7C3AED',
};

export const metadata = {
  title: 'Mímica! — Party Game',
  description: 'Jogo party brasileiro mobile-first, sem login, usando Next.js App Router, Supabase e Tailwind',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const className = `${nunito.className} ${plusJakarta.className} ${jetbrains.className} ${fredoka.variable}`;

  return (
    <html lang="pt-BR" className={className}>
      <body className="flex flex-col min-h-dvh bg-surface text-on-surface font-body antialiased">
        <div className="flex-1 flex flex-col max-w-md mx-auto w-full relative">
          <main className="flex-1 w-full px-page-margin py-gutter-md flex flex-col">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
