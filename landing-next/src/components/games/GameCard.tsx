'use client';

/**
 * GameCard — tile del lobby /games (estilo GG Poker / PokerStars).
 *
 * Thumbnail = mini visual del juego sobre el skin real (CASINO_SKINS):
 *  - slots:    3 SlotIcon en fila sobre machineBg del skin.
 *  - roulette: rueda abstracta en conic-gradient + bolilla.
 *  - crash:    curva multiplicadora SVG ascendente.
 *  - dice:     número gigante mono (roll 0-9999).
 *  - baccarat: mini felt verde con filete dorado y card-backs.
 *
 * Datos 100% estáticos (la API casino requiere x-sidecar-key). Click →
 * /games/casino (la página no lee searchParams todavía).
 */

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { CASINO_SKINS } from '@/components/ide/casino/skins';
import { SlotIcon } from '@/components/ide/casino/symbols';
import { casinoAudio } from '@/lib/casinoAudio';
import type { ShowcaseGame } from './gamesData';

function hoverTick() {
  casinoAudio.resume();
  casinoAudio.click();
}

function SlotsThumb({ game }: { game: ShowcaseGame }) {
  const skin = CASINO_SKINS[game.skin];
  return (
    <div
      className={`mx-auto flex w-full max-w-[220px] items-center justify-center gap-1.5 rounded-xl border p-3 ${skin.machineFrameClass}`}
      style={{ background: skin.machineBg }}
    >
      {(game.symbols ?? ['wild_star', 'seven', 'bell']).map((sym, i) => (
        <div
          key={i}
          className={`flex h-14 w-14 items-center justify-center rounded-lg bg-gradient-to-b sm:h-16 sm:w-16 ${skin.reelClass}`}
        >
          <SlotIcon id={sym} size={40} className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]" />
        </div>
      ))}
    </div>
  );
}

function RouletteThumb({ game }: { game: ShowcaseGame }) {
  const skin = CASINO_SKINS[game.skin];
  const c = skin.colors;
  // 8 segmentos alternados rojo/negro + verde del cero (abstracto).
  const wheel =
    'conic-gradient(#dc2626 0deg 45deg, #18181b 45deg 90deg, #dc2626 90deg 135deg, #18181b 135deg 180deg, #dc2626 180deg 225deg, #18181b 225deg 270deg, #dc2626 270deg 315deg, #18181b 315deg 360deg)';
  return (
    <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
      <div
        className="absolute inset-0 rounded-full border-4 shadow-[0_0_24px_rgba(0,0,0,0.6)]"
        style={{
          background: wheel,
          borderColor: c.primary,
          boxShadow: `0 0 24px ${c.primarySoft}`,
        }}
      />
      <div
        className="absolute inset-0 rounded-full"
        style={{
          background: wheel,
          mask: 'radial-gradient(circle, transparent 58%, black 60%)',
          WebkitMask: 'radial-gradient(circle, transparent 58%, black 60%)',
        }}
      />
      <div
        className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 text-[10px] font-black"
        style={{ background: '#0c0c0e', borderColor: c.primary, color: c.accent }}
      >
        0
      </div>
      {/* Bolilla */}
      <div
        className="absolute right-1 top-2 h-3.5 w-3.5 rounded-full border border-white/40"
        style={{ background: c.accent, boxShadow: `0 0 10px ${c.primary}` }}
      />
    </div>
  );
}

function CrashThumb({ game }: { game: ShowcaseGame }) {
  const skin = CASINO_SKINS[game.skin];
  const c = skin.colors;
  return (
    <div className="relative mx-auto flex h-28 w-full max-w-[220px] items-end justify-center">
      <svg viewBox="0 0 200 80" className="h-24 w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`crash-${game.id}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={c.primary} stopOpacity="0.15" />
            <stop offset="100%" stopColor={c.primary} />
          </linearGradient>
        </defs>
        <path
          d="M8 74 C 40 74, 60 66, 82 52 S 130 22, 192 8"
          fill="none"
          stroke={`url(#crash-${game.id})`}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M8 74 C 40 74, 60 66, 82 52 S 130 22, 192 8 L 192 80 L 8 80 Z"
          fill={`url(#crash-${game.id})`}
          opacity="0.18"
        />
        <circle cx="192" cy="8" r="6" fill={c.accent} />
        <circle
          cx="192"
          cy="8"
          r="10"
          fill="none"
          stroke={c.primary}
          strokeOpacity="0.5"
          strokeWidth="2"
        />
      </svg>
      <span
        className="absolute right-2 top-1 font-mono text-xs font-black"
        style={{ color: c.accent, textShadow: `0 0 12px ${c.primarySoft}` }}
      >
        2.4×
      </span>
    </div>
  );
}

function DiceThumb({ game }: { game: ShowcaseGame }) {
  const skin = CASINO_SKINS[game.skin];
  const c = skin.colors;
  return (
    <div
      className="mx-auto flex h-28 w-28 flex-col items-center justify-center rounded-2xl border font-mono tabular-nums"
      style={{
        background: skin.machineBg,
        borderColor: c.primary,
        boxShadow: `inset 0 2px 18px rgba(0,0,0,0.7), 0 0 24px ${c.primarySoft}`,
      }}
    >
      <span
        className="text-4xl font-black"
        style={{ color: c.accent, textShadow: `0 0 16px ${c.primarySoft}` }}
      >
        {game.diceValue ?? 4827}
      </span>
      <span
        className="mt-1 text-[9px] font-bold uppercase tracking-[0.3em]"
        style={{ color: c.primary }}
      >
        roll 0–9999
      </span>
    </div>
  );
}

function BaccaratThumb({ game }: { game: ShowcaseGame }) {
  const skin = CASINO_SKINS[game.skin];
  const c = skin.colors;
  const cardBack =
    'repeating-linear-gradient(45deg, rgba(245,197,66,0.25) 0 4px, transparent 4px 8px), linear-gradient(160deg, #0f3d2e, #065F46)';
  return (
    <div
      className="relative mx-auto flex h-28 w-full max-w-[240px] items-center justify-center overflow-hidden rounded-[50%] border-2"
      style={{
        background: 'radial-gradient(ellipse at 50% 30%, #10B981 0%, #065F46 55%, #043B2A 100%)',
        borderColor: c.primary,
        boxShadow: `inset 0 0 30px rgba(0,0,0,0.55), 0 0 24px ${c.primarySoft}`,
      }}
    >
      {/* filete interior */}
      <div
        className="absolute inset-2 rounded-[50%] border"
        style={{ borderColor: 'rgba(245,197,66,0.4)' }}
      />
      <div className="flex items-center gap-2">
        {['P', 'B'].map((who) => (
          <div key={who} className="flex flex-col items-center gap-1">
            <span
              className="text-[9px] font-black uppercase tracking-[0.2em]"
              style={{ color: c.accent }}
            >
              {who}
            </span>
            <div
              className="h-9 w-6 rounded-[3px] border"
              style={{ background: cardBack, borderColor: 'rgba(245,197,66,0.7)' }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function Thumbnail({ game }: { game: ShowcaseGame }) {
  switch (game.type) {
    case 'slots':
      return <SlotsThumb game={game} />;
    case 'roulette':
      return <RouletteThumb game={game} />;
    case 'crash':
      return <CrashThumb game={game} />;
    case 'dice':
      return <DiceThumb game={game} />;
    case 'baccarat':
      return <BaccaratThumb game={game} />;
    default:
      return <SlotsThumb game={game} />;
  }
}

export function GameCard({ game }: { game: ShowcaseGame }) {
  const skin = CASINO_SKINS[game.skin];
  const c = skin.colors;

  return (
    <article
      onMouseEnter={hoverTick}
      className="group relative flex flex-col overflow-hidden rounded-2xl border bg-zinc-950/80 backdrop-blur transition-all duration-300 hover:-translate-y-1.5"
      style={{
        borderColor: `${c.primary}55`,
        boxShadow: `0 0 0 1px ${c.primarySoft}, 0 18px 40px -18px ${c.primarySoft}`,
      }}
    >
      {/* Acento superior del tema */}
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, transparent, ${c.primary}, transparent)`,
        }}
      />

      {/* Thumbnail del juego */}
      <div className="relative px-4 pt-4">
        <Thumbnail game={game} />
        {game.badge && (
          <span
            className="absolute left-6 top-6 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.15em]"
            style={{ borderColor: c.primary, color: c.accent, background: 'rgba(0,0,0,0.55)' }}
          >
            {game.badge}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p
              className="text-[10px] font-bold uppercase tracking-[0.22em]"
              style={{ color: c.primary }}
            >
              {game.typeLabel} · {skin.label}
            </p>
            <h3 className="mt-0.5 text-lg font-black tracking-tight text-white">{game.name}</h3>
          </div>
          <span className="rounded-full border border-emerald-500/50 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
            Fair
          </span>
        </div>

        <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">{game.tagline}</p>

        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
            {game.rtp}
          </span>
          <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
            Vol. {game.volatility}
          </span>
          <span
            className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider transition-transform group-hover:translate-x-0.5"
            style={{ color: c.accent }}
          >
            Jugar
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>

      <Link
        href="/games/casino"
        aria-label={`Probar ${game.name} en la demo play-money`}
        className="absolute inset-0"
        tabIndex={-1}
      />
    </article>
  );
}
