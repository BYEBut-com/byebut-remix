'use client';

/**
 * SlotsMachine — máquina de slots animada (estilo juego real).
 *
 * - Rodillos con strip scroll: fillers aleatorios + columna final del
 *   resultado del engine (la matemática NUNCA se toca — solo se anima).
 * - Bonus de free spins: los giros gratis ya vienen en `result.bonus.spins`
 *   (deterministas, reproducibles por /verify) y se reproducen en pantalla
 *   uno por uno con banner "GIRO GRATIS i/n".
 * - Jackpot: si `jackpot_win > 0` se celebra con banner full-width.
 * - Highlight de celdas ganadoras usando `paylines` del config real
 *   (?config=1) — líneas exactas, no aproximadas.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { casinoAudio } from '@/lib/casinoAudio';
import { SlotIcon } from './symbols';
import { ParticleBurst, type BurstKind } from './ParticleBurst';
import { reducedMotion, useCountUp } from './gameFeel';
import type { CasinoSkin } from './skins';

export interface LineWin {
  line: number;
  symbol: string;
  count: number;
  multiplier: number;
  amount: number;
}

export interface BonusSpin {
  grid: string[][];
  total_win: number;
  line_wins: LineWin[];
}

export interface BonusRound {
  spins: BonusSpin[];
  total_win: number;
}

export interface CascadeRound {
  grid: string[][];
  line_wins: LineWin[];
  multiplier: number;
  total_win: number;
}

export interface SlotsSpinResult {
  grid: string[][];
  line_wins: LineWin[];
  scatter_mult: number;
  total_win: number;
  bet: number;
  line_bet: number;
  bonus?: BonusRound | null;
  jackpot_win?: number;
  pot_before?: number;
  cascades?: CascadeRound[];
}

interface Props {
  /** Último resultado del engine. `spinKey` debe incrementar por spin. */
  result: SlotsSpinResult | null;
  spinKey: number;
  /** Pool de símbolos para los fillers del reel (ids del config). */
  symbolPool: string[];
  /** Paylines del config (índice de payline → fila por rodillo). */
  paylines?: number[][];
  wild?: string;
  scatter?: string;
  /** Pozo actual para el ticker (de GET /games/{id}?config=1 → pot). */
  pot?: number | null;
  /** Scatter count que dispara bonus (free_spins.trigger o jackpot.trigger). */
  bonusTriggerScatters?: number;
  /** Skin/tema visual (marco, pozo, reels). Default: look dorado olympus. */
  skin?: CasinoSkin;
  /** Dimensiones del config (slots v2: default 5×3, hasta 6×4). */
  reelsCount?: number;
  rowsCount?: number;
  onAnimatingChange?: (animating: boolean) => void;
}

const CELL = 74;
const FILLER = 9;

interface ReelState {
  strip: string[];
  offset: number;
  dur: number;
  delay: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Cuenta scatters en los primeros `reels` rodillos del grid [reel][row]. */
function countScattersInReels(grid: string[][], reels: number, scatter: string): number {
  let n = 0;
  for (let r = 0; r < Math.min(reels, grid.length); r++) {
    for (const sym of grid[r] ?? []) if (sym === scatter) n++;
  }
  return n;
}

function totalScatters(grid: string[][], scatter: string): number {
  return countScattersInReels(grid, grid.length, scatter);
}

function buildStrip(grid: string[][], reel: number, pool: string[], rows: number): string[] {
  const fillers: string[] = [];
  for (let i = 0; i < FILLER; i++) {
    fillers.push(pool[Math.floor(Math.random() * pool.length)] ?? '?');
  }
  const col = grid[reel] ?? [];
  const tail = Array.from({ length: rows }, (_, i) => col[i] ?? '?');
  return [...fillers, ...tail];
}

export function SlotsMachine({
  result,
  spinKey,
  symbolPool,
  paylines,
  wild,
  scatter,
  pot,
  bonusTriggerScatters,
  skin,
  reelsCount = 5,
  rowsCount = 3,
  onAnimatingChange,
}: Props) {
  const [reels, setReels] = useState<ReelState[]>(() =>
    Array.from({ length: reelsCount }, () => ({
      strip: Array.from(
        { length: FILLER + rowsCount },
        (_, i) => symbolPool[i % Math.max(1, symbolPool.length)] ?? '?'
      ),
      offset: 0,
      dur: 0,
      delay: 0,
    }))
  );
  const [visibleGrid, setVisibleGrid] = useState<string[][] | null>(null);
  const [phase, setPhase] = useState<'idle' | 'spin' | 'bonus' | 'done'>('idle');
  const [banner, setBanner] = useState<string | null>(null);
  const [bonusProgress, setBonusProgress] = useState<{ i: number; n: number; acc: number } | null>(
    null
  );
  const [anticipating, setAnticipating] = useState(false);
  const [squash, setSquash] = useState(false);
  const [shake, setShake] = useState<'none' | 'soft' | 'hard'>('none');
  const [burst, setBurst] = useState<{ n: number; kind: BurstKind; intensity: number } | null>(
    null
  );
  const tokenRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const poolRef = useRef(symbolPool);
  poolRef.current = symbolPool;

  // Win presentation: el total del spin "cuenta" ~1.1s al quedar done.
  const winShown = useCountUp(phase === 'done' && result ? result.total_win : 0, {
    duration: 1100,
    delay: 200,
  });
  const winTarget = phase === 'done' && result ? result.total_win : 0;

  // Win count-up: tick sincronizado que acelera con el premio
  // (efecto "Starburst" — P0 de docs/CASINO_GAME_FEEL_RESEARCH.md).
  useEffect(() => {
    if (winTarget <= 0) return;
    let step = 0;
    const iv = setInterval(() => casinoAudio.winTick(step++), 95);
    const stop = setTimeout(() => clearInterval(iv), 1400);
    return () => {
      clearInterval(iv);
      clearTimeout(stop);
    };
  }, [winTarget, phase]);

  const animateTo = useCallback(
    (grid: string[][], dur: number, step: number, lastExtraMs = 0) =>
      new Promise<void>((resolve) => {
        const pool = poolRef.current;
        setReels((prev) =>
          prev.map((_, i) => ({
            strip: buildStrip(grid, i, pool, rowsCount),
            offset: 0,
            // El último rodillo puede tener "dur" extra (anticipación):
            // frena notablemente después que el resto.
            dur: i === reelsCount - 1 ? dur + lastExtraMs : dur,
            delay: i * step,
          }))
        );
        // Tick de rodillos en movimiento (~120ms) — refuerza la velocidad
        // percibida del spin (P0 research: reel tick durante giro).
        let tickStep = 0;
        const tickIv = setInterval(() => casinoAudio.reelTick(tickStep++), 120);
        // Pre-bounce: retroceso de ~12px en ~50ms antes del spin — la
        // literatura de game feel dice que unos ms de "carga" aumentan
        // notablemente la sensación de fuerza del rodillo.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            setReels((prev) => prev.map((r) => ({ ...r, offset: -FILLER * CELL + 12, dur: 45 })));
            setTimeout(() => {
              setReels((prev) =>
                prev.map((r, i) => ({
                  ...r,
                  offset: -FILLER * CELL,
                  dur: i === reelsCount - 1 ? dur + lastExtraMs : dur,
                  delay: i * step,
                }))
              );
            }, 50);
          })
        );
        setTimeout(
          () => {
            clearInterval(tickIv);
            resolve();
          },
          dur + lastExtraMs + (reelsCount - 1) * step + 190
        );
      }),
    [reelsCount, rowsCount]
  );

  // Redimensionar rodillos si cambia el config entre juegos (5×3 ↔ 6×4).
  useEffect(() => {
    setReels(
      Array.from({ length: reelsCount }, () => ({
        strip: Array.from(
          { length: FILLER + rowsCount },
          (_, i) => symbolPool[i % Math.max(1, symbolPool.length)] ?? '?'
        ),
        offset: 0,
        dur: 0,
        delay: 0,
      }))
    );
    setVisibleGrid(null);
    setPhase('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reelsCount, rowsCount]);

  // Secuencia principal: spin → bonus (si hay) → jackpot → done.
  useEffect(() => {
    if (!result || spinKey === 0) return;
    const token = ++tokenRef.current;
    const alive = () => token === tokenRef.current;
    setPhase('spin');
    setBanner(null);
    setBonusProgress(null);
    setAnticipating(false);
    setShake('none');
    onAnimatingChange?.(true);

    // Near-miss: ≥2 scatters en los primeros 3 rodillos pero menos del
    // total necesario y sin bonus → el rodillo restante se hace lento,
    // la pantalla se oscurece y sube un tono de anticipación.
    const trigger = bonusTriggerScatters ?? 3;
    const nearMiss =
      !!scatter &&
      !result.bonus &&
      totalScatters(result.grid, scatter) < trigger &&
      countScattersInReels(result.grid, 3, scatter) >= Math.min(2, trigger - 1);

    // Anticipación del ÚLTIMO rodillo: puede caer bonus/scatter.
    // Cubre 3 casos: near-miss clásico, el bonus ya está ganado en los
    // primeros N-1 rodillos (scattersEarly >= trigger), o el último
    // rodillo decide (scattersEarly == trigger-1 y el total llega).
    const scattersEarly = scatter
      ? countScattersInReels(result.grid, Math.max(1, reelsCount - 1), scatter)
      : 0;
    const scattersTotal = scatter ? totalScatters(result.grid, scatter) : 0;
    const lastReelDecides = !!scatter && scattersEarly >= trigger - 1 && scattersTotal >= trigger;
    const lastReelLocked = !!scatter && scattersEarly >= trigger;
    const lastReelDrama = nearMiss || lastReelDecides || lastReelLocked;
    const pace = reducedMotion() ? 0.45 : 1;

    // Sonidos escalonados por rodillo al aterrizar (el último puede
    // tener dur extra por anticipación).
    const scheduleReelStops = (dur: number, step: number, gain = 1, lastExtra = 0) => {
      for (let i = 0; i < reelsCount; i++) {
        const extra = i === reelsCount - 1 ? lastExtra : 0;
        const t = dur + extra + i * step + 60;
        timersRef.current.push(
          setTimeout(() => {
            if (alive()) casinoAudio.reelStop(i * gain);
          }, t)
        );
      }
      timersRef.current.push(
        setTimeout(
          () => {
            if (alive()) {
              setSquash(true);
              setTimeout(() => alive() && setSquash(false), 420);
            }
          },
          dur + lastExtra + (reelsCount - 1) * step + 80
        )
      );
    };

    const celebrate = (win: number, jackpotWin: number) => {
      const betAmt = result.bet > 0 ? result.bet : 1;
      const ratio = win / betAmt;
      if (jackpotWin > 0 || ratio >= 10) {
        casinoAudio.jackpot();
        setShake('hard');
        setBurst({ n: Date.now(), kind: 'confetti', intensity: 1 });
        setTimeout(() => alive() && setShake('none'), 900);
      } else if (ratio >= 5) {
        casinoAudio.winBig();
        setShake('soft');
        setBurst({ n: Date.now(), kind: 'coins', intensity: 0.9 });
        setTimeout(() => alive() && setShake('none'), 600);
      } else if (win > 0) {
        // LDW o premio chico: celebración proporcional (aun si win < bet).
        casinoAudio.winSmall();
        setBurst({ n: Date.now(), kind: win < betAmt ? 'sparks' : 'coins', intensity: 0.45 });
      }
    };

    (async () => {
      try {
        casinoAudio.resume();
        casinoAudio.spin();
        // Spin principal: stagger normal o "drama" si el último rodillo
        // puede definir bonus/scatter (near-miss / locked / decides).
        const mainDur = Math.round((lastReelDrama ? 2600 : 1700) * pace);
        const mainStep = Math.round((lastReelDrama ? 420 : 230) * pace);
        // Hold/creep (P1 research §6): el último rodillo no solo "dura
        // más" — gira a ~mitad de velocidad durante ~1.5s extra mientras
        // el overlay de anticipación sigue activo, y un segundo tick de
        // tensión suena a mitad del creep. Patrón pixi-reels ADR-020.
        const lastExtra = Math.round((lastReelDrama ? 1500 : 0) * pace);
        if (lastReelDrama) {
          setAnticipating(true);
          casinoAudio.anticipation();
          timersRef.current.push(
            setTimeout(
              () => {
                if (alive()) casinoAudio.anticipation();
              },
              Math.round((mainDur + lastExtra) * 0.55)
            )
          );
        }
        scheduleReelStops(mainDur, mainStep, 1, lastExtra);
        await animateTo(result.grid, mainDur, mainStep, lastExtra);
        setAnticipating(false);
        if (!alive()) return;
        setVisibleGrid(result.grid);

        const bonus = result.bonus;
        if (bonus && bonus.spins.length > 0) {
          setPhase('bonus');
          setBanner(`¡BONUS! ${bonus.spins.length} giros gratis`);
          casinoAudio.winBig();
          await sleep(Math.round(1100 * pace));
          if (!alive()) return;
          let acc = 0;
          for (let i = 0; i < bonus.spins.length; i++) {
            const bs = bonus.spins[i];
            setBonusProgress({ i: i + 1, n: bonus.spins.length, acc });
            casinoAudio.spin();
            const bsDur = Math.round(900 * pace);
            const bsStep = Math.round(110 * pace);
            scheduleReelStops(bsDur, bsStep, 0.5);
            await animateTo(bs.grid, bsDur, bsStep);
            if (!alive()) return;
            acc += bs.total_win;
            setBonusProgress({ i: i + 1, n: bonus.spins.length, acc });
            await sleep(Math.round(420 * pace));
            if (!alive()) return;
          }
          setBanner(`Bonus completo: +${bonus.total_win}`);
          casinoAudio.winBig();
          setBurst({ n: Date.now(), kind: 'coins', intensity: 0.7 });
          await sleep(Math.round(1500 * pace));
          if (!alive()) return;
          // Volver al grid base del spin principal.
          await animateTo(result.grid, Math.round(650 * pace), Math.round(80 * pace));
          if (!alive()) return;
          setVisibleGrid(result.grid);
        }

        if ((result.jackpot_win ?? 0) > 0) {
          setBanner(`★ ¡JACKPOT! +${result.jackpot_win} ★`);
          setPhase('bonus');
          await sleep(Math.round(2400 * pace));
          if (!alive()) return;
        }

        // Hitstop: micro-freeze ~130ms antes de la celebración grande —
        // el frame quieto unos ms antes del estallido aumenta el impacto
        // (P0 research: hitstop en reveals grandes).
        const preRatio = result.bet > 0 ? result.total_win / result.bet : 0;
        if ((result.jackpot_win ?? 0) > 0 || preRatio >= 10) await sleep(130);
        celebrate(result.total_win, result.jackpot_win ?? 0);
        setBonusProgress(null);
        setBanner(null);
        setPhase('done');
      } finally {
        if (alive()) onAnimatingChange?.(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, spinKey]);

  // Limpieza de timers al desmontar.
  useEffect(
    () => () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      casinoAudio.crashRiserStop();
    },
    []
  );

  // Celdas ganadoras: líneas exactas vía paylines + scatters/wilds.
  const winCells = new Set<string>();
  if (phase === 'done' && result && visibleGrid) {
    result.line_wins.forEach((w) => {
      const line = paylines?.[w.line];
      if (!line) return;
      line.forEach((row, reel) => {
        const sym = visibleGrid[reel]?.[row];
        if (sym === w.symbol || (wild && sym === wild)) {
          winCells.add(`${reel}:${row}`);
        }
      });
    });
    if (scatter) {
      visibleGrid.forEach((col, reel) =>
        col.forEach((sym, row) => {
          if (sym === scatter) winCells.add(`${reel}:${row}`);
        })
      );
    }
  }

  const grid = visibleGrid ?? result?.grid ?? null;

  return (
    <div className="relative" style={{ perspective: '1400px' }}>
      {/* Celebraciones: monedas 3D / confeti / chispas (LDW). */}
      {burst && (
        <ParticleBurst
          key={burst.n}
          burst={burst.n}
          kind={burst.kind}
          intensity={burst.intensity}
          originY={0.7}
        />
      )}
      {/* Ticker del pozo */}
      {pot != null && pot > 0 && (
        <div className="mb-3 flex items-center justify-center gap-2">
          <span
            className={`casino-float-y relative overflow-hidden rounded-full border px-5 py-1.5 text-sm font-black tracking-widest tabular ${
              skin?.potBadgeClass ??
              'border-amber-300/70 bg-gradient-to-b from-amber-400/25 to-amber-600/10 text-amber-200 shadow-[0_0_20px_rgba(245,197,66,0.3)]'
            }`}
          >
            ★ POZO {pot.toLocaleString('es-UY')}
          </span>
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
            5 scatters lo llevan
          </span>
        </div>
      )}

      {/* Máquina — tilt 3D CSS (perspective en el padre) + screen shake. */}
      <div
        className={`casino-3d-machine relative rounded-2xl border-4 p-3 transition-all duration-300 ${
          phase === 'bonus'
            ? 'border-amber-300 shadow-[0_0_50px_rgba(245,197,66,0.45)]'
            : (skin?.machineFrameClass ??
              'border-zinc-700 shadow-[inset_0_2px_24px_rgba(0,0,0,0.85),0_0_0_1px_rgba(245,197,66,0.15)]')
        } ${shake === 'soft' ? 'casino-screen-shake' : ''} ${shake === 'hard' ? 'casino-shake-hard' : ''} ${
          anticipating ? 'casino-glow-pulse' : ''
        }`}
        style={{
          transform: 'rotateX(6deg) translateZ(0)',
          transformStyle: 'preserve-3d',
          background:
            skin?.machineBg ??
            'radial-gradient(ellipse at 50% 0%, rgba(16,185,129,0.14), transparent 60%), linear-gradient(180deg, #18181b 0%, #0c0c0e 100%)',
        }}
      >
        {/* Near-miss: oscurecido + aura en los rodillos restantes */}
        {anticipating && (
          <div className="pointer-events-none absolute inset-0 z-10 rounded-2xl bg-black/55" />
        )}
        {anticipating && (
          <div className="pointer-events-none absolute inset-x-16 top-1/2 z-10 h-40 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(245,197,66,0.35),transparent_70%)] blur-md" />
        )}
        {/* Luz superior de la máquina */}
        <div className="pointer-events-none absolute inset-x-10 top-1.5 h-1 rounded-full bg-amber-200/70 blur-[6px]" />
        {/* Brillo de paño en los bordes */}
        <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_0_60px_rgba(16,185,129,0.12)]" />

        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${reelsCount}, minmax(0, 1fr))` }}
        >
          {reels.map((r, i) => (
            <div
              key={i}
              className={`relative overflow-hidden rounded-lg border border-zinc-600/80 bg-gradient-to-b shadow-[inset_0_0_20px_rgba(0,0,0,0.7)] ${
                skin?.reelClass ?? 'from-zinc-950 via-emerald-950/40 to-zinc-950'
              } ${
                squash ? 'casino-reel-squash' : ''
              } ${anticipating && i >= reelsCount - 2 ? 'border-amber-300/70 shadow-[0_0_18px_rgba(245,197,66,0.35),inset_0_0_20px_rgba(0,0,0,0.7)]' : ''}`}
              style={{
                height: CELL * rowsCount,
                animationDelay: `${i * 55}ms`,
                transform: anticipating && i >= reelsCount - 2 ? 'translateZ(18px)' : undefined,
              }}
            >
              {/* máscaras superior/inferior para efecto de profundidad */}
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-black/70 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-black/70 to-transparent" />
              <div
                className="will-change-transform"
                style={{
                  transform: `translateY(${r.offset}px)`,
                  transition: r.dur
                    ? `transform ${r.dur}ms cubic-bezier(0.12,0.78,0.22,1) ${r.delay}ms`
                    : 'none',
                }}
              >
                {r.strip.map((sym, j) => {
                  // celda visible final = últimas 3 del strip
                  const isFinalCell = j >= r.strip.length - rowsCount;
                  const row = j - (r.strip.length - rowsCount);
                  const isWin =
                    isFinalCell && phase === 'done' && grid ? winCells.has(`${i}:${row}`) : false;
                  return (
                    <div
                      key={j}
                      className={`flex items-center justify-center ${isWin ? 'animate-pulse' : ''}`}
                      style={{
                        height: CELL,
                        background: isWin
                          ? `radial-gradient(circle, ${skin?.colors.primarySoft ?? 'rgba(245,197,66,0.35)'}, transparent 75%)`
                          : undefined,
                        boxShadow: isWin
                          ? `inset 0 0 0 2px ${skin?.colors.primary ?? '#F5C542'}`
                          : undefined,
                      }}
                    >
                      <SlotIcon id={sym} size={CELL - 14} />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Banner de bonus/jackpot */}
        {banner && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 -translate-y-1/2 text-center">
            <span
              className={`inline-block animate-bounce rounded-xl px-6 py-3 text-2xl font-black tracking-wide ${
                banner.includes('JACKPOT')
                  ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 text-black shadow-[0_0_50px_rgba(245,197,66,0.8)]'
                  : 'bg-amber-500/95 text-black shadow-lg'
              }`}
            >
              {banner}
            </span>
          </div>
        )}

        {/* Progreso de free spins */}
        {bonusProgress && (
          <div className="absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/70 px-4 py-1 text-xs font-semibold text-amber-300">
            Giro gratis {bonusProgress.i}/{bonusProgress.n} — +{bonusProgress.acc}
          </div>
        )}
      </div>

      {/* Resultado del spin (post-animación) */}
      {phase === 'done' && result && (
        <div className="mt-3 rounded-xl border border-zinc-700 bg-zinc-950 p-4">
          {result.line_wins.length > 0 && (
            <ul className="mb-2 space-y-1 text-sm">
              {result.line_wins.map((w, i) => (
                <li key={i} className="flex items-center gap-2 text-emerald-400">
                  <SlotIcon id={w.symbol} size={22} />
                  <span>
                    línea {w.line + 1}: {w.count}× {w.symbol} → +{w.amount}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {result.scatter_mult > 0 && (
            <p className="text-xs text-amber-300">Scatter ×{result.scatter_mult} de apuesta</p>
          )}
          {result.cascades && result.cascades.length > 0 && (
            <p className="text-xs text-fuchsia-300">
              Cascada ×{result.cascades.length} — hasta multiplicador ×
              {result.cascades[result.cascades.length - 1]?.multiplier ?? 1}
            </p>
          )}
          {result.bonus && (
            <p className="text-xs text-sky-300">
              Bonus: {result.bonus.spins.length} giros gratis → +{result.bonus.total_win}
            </p>
          )}
          {(result.jackpot_win ?? 0) > 0 && (
            <p className="text-sm font-bold text-amber-300">★ JACKPOT +{result.jackpot_win} ★</p>
          )}
          <p
            className={`mt-2 font-mono text-xl font-black tracking-wide tabular ${
              result.total_win <= 0
                ? 'text-zinc-500'
                : result.total_win < result.bet
                  ? 'text-amber-300'
                  : 'text-emerald-300'
            }`}
          >
            {result.total_win <= 0
              ? 'SIN PREMIO — ¡OTRA!'
              : result.total_win < result.bet
                ? `GANASTE ${Math.round(winShown)} (menor a la apuesta)`
                : `GANASTE ${Math.round(winShown)}`}
          </p>
        </div>
      )}
    </div>
  );
}
