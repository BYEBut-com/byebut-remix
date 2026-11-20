'use client';

/**
 * RouletteTable — mesa de ruleta europea visual.
 *
 * Muestra la bolilla gigante con su color, la posición en la rueda y
 * el historial de últimos números (estilo casino real). Las apuestas
 * se configuran en el panel padre.
 */

import { useEffect, useState } from 'react';
import { casinoAudio } from '@/lib/casinoAudio';
import type { CasinoSkin } from './skins';

export interface RouletteSpinResult {
  pocket: number;
  wheel_position: number;
  color: string;
  results: { bet_index: number; matched: boolean; payout: number }[];
  total_return: number;
  total_bet: number;
}

interface Props {
  result: RouletteSpinResult | null;
  /** Historial de pockets (el padre acumula). */
  history: number[];
  animKey: number;
  /** Skin/tema — en neon/crypto la mesa toma acentos futuristas. */
  skin?: CasinoSkin;
}

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function pocketColor(n: number): 'red' | 'black' | 'green' {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

const COLOR_BG: Record<string, string> = {
  red: 'from-red-600 to-red-800 border-red-400',
  black: 'from-zinc-700 to-zinc-900 border-zinc-400',
  green: 'from-emerald-600 to-emerald-800 border-emerald-300',
};

const COLOR_TEXT: Record<string, string> = {
  red: 'text-red-300',
  black: 'text-zinc-200',
  green: 'text-emerald-300',
};

export function RouletteTable({ result, history, animKey, skin }: Props) {
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (!result || animKey === 0) return;
    casinoAudio.resume();
    casinoAudio.rouletteTick();
    if (result.total_return > result.total_bet) casinoAudio.winSmall();
    setPop(true);
    const t = setTimeout(() => setPop(false), 600);
    return () => clearTimeout(t);
  }, [result, animKey]);

  const recent = history.slice(-12).reverse();

  return (
    <div
      className="rounded-xl border border-zinc-700/80 bg-gradient-to-b from-zinc-900 to-zinc-950 p-4 shadow-[inset_0_1px_0_rgba(245,197,66,0.15)]"
      style={
        skin && skin.id !== 'olympus'
          ? {
              boxShadow: `inset 0 1px 0 ${skin.colors.primarySoft}, 0 0 28px ${skin.colors.primarySoft}`,
            }
          : undefined
      }
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {/* Bolilla */}
        <div
          className={`flex h-28 w-28 shrink-0 items-center justify-center rounded-full border-4 bg-gradient-to-br text-4xl font-black transition-transform duration-300 ${
            result
              ? COLOR_BG[pocketColor(result.pocket)]
              : 'from-zinc-800 to-zinc-950 border-zinc-700 text-zinc-600'
          } ${pop ? 'scale-110 casino-coin-flash' : 'scale-100'} ${
            result && result.total_return > result.total_bet
              ? 'shadow-[0_0_25px_rgba(245,197,66,0.5)]'
              : ''
          }`}
          style={
            skin && skin.id !== 'olympus'
              ? {
                  boxShadow: `0 0 26px ${skin.colors.primarySoft}, inset 0 0 14px rgba(255,255,255,0.15)`,
                }
              : undefined
          }
        >
          {result ? result.pocket : '·'}
        </div>

        <div className="min-w-0 flex-1 text-center sm:text-left">
          {result ? (
            <>
              <p className={`text-lg font-bold ${COLOR_TEXT[pocketColor(result.pocket)]}`}>
                {result.color === 'red' ? 'Rojo' : result.color === 'black' ? 'Negro' : 'Cero'}
                <span className="ml-2 text-sm font-normal text-zinc-500">
                  posición {result.wheel_position} en la rueda
                </span>
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                Apostado {result.total_bet} → retornado {result.total_return}
              </p>
              {result.results.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs">
                  {result.results.map((b, i) => (
                    <li key={i} className={b.matched ? 'text-emerald-400' : 'text-zinc-500'}>
                      {b.matched ? '✓' : '✗'} apuesta {i + 1}
                      {b.matched ? ` — paga ${b.payout}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-zinc-600">
              La bolilla está lista — elegí tus apuestas y girá.
            </p>
          )}
        </div>
      </div>

      {/* Historial */}
      {recent.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">
            Últimos resultados
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recent.map((n, i) => {
              const c = pocketColor(n);
              return (
                <span
                  key={`${n}-${i}`}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold ${
                    c === 'red'
                      ? 'border-red-500/60 bg-red-500/20 text-red-300'
                      : c === 'black'
                        ? 'border-zinc-500/60 bg-zinc-700/40 text-zinc-200'
                        : 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {n}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
