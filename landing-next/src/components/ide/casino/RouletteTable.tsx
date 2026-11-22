'use client';

/**
 * RouletteTable — mesa de ruleta europea REAL (layout de casino).
 *
 * Paño verde con filete dorado, grid completo de apuestas:
 * - Cero (verde) + 36 números en 3 filas × 12 columnas
 * - Docenas (1-12 / 13-24 / 25-36) y columnas (2:1)
 * - Chances: 1-18, EVEN, RED, BLACK, ODD, 19-36
 *
 * Cada celda es clickeable → `onPlaceBet` (el padre decide el monto).
 * Las apuestas colocadas se muestran como chips apiladas en el spot.
 * Al salir el resultado: bolilla pop + celdas ganadoras en glow.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { casinoAudio } from '@/lib/casinoAudio';
import { PACING, reducedMotion } from './gameFeel';
import { RouletteWheel3D } from './RouletteWheel3D';
import type { CasinoSkin } from './skins';

export interface RouletteSpinResult {
  pocket: number;
  color: 'red' | 'black' | 'green';
  total_return: number;
  total_bet: number;
}

export type RouletteBetKind =
  | { kind: 'straight'; number: number }
  | { kind: 'red' | 'black' | 'even' | 'odd' | 'low' | 'high' }
  | { kind: 'dozen'; dozen: number }
  | { kind: 'column'; column: number };

export interface PlacedBet {
  bet: RouletteBetKind;
  amount: number;
}

interface Props {
  result: RouletteSpinResult | null;
  history: number[];
  animKey: number;
  skin?: CasinoSkin;
  /** Apuestas actuales — se renderizan como chips en cada spot. */
  bets?: PlacedBet[];
  /** Click en una celda de apuesta (apostar el monto actual `bet`). */
  onPlaceBet?: (bet: RouletteBetKind) => void;
  disabled?: boolean;
  /** true mientras corre la coreografía (cierra apuestas en el padre). */
  onAnimatingChange?: (animating: boolean) => void;
}

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const numberColor = (n: number): 'red' | 'black' | 'green' =>
  n === 0 ? 'green' : RED_NUMBERS.has(n) ? 'red' : 'black';

// Grid de números: 3 filas. Fila superior = docena 3, media = 2, inferior = 1.
// Columnas 0..11: número = fila*? — layout europeo: columnas son
// {1,4,7,...34}, {2,5,8,...35}, {3,6,9,...36} de izquierda a derecha
// cuando las filas son [3,6,..36] / [2,5,..35] / [1,4,..34].
const ROWS: number[][] = [
  [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
  [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
  [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
];

const isEven = (n: number) => n !== 0 && n % 2 === 0;
const isLow = (n: number) => n >= 1 && n <= 18;

/** Spot key de una apuesta colocada (para sumar chips por celda). */
function spotKey(b: RouletteBetKind): string {
  switch (b.kind) {
    case 'straight':
      return `n${b.number}`;
    case 'red':
    case 'black':
    case 'even':
    case 'odd':
    case 'low':
    case 'high':
      return b.kind;
    case 'dozen':
      return `d${b.dozen}`;
    case 'column':
      return `c${b.column}`;
  }
}

/** ¿La celda `spot` gana con el pocket? */
function spotWins(spot: string, pocket: number): boolean {
  if (spot.startsWith('n')) return Number(spot.slice(1)) === pocket;
  switch (spot) {
    case 'red':
      return numberColor(pocket) === 'red';
    case 'black':
      return numberColor(pocket) === 'black';
    case 'even':
      return isEven(pocket);
    case 'odd':
      return pocket !== 0 && !isEven(pocket);
    case 'low':
      return isLow(pocket);
    case 'high':
      return pocket >= 19 && pocket <= 36;
    case 'd1':
      return pocket >= 1 && pocket <= 12;
    case 'd2':
      return pocket >= 13 && pocket <= 24;
    case 'd3':
      return pocket >= 25 && pocket <= 36;
    case 'c1':
      return pocket !== 0 && pocket % 3 === 0;
    case 'c2':
      return pocket !== 0 && (pocket - 2) % 3 === 0;
    case 'c3':
      return pocket !== 0 && (pocket - 1) % 3 === 0;
    default:
      return false;
  }
}

/** Celda base de la mesa. */
function Cell({
  spot,
  label,
  sub,
  amount,
  won,
  onClick,
  disabled,
  className = '',
  style,
}: {
  spot: string;
  label: React.ReactNode;
  sub?: string;
  amount?: number;
  won?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !onClick}
      style={style}
      className={`relative flex items-center justify-center border border-black/50 font-mono font-bold transition-all duration-150 ${
        onClick && !disabled ? 'cursor-pointer hover:brightness-125 active:scale-[0.97]' : ''
      } ${won ? 'casino-glow-pulse brightness-125' : ''} ${className}`}
    >
      <span className="leading-none">
        {label}
        {sub && <span className="block text-[8px] font-normal opacity-70">{sub}</span>}
      </span>
      {amount != null && amount > 0 && (
        <span className="absolute -top-2 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full border-[3px] border-dashed border-white/80 bg-gradient-to-b from-red-500 to-red-700 px-1 text-[9px] font-black text-white shadow-[0_2px_6px_rgba(0,0,0,0.6),inset_0_1px_2px_rgba(255,255,255,0.4)]">
          {amount >= 1000 ? `${(amount / 1000).toFixed(amount % 1000 ? 1 : 0)}K` : amount}
        </span>
      )}
    </button>
  );
}

export function RouletteTable({
  result,
  history,
  animKey,
  skin,
  bets = [],
  onPlaceBet,
  disabled,
  onAnimatingChange,
}: Props) {
  // Coreografía: closed (NO MORE BETS) → ball (bolilla + números) → reveal.
  const [phase, setPhase] = useState<'idle' | 'closed' | 'ball' | 'reveal'>('idle');
  const [shown, setShown] = useState<number | null>(null);
  const [pop, setPop] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ivRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tokenRef = useRef(0);
  const animatingRef = useRef(false);

  const setAnimating = (v: boolean) => {
    if (animatingRef.current === v) return;
    animatingRef.current = v;
    onAnimatingChange?.(v);
  };

  useEffect(() => {
    if (!result || animKey === 0) return;
    const token = ++tokenRef.current;
    const alive = () => token === tokenRef.current;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (ivRef.current) {
      clearInterval(ivRef.current);
      ivRef.current = null;
    }
    setShown(null);
    setPop(false);
    setPhase('closed');
    setAnimating(true);
    casinoAudio.resume();
    casinoAudio.noMoreBets();

    const reveal = () => {
      if (!alive()) return;
      setShown(result.pocket);
      setPhase('reveal');
      setPop(true);
      casinoAudio.rouletteTick();
      if (result.total_return > result.total_bet) {
        const ratio = result.total_return / Math.max(1, result.total_bet);
        if (ratio >= 5) casinoAudio.winBig();
        else casinoAudio.winSmall();
      }
      timersRef.current.push(
        setTimeout(() => {
          if (alive()) setPop(false);
        }, 900),
        setTimeout(() => {
          if (alive()) setAnimating(false);
        }, 800)
      );
    };

    const runBall = () => {
      if (!alive()) return;
      setPhase('ball');
      casinoAudio.aim();
      // La RUEDA real (RouletteWheel) gira y la bolilla cae en el pocket
      // del server — la animación vive en el SVG, acá solo hay sonido
      // de ticks decrecientes + el reveal al final.
      const ballMs = reducedMotion() ? 700 : PACING.rouletteBallMs;
      let ticks = 0;
      ivRef.current = setInterval(() => {
        if (!alive()) {
          if (ivRef.current) clearInterval(ivRef.current);
          ivRef.current = null;
          return;
        }
        casinoAudio.countTick(ticks++);
      }, Math.max(60, ballMs / 22));
      timersRef.current.push(
        setTimeout(() => {
          if (ivRef.current) {
            clearInterval(ivRef.current);
            ivRef.current = null;
          }
          reveal();
        }, ballMs)
      );
    };

    const closedMs = reducedMotion() ? 150 : PACING.rouletteClosedMs;
    timersRef.current.push(
      setTimeout(() => {
        if (alive()) runBall();
      }, closedMs)
    );
    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      if (ivRef.current) {
        clearInterval(ivRef.current);
        ivRef.current = null;
      }
      setAnimating(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, animKey]);

  // Reset visual al cambiar de juego / limpiar resultado.
  useEffect(() => {
    if (!result) {
      setShown(null);
      setPhase('idle');
      setPop(false);
    }
  }, [result]);

  const amounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of bets) m.set(spotKey(b.bet), (m.get(spotKey(b.bet)) ?? 0) + b.amount);
    return m;
  }, [bets]);

  // `shown` solo se setea en la fase 'reveal' — antes de eso la mesa
  // no brilla con el pocket (el server ya lo decidió, es cosmético).
  const pocket = shown;
  const winning = pocket != null ? (spot: string) => spotWins(spot, pocket) : () => false;

  const place = (bet: RouletteBetKind) => onPlaceBet?.(bet);

  const cellBase = 'h-8 text-[13px] sm:h-9 sm:text-sm border-white/10';
  const numBg = (n: number) =>
    n === 0
      ? 'bg-emerald-700 text-white'
      : RED_NUMBERS.has(n)
        ? 'bg-red-800/90 text-red-50'
        : 'bg-zinc-900 text-zinc-100';

  return (
    <div className="space-y-3">
      {/* Historial de pockets */}
      {history.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-zinc-500">
            Recientes
          </span>
          {history.slice(-12).map((n, i) => (
            <span
              key={`${n}-${i}`}
              className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-black ${
                n === 0
                  ? 'border-emerald-400/60 bg-emerald-700/80 text-emerald-100'
                  : RED_NUMBERS.has(n)
                    ? 'border-red-400/50 bg-red-900/70 text-red-100'
                    : 'border-zinc-600 bg-zinc-800 text-zinc-200'
              }`}
            >
              {n}
            </span>
          ))}
        </div>
      )}

      {/* ── MESA ── */}
      <div
        className="relative overflow-hidden rounded-2xl border-2 p-2 sm:p-3"
        style={{
          borderColor: skin && skin.id !== 'olympus' ? skin.colors.primary : '#D4AF37',
          background:
            'radial-gradient(ellipse at 50% 30%, rgba(16,185,129,0.35), transparent 60%), ' +
            'linear-gradient(180deg, #0d4d3a 0%, #0a3527 55%, #072a1f 100%)',
          boxShadow:
            'inset 0 2px 30px rgba(0,0,0,0.7), inset 0 0 0 1px rgba(212,175,55,0.25), 0 18px 50px rgba(0,0,0,0.55)',
        }}
      >
        {/* Textura de paño */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, #fff 0 1px, transparent 1px 3px), repeating-linear-gradient(-45deg, #fff 0 1px, transparent 1px 3px)',
          }}
        />
        <div className="relative">
          {/* Docenas */}
          <div className="mb-1 grid grid-cols-12 gap-px">
            {([1, 2, 3] as const).map((d) => (
              <Cell
                key={d}
                spot={`d${d}`}
                label={`DOCENA ${d}`}
                amount={amounts.get(`d${d}`)}
                won={winning(`d${d}`)}
                onClick={() => place({ kind: 'dozen', dozen: d })}
                disabled={disabled}
                className="h-7 bg-zinc-950/80 text-[10px] text-zinc-300 sm:h-8 sm:text-[11px]"
              />
            ))}
          </div>

          {/* Números + cero + columnas */}
          <div
            className="grid gap-px"
            style={{ gridTemplateColumns: '44px repeat(12, minmax(0,1fr)) 44px' }}
          >
            {/* Cero — ocupa las 3 filas */}
            <div className="row-span-3 grid grid-rows-3 gap-px">
              <Cell
                spot="n0"
                label="0"
                amount={amounts.get('n0')}
                won={winning('n0')}
                onClick={() => place({ kind: 'straight', number: 0 })}
                disabled={disabled}
                className={`${cellBase} ${numBg(0)}`}
              />
            </div>

            {ROWS.map((row, ri) => (
              <div key={ri} className="contents">
                {row.map((n) => (
                  <Cell
                    key={n}
                    spot={`n${n}`}
                    label={n}
                    amount={amounts.get(`n${n}`)}
                    won={winning(`n${n}`)}
                    onClick={() => place({ kind: 'straight', number: n })}
                    disabled={disabled}
                    className={`${cellBase} ${numBg(n)}`}
                  />
                ))}
                {/* Columna 2:1 — una por fila (c1=docena1, c2=docena2, c3=docena3) */}
                <Cell
                  spot={`c${ri + 1}`}
                  label="2:1"
                  amount={amounts.get(`c${ri + 1}`)}
                  won={winning(`c${ri + 1}`)}
                  onClick={() => place({ kind: 'column', column: ri + 1 })}
                  disabled={disabled}
                  className={`${cellBase} bg-emerald-950/90 text-emerald-200/80`}
                />
              </div>
            ))}
          </div>

          {/* Chances */}
          <div className="mt-1 grid grid-cols-6 gap-px">
            {(
              [
                ['low', '1-18'],
                ['even', 'EVEN'],
                ['red', 'RED'],
                ['black', 'BLACK'],
                ['odd', 'ODD'],
                ['high', '19-36'],
              ] as const
            ).map(([kind, label]) => (
              <Cell
                key={kind}
                spot={kind}
                label={label}
                amount={amounts.get(kind)}
                won={winning(kind)}
                onClick={() => place({ kind })}
                disabled={disabled}
                className={`h-8 text-[10px] sm:h-9 sm:text-[11px] ${
                  kind === 'red' ? 'bg-red-800/90 text-red-50' : 'bg-zinc-950/85 text-zinc-200'
                }`}
              />
            ))}
          </div>
        </div>

        {/* ── NO MORE BETS: bloquea la mesa durante la pausa ── */}
        {phase === 'closed' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/45">
            <span className="casino-no-more-bets rounded-xl border-2 border-red-400 bg-red-950/85 px-6 py-2.5 text-lg font-black uppercase tracking-[0.3em] text-red-200 shadow-[0_0_40px_rgba(239,68,68,0.55)]">
              No more bets
            </span>
          </div>
        )}
      </div>

      {/* Resultado: RUEDA real girando + número final bajo el marcador. */}
      <div className="flex items-center justify-center gap-5">
        <div
          className={`relative h-60 w-60 transition-transform duration-300 ${
            pop ? 'scale-105' : 'scale-100'
          }`}
        >
          <RouletteWheel3D
            result={result?.pocket ?? null}
            spinning={phase === 'ball' || phase === 'closed'}
            size={240}
            // La rueda 3D arranca con el cierre de apuestas y la bolilla
            // cae justo cuando reveal() dispara (closed + ball ≈ total).
            durationMs={
              reducedMotion()
                ? 850
                : PACING.rouletteClosedMs + PACING.rouletteBallMs
            }
          />
          {phase === 'reveal' && pocket != null && (
            <span
              className={`casino-win-flash pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 ${
                pocket === 0
                  ? 'border-emerald-300'
                  : RED_NUMBERS.has(pocket)
                    ? 'border-red-400'
                    : 'border-zinc-300'
              }`}
            />
          )}
        </div>
        <div className="w-40 text-left font-mono text-xs">
          {phase === 'reveal' && result && (
            <>
              <p
                className={`text-lg font-black uppercase tracking-wider ${
                  result.color === 'green'
                    ? 'text-emerald-300'
                    : result.color === 'red'
                      ? 'text-red-300'
                      : 'text-zinc-200'
                }`}
              >
                {result.color === 'green' ? '¡CERO!' : result.color === 'red' ? 'ROJO' : 'NEGRO'}
              </p>
              <p className="text-2xl font-black text-amber-200 tabular">#{result.pocket}</p>
              <p className="mt-1 text-zinc-500 tabular">
                retorno {result.total_return} / apostado {result.total_bet}
              </p>
            </>
          )}
          {phase === 'ball' && (
            <>
              <p className="font-bold uppercase tracking-wider text-amber-300">girando…</p>
              <p className="text-zinc-500">la bolilla decide</p>
            </>
          )}
          {phase === 'closed' && (
            <>
              <p className="font-bold uppercase tracking-wider text-red-300">no more bets</p>
              <p className="text-zinc-500"> prepará la suerte</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
