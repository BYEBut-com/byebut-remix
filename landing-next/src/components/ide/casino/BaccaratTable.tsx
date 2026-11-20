'use client';

/**
 * BaccaratTable — mesa de baccarat visual (felt verde + filete dorado).
 *
 * Componente PRESENTACIONAL y conectable: el juego real
 * (`byebut-baccarat`, type "baccarat") le va a pasar `result` +
 * `bets` + `phase` cuando el endpoint exista. Mientras tanto se usa
 * estático en /games como preview de la mesa.
 *
 * - 6 spots de apuesta: PLAYER / BANKER / TIE (activos) y
 *   PLAYER PAIR / BANKER PAIR (deshabilitados, "próximamente").
 * - Chips apiladas visuales con odds visibles (1:1, 0.95:1, 8:1).
 * - Card-backs dorado/esmeralda que se dan vuelta (CSS flip) cuando
 *   cambia `revealKey` o llega `result`.
 * - Winner highlight: glow en el spot ganador durante `phase='result'`.
 * - "NO MORE BETS" overlay cuando `phase='noMoreBets'`.
 *
 * Todo CSS (gradientes), cero imágenes.
 */

import { useEffect, useState } from 'react';
import { casinoAudio } from '@/lib/casinoAudio';

export type BaccaratSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export interface BaccaratCardT {
  rank: string; // 'A' | '2'..'10' | 'J' | 'Q' | 'K'
  suit: BaccaratSuit;
}

export type BaccaratWinner = 'player' | 'banker' | 'tie';

export interface BaccaratRoundResult {
  playerCards: BaccaratCardT[];
  bankerCards: BaccaratCardT[];
  playerTotal: number;
  bankerTotal: number;
  winner: BaccaratWinner;
}

export type BaccaratSpot = 'player' | 'banker' | 'tie' | 'player_pair' | 'banker_pair';

export type BaccaratPhase = 'betting' | 'noMoreBets' | 'dealing' | 'result';

export interface BaccaratTableProps {
  /** Resultado de la ronda; null/undefined = solo card-backs. */
  result?: BaccaratRoundResult | null;
  /** Fichas apostadas por spot (valor en créditos play-money). */
  bets?: Partial<Record<BaccaratSpot, number>>;
  phase?: BaccaratPhase;
  /** Incrementar para disparar el flip de cartas (dealing → result). */
  revealKey?: number;
  className?: string;
}

const SUIT_GLYPH: Record<BaccaratSuit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const SUIT_COLOR: Record<BaccaratSuit, string> = {
  spades: '#1E293B',
  clubs: '#1E293B',
  hearts: '#DC2626',
  diamonds: '#DC2626',
};

/** Spots principales (activos) y laterales (próximamente). */
const MAIN_SPOTS: {
  id: 'player' | 'banker' | 'tie';
  label: string;
  odds: string;
  pos: string;
}[] = [
  { id: 'player', label: 'PLAYER', odds: '1:1', pos: 'left-[6%] top-[16%]' },
  { id: 'tie', label: 'TIE', odds: '8:1', pos: 'left-1/2 top-[8%] -translate-x-1/2' },
  { id: 'banker', label: 'BANKER', odds: '0.95:1', pos: 'right-[6%] top-[16%]' },
];

const SIDE_SPOTS: {
  id: 'player_pair' | 'banker_pair';
  label: string;
  odds: string;
  pos: string;
}[] = [
  { id: 'player_pair', label: 'PLAYER PAIR', odds: '11:1', pos: 'left-[3%] bottom-[18%]' },
  { id: 'banker_pair', label: 'BANKER PAIR', odds: '11:1', pos: 'right-[3%] bottom-[18%]' },
];

/** Ficha apilada visual: hasta 5 discos + monto. */
function ChipStack({ amount, accent }: { amount: number; accent: string }) {
  if (!amount || amount <= 0) return null;
  const discs = Math.min(5, Math.max(1, Math.ceil(amount / 100)));
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative flex h-9 w-9 items-center justify-center">
        {Array.from({ length: discs }).map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full border-2"
            style={{
              width: 30 - i * 2,
              height: 30 - i * 2,
              bottom: i * 4,
              borderColor: accent,
              background: `radial-gradient(circle at 35% 30%, #3f3f46, #18181b 70%)`,
              boxShadow: `0 0 6px ${accent}55`,
            }}
          />
        ))}
        <span className="relative z-10 text-[9px] font-black text-white drop-shadow">
          {amount >= 1000 ? `${(amount / 1000).toFixed(1)}k` : amount}
        </span>
      </div>
    </div>
  );
}

function MiniCard({
  card,
  faceDown,
  small,
  flipDelay = 0,
}: {
  card?: BaccaratCardT | null;
  faceDown: boolean;
  small?: boolean;
  /** Retardo del flip 3D (stagger carta a carta). */
  flipDelay?: number;
}) {
  const w = small ? 'h-14 w-10' : 'h-20 w-14';
  const text = small ? 'text-sm' : 'text-lg';
  return (
    <div className="[perspective:600px]">
      <div
        className={`relative ${w} [transform-style:preserve-3d] ${
          faceDown ? '[transform:rotateY(0deg)]' : '[transform:rotateY(180deg)]'
        }`}
        style={{
          transition: `transform 700ms cubic-bezier(0.3,0.9,0.3,1) ${flipDelay}ms`,
        }}
      >
        {/* Cara (se ve al girar 180°) */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center rounded-md border border-zinc-300 bg-gradient-to-br from-white to-zinc-200 [backface-visibility:hidden] [transform:rotateY(180deg)] ${w}`}
        >
          {card ? (
            <>
              <span
                className={`font-black leading-none ${text}`}
                style={{ color: SUIT_COLOR[card.suit] }}
              >
                {card.rank}
              </span>
              <span
                className={small ? 'text-xs' : 'text-base'}
                style={{ color: SUIT_COLOR[card.suit] }}
              >
                {SUIT_GLYPH[card.suit]}
              </span>
            </>
          ) : (
            <span className="text-[9px] font-bold text-zinc-400">·</span>
          )}
        </div>
        {/* Dorso (default) */}
        <div
          className={`absolute inset-0 flex items-center justify-center rounded-md border-2 [backface-visibility:hidden] ${w}`}
          style={{
            borderColor: '#F5C542',
            background:
              'repeating-linear-gradient(45deg, rgba(245,197,66,0.22) 0 3px, transparent 3px 7px), linear-gradient(160deg, #115E46 0%, #065F46 55%, #043B2A 100%)',
            boxShadow: 'inset 0 0 8px rgba(0,0,0,0.5)',
          }}
        >
          <span className="text-[10px] font-black text-amber-200/90">B</span>
        </div>
      </div>
    </div>
  );
}

function CardRow({
  who,
  cards,
  total,
  revealed,
  winner,
}: {
  who: 'PLAYER' | 'BANKER';
  cards: (BaccaratCardT | null)[];
  total?: number;
  revealed: boolean;
  winner: BaccaratWinner | null;
}) {
  const won = winner !== null && winner === (who === 'PLAYER' ? 'player' : 'banker');
  const color = who === 'PLAYER' ? '#7DD3FC' : '#F5C542';
  return (
    <div className="flex items-center gap-3">
      <span
        className="w-16 text-right text-[11px] font-black uppercase tracking-[0.25em]"
        style={{ color, textShadow: won ? `0 0 12px ${color}` : undefined }}
      >
        {who}
      </span>
      <div className="flex gap-1.5">
        {cards.map((card, i) => (
          <MiniCard key={i} card={card} faceDown={!revealed} small flipDelay={i * 130} />
        ))}
        {cards.length === 0 && (
          <div className="flex h-14 w-10 items-center justify-center rounded-md border border-dashed border-zinc-600 text-[9px] text-zinc-600">
            …
          </div>
        )}
      </div>
      {revealed && total !== undefined && (
        <span
          className="rounded-md border px-2 py-0.5 font-mono text-sm font-black tabular-nums"
          style={{
            borderColor: won ? color : '#3f3f46',
            color: won ? color : '#a1a1aa',
            background: won ? `${color}22` : '#18181b',
            boxShadow: won ? `0 0 14px ${color}66` : undefined,
          }}
        >
          {total}
        </span>
      )}
    </div>
  );
}

export function BaccaratTable({
  result = null,
  bets,
  phase = 'betting',
  revealKey = 0,
  className = '',
}: BaccaratTableProps) {
  // Reveal escalonado: 0 = todo boca abajo, 1 = PLAYER, 2 = BANKER.
  // ~400ms de pausa dramática entre PLAYER y BANKER.
  const [stage, setStage] = useState(0);

  // Flip de cartas: revealKey sube → PLAYER gira, pausa, BANKER gira.
  useEffect(() => {
    if (revealKey === 0) return;
    casinoAudio.resume();
    casinoAudio.click();
    setStage(0);
    const t1 = window.setTimeout(() => {
      setStage(1);
      casinoAudio.cardFlip();
      casinoAudio.reelStop(0);
    }, 550);
    const t2 = window.setTimeout(() => {
      setStage(2);
      casinoAudio.cardFlip();
      casinoAudio.reelStop(1);
      if (result && result.winner !== 'tie') casinoAudio.winSmall();
    }, 950);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey]);

  useEffect(() => {
    if (phase === 'result' && result) setStage(2);
    // Nueva ronda: las cartas vuelven boca abajo durante las apuestas.
    if (phase === 'betting' || phase === 'noMoreBets') setStage(0);
  }, [phase, result]);

  const winner = phase === 'result' ? (result?.winner ?? null) : null;
  const playerRevealed = stage >= 1 || phase === 'result';
  const bankerRevealed = stage >= 2 || phase === 'result';
  const playerCards: (BaccaratCardT | null)[] = playerRevealed
    ? (result?.playerCards ?? []).slice(0, 3)
    : [null, null, null].slice(0, result?.playerCards.length || 2);
  const bankerCards: (BaccaratCardT | null)[] = bankerRevealed
    ? (result?.bankerCards ?? []).slice(0, 3)
    : [null, null, null].slice(0, result?.bankerCards.length || 2);

  const winnerGlow = (id: BaccaratWinner) => (winner === id ? 'casino-glow-pulse' : '');

  return (
    <div className={`relative ${className}`}>
      {/* ── FELT: ovalo verde con filete dorado y sombra profunda ── */}
      <div
        className="relative mx-auto aspect-[16/10] w-full max-w-3xl overflow-hidden rounded-[50%] border-[10px] sm:border-[14px]"
        style={{
          borderColor: '#8a6508',
          background: 'radial-gradient(ellipse at 50% 28%, #10B981 0%, #065F46 52%, #033B27 100%)',
          boxShadow:
            'inset 0 0 60px rgba(0,0,0,0.55), inset 0 2px 0 rgba(255,255,255,0.08), 0 30px 80px -20px rgba(0,0,0,0.9), 0 0 0 2px #F5C54255',
        }}
      >
        {/* Textura sutil del paño: vetas diagonales suaves */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            background:
              'repeating-linear-gradient(115deg, transparent 0 26px, rgba(255,255,255,0.5) 26px 27px)',
          }}
        />
        {/* Filete interior dorado */}
        <div
          className="pointer-events-none absolute inset-3 rounded-[50%] border-2 sm:inset-4"
          style={{ borderColor: 'rgba(245,197,66,0.45)' }}
        />

        {/* Marca de agua central */}
        <div className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 select-none">
          <span
            className="text-[64px] font-black uppercase tracking-[0.2em] text-white/[0.05] sm:text-[88px]"
            style={{ fontFamily: 'Georgia, serif' }}
          >
            BACCARA
          </span>
        </div>

        {/* ── Spots de apuesta ── */}
        {MAIN_SPOTS.map((s) => {
          const bet = bets?.[s.id] ?? 0;
          const isWinner = winner === s.id;
          return (
            <div
              key={s.id}
              className={`absolute ${s.pos} flex flex-col items-center gap-1 transition-all duration-500 ${winnerGlow(s.id)}`}
              style={
                isWinner
                  ? {
                      filter: 'drop-shadow(0 0 14px rgba(52,211,153,0.9))',
                    }
                  : undefined
              }
            >
              <div
                className="flex h-16 w-20 items-center justify-center rounded-[40%] border-2 backdrop-blur-[1px] transition-colors sm:h-20 sm:w-24"
                style={{
                  borderColor: isWinner ? '#34D399' : 'rgba(245,197,66,0.55)',
                  background: isWinner ? 'rgba(6,95,70,0.85)' : 'rgba(4,59,42,0.55)',
                  boxShadow: isWinner
                    ? '0 0 22px rgba(52,211,153,0.55)'
                    : 'inset 0 0 12px rgba(0,0,0,0.4)',
                }}
              >
                <div className="text-center">
                  <div className="text-[10px] font-black tracking-[0.18em] text-amber-100 sm:text-xs">
                    {s.label}
                  </div>
                  <div className="text-[9px] font-bold text-amber-200/70">{s.odds}</div>
                </div>
              </div>
              <ChipStack amount={bet} accent={isWinner ? '#34D399' : '#F5C542'} />
            </div>
          );
        })}

        {/* Spots laterales: deshabilitados "próximamente" */}
        {SIDE_SPOTS.map((s) => (
          <div
            key={s.id}
            className={`absolute ${s.pos} flex flex-col items-center gap-1 opacity-45`}
            title="Próximamente"
          >
            <div className="flex h-12 w-16 items-center justify-center rounded-[40%] border border-dashed border-zinc-400/50 bg-black/20 sm:h-14 sm:w-20">
              <div className="text-center">
                <div className="text-[8px] font-black tracking-[0.14em] text-zinc-300 sm:text-[9px]">
                  {s.label}
                </div>
                <div className="text-[8px] font-bold text-zinc-400">{s.odds}</div>
              </div>
            </div>
            <span className="rounded-full bg-black/50 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-zinc-400">
              próximamente
            </span>
          </div>
        ))}

        {/* ── Área de cartas (dealing shoe arriba) ── */}
        <div className="absolute left-1/2 top-[24%] flex -translate-x-1/2 flex-col items-center gap-2">
          {/* Shoe */}
          <div
            className="flex h-8 w-24 items-center justify-center rounded-md border border-amber-200/40"
            style={{
              background:
                'repeating-linear-gradient(45deg, rgba(245,197,66,0.18) 0 4px, transparent 4px 9px), linear-gradient(160deg, #115E46, #065F46)',
            }}
          >
            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-amber-200/80">
              Shoe
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-black/25 px-4 py-2.5 backdrop-blur-[2px]">
            <CardRow
              who="PLAYER"
              cards={playerCards}
              total={result?.playerTotal}
              revealed={playerRevealed}
              winner={winner}
            />
            <CardRow
              who="BANKER"
              cards={bankerCards}
              total={result?.bankerTotal}
              revealed={bankerRevealed}
              winner={winner}
            />
            {winner === 'tie' && phase === 'result' && (
              <span className="mt-1 rounded-full border border-amber-300 bg-amber-400/15 px-3 py-0.5 text-[10px] font-black uppercase tracking-[0.25em] text-amber-200 casino-glow-pulse">
                Tie
              </span>
            )}
          </div>
        </div>

        {/* ── Dealer spot (abajo al centro) ── */}
        <div className="absolute bottom-[10%] left-1/2 flex -translate-x-1/2 flex-col items-center gap-1">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-200/50 bg-gradient-to-b from-zinc-800 to-zinc-950 text-[9px] font-black uppercase tracking-wider text-amber-200 shadow-[0_0_16px_rgba(245,197,66,0.25)]">
            D
          </div>
          <span className="text-[9px] font-bold uppercase tracking-[0.25em] text-amber-100/70">
            Dealer
          </span>
        </div>

        {/* ── NO MORE BETS overlay ── */}
        {phase === 'noMoreBets' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center">
            <span className="animate-pulse rounded-xl border-2 border-red-400 bg-red-950/80 px-6 py-2.5 text-lg font-black uppercase tracking-[0.3em] text-red-200 shadow-[0_0_40px_rgba(239,68,68,0.5)]">
              No more bets
            </span>
          </div>
        )}
        {phase === 'dealing' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center">
            <span className="rounded-xl border border-amber-300/60 bg-black/60 px-5 py-2 text-xs font-black uppercase tracking-[0.3em] text-amber-200">
              Dealing…
            </span>
          </div>
        )}
      </div>

      {/* Leyenda de estados */}
      <p className="mt-3 text-center text-[10px] font-semibold uppercase tracking-[0.25em] text-zinc-500">
        {phase === 'betting'
          ? 'Fase de apuestas abierta'
          : phase === 'noMoreBets'
            ? 'Apuestas cerradas — se reparte'
            : phase === 'dealing'
              ? 'Repartiendo cartas…'
              : 'Resultado de la ronda'}
      </p>
    </div>
  );
}
