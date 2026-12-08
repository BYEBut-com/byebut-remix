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

import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { casinoAudio } from '@/lib/casinoAudio';
import { SlotIcon } from './symbols';
import { ParticleBurst, type BurstKind } from './ParticleBurst';
import { reducedMotion, useCountUp } from './gameFeel';
import { ReelEngine, type ReelTrackSpec } from './reelEngine';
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
  /** Deck de control DENTRO del gabinete (botones/bet/auto) — el padre
   *  pasa el JSX ya armado; la máquina solo lo monta bajo los rodillos. */
  deck?: ReactNode;
}

const CELL = 74;
const FILLER = 9;
/** Celdas de buffer arriba/abajo de la ventana visible por rodillo. */
const REEL_BUF = 2;

/** Módulo positivo (índices de strip pueden ser negativos al scrollear). */
const mod = (a: number, n: number) => ((a % n) + n) % n;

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
    // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
    fillers.push(pool[Math.floor(Math.random() * pool.length)] ?? '?');
  }
  const col = grid[reel] ?? [];
  const tail = Array.from({ length: rows }, (_, i) => col[i] ?? '?');
  return [...fillers, ...tail];
}

/** Grid pseudo-aleatorio para el estado idle (antes del primer spin). */
function idleGrid(reels: number, rows: number, pool: string[]): string[][] {
  const p = Math.max(1, pool.length);
  return Array.from({ length: reels }, (_, r) =>
    Array.from({ length: rows }, (_, w) => pool[(r * rows + w) % p] ?? '?')
  );
}

/**
 * Dado un grid [reel][row], devuelve los strips virtuales y la matriz de
 * símbolos que debe mostrar cada celda del pool en posición de reposo
 * (pos = to, frac = 0 → la ventana visible muestra el grid).
 */
function cellSymsFor(
  grid: string[][],
  reels: number,
  rows: number,
  pool: string[],
  poolSize: number
): { syms: string[][]; strips: string[][] } {
  const strips = Array.from({ length: reels }, (_, i) => buildStrip(grid, i, pool, rows));
  const syms = strips.map((strip) => {
    const to = strip.length - rows;
    const S = strip.length;
    return Array.from({ length: poolSize }, (_, s) => strip[mod(to + s - REEL_BUF, S)] ?? '?');
  });
  return { syms, strips };
}

interface ReelCellViewProps {
  sym: string;
  reel: number;
  slot: number;
  isWin: boolean;
  pop: boolean;
  wild?: string;
  scatter?: string;
  accent: string;
  accentSoft: string;
  cellRef: (el: HTMLDivElement | null) => void;
}

/**
 * Celda de rodillo memoizada: solo re-renderiza cuando cambia su símbolo
 * o flags visuales — los transforms los escribe el reelEngine por ref,
 * nunca por React (60fps sin re-renders).
 */
const ReelCellView = memo(function ReelCellView({
  sym,
  reel,
  slot,
  isWin,
  pop,
  wild,
  scatter,
  accent,
  accentSoft,
  cellRef,
}: ReelCellViewProps) {
  return (
    <div
      ref={cellRef}
      className={`casino-cell absolute left-0 top-0 flex items-center justify-center ${
        isWin ? 'casino-win-cell overflow-hidden' : pop ? 'casino-cell-pop' : ''
      }`}
      style={{
        width: '100%',
        height: CELL,
        background: isWin ? `radial-gradient(circle, ${accentSoft}, transparent 75%)` : undefined,
        boxShadow: isWin ? `inset 0 0 0 2px ${accent}` : undefined,
      }}
    >
      {/* Medallón 3D CSS: disco metálico + sway rotateY (token físico)
          + pop/destello al ganar. El símbolo parece una ficha emitida. */}
      <span
        className={`casino-symbol ${isWin ? 'casino-symbol-win' : ''}`}
        style={{ animationDelay: `${((slot * 197 + reel * 61) % 1800) / 1000}s` }}
      >
        <span
          className={`casino-symbol-sway ${isWin ? 'casino-symbol-sway-win' : ''}`}
          style={
            {
              '--sym-accent': sym === wild ? '#F5C542' : sym === scatter ? '#C084FC' : accent,
            } as CSSProperties
          }
        >
          <span
            className={`casino-symbol-disc ${
              sym === wild
                ? 'casino-symbol-disc--wild'
                : sym === scatter
                  ? 'casino-symbol-disc--scatter'
                  : ''
            }`}
          />
          <SlotIcon id={sym} size={CELL - 18} />
        </span>
      </span>
    </div>
  );
});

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
  deck,
}: Props) {
  const poolSize = rowsCount + 2 * REEL_BUF;
  const [cellSyms, setCellSyms] = useState<string[][]>(
    () =>
      cellSymsFor(
        idleGrid(reelsCount, rowsCount, symbolPool),
        reelsCount,
        rowsCount,
        symbolPool,
        poolSize
      ).syms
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
  const [burstB, setBurstB] = useState<{ n: number; kind: BurstKind; intensity: number } | null>(
    null
  );
  const tokenRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const poolRef = useRef(symbolPool);
  poolRef.current = symbolPool;
  // Reel engine: strips virtuales, refs de celdas/bezel y scheduler propio.
  const stripRefs = useRef<string[][]>([]);
  const cellEls = useRef<(HTMLDivElement | null)[][]>([]);
  const bezelEls = useRef<(HTMLDivElement | null)[]>([]);
  const cellRefCbs = useRef(new Map<string, (el: HTMLDivElement | null) => void>());
  const engineRef = useRef<ReelEngine | null>(null);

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

  /** Ref estable por celda: registra el nodo y deja el transform inicial
   *  de reposo (frac = 0). El engine lo pisa frame a frame durante el giro. */
  const getCellRef = useCallback((i: number, s: number) => {
    const key = `${i}:${s}`;
    let cb = cellRefCbs.current.get(key);
    if (!cb) {
      cb = (el) => {
        const arr = cellEls.current[i] ?? (cellEls.current[i] = []);
        arr[s] = el;
        if (el) {
          el.style.transform = `translate3d(0, ${((s - REEL_BUF) * CELL).toFixed(2)}px, 0)`;
        }
      };
      cellRefCbs.current.set(key, cb);
    }
    return cb;
  }, []);

  /** Escribe transforms + símbolos de un frame del engine (por rodillo).
   *  pos en celdas (float); speed en celdas/s para el blur de crucero. */
  const applyFrame = useCallback((reel: number, pos: number, speed: number) => {
    const strip = stripRefs.current[reel];
    const cells = cellEls.current[reel];
    if (!strip || !cells) return;
    const S = strip.length;
    const base = Math.floor(pos);
    const frac = pos - base;
    const bz = bezelEls.current[reel];
    bz?.classList.toggle('casino-reel-blur', speed > 5);
    const changes: { s: number; sym: string }[] = [];
    for (let s = 0; s < cells.length; s++) {
      const sym = strip[mod(base + s - REEL_BUF, S)] ?? '?';
      const el = cells[s];
      if (el) {
        el.style.transform = `translate3d(0, ${((s - REEL_BUF - frac) * CELL).toFixed(2)}px, 0)`;
      }
      changes.push({ s, sym });
    }
    setCellSyms((prev) => {
      const cur = prev[reel];
      if (!cur) return prev;
      let row = cur;
      let changed = false;
      for (const c of changes) {
        if (row[c.s] !== c.sym) {
          if (!changed) {
            row = row.slice();
            changed = true;
          }
          row[c.s] = c.sym;
        }
      }
      if (!changed) return prev;
      const next = prev.slice();
      next[reel] = row;
      return next;
    });
  }, []);

  /** Deja los rodillos en reposo mostrando `grid` (sin animación). */
  const resetReels = useCallback(
    (grid: string[][]) => {
      const { syms, strips } = cellSymsFor(grid, reelsCount, rowsCount, poolRef.current, poolSize);
      stripRefs.current = strips;
      // Truncar refs de celdas/bezel si cambió la geometría (rowsCount).
      cellEls.current = cellEls.current
        .slice(0, reelsCount)
        .map((arr) => arr?.slice(0, poolSize) ?? []);
      bezelEls.current = bezelEls.current.slice(0, reelsCount);
      setCellSyms(syms);
      for (let i = 0; i < reelsCount; i++) {
        const cells = cellEls.current[i];
        if (!cells) continue;
        for (let s = 0; s < cells.length; s++) {
          const el = cells[s];
          if (el) {
            el.style.transform = `translate3d(0, ${((s - REEL_BUF) * CELL).toFixed(2)}px, 0)`;
          }
        }
      }
    },
    [reelsCount, rowsCount, poolSize]
  );

  /**
   * Gira los rodillos hasta mostrar `grid` usando el reelEngine:
   * stagger por rodillo, decelera con bounce, creep de anticipación en
   * el último cuando hay drama, blur automático por velocidad.
   */
  const spinReels = useCallback(
    (
      grid: string[][],
      opts: {
        dur: number;
        step: number;
        gain?: number;
        lastExtra?: number;
        creepMs?: number;
        pace?: number;
      }
    ): Promise<void> => {
      const { dur, step, gain = 1, lastExtra = 0, creepMs = 0, pace = 1 } = opts;
      const pool = poolRef.current;
      bezelEls.current.forEach((el) => el?.classList.remove('casino-reel-blur'));
      // Tick de rodillos en movimiento (~120ms) — refuerza la velocidad
      // percibida del spin (P0 research: reel tick durante giro).
      let tickStep = 0;
      const tickIv = setInterval(() => casinoAudio.reelTick(tickStep++), 120);
      const engine = (engineRef.current ??= new ReelEngine());
      const specs: ReelTrackSpec[] = [];
      for (let i = 0; i < reelsCount; i++) {
        const strip = buildStrip(grid, i, pool, rowsCount);
        stripRefs.current[i] = strip;
        const S = strip.length;
        const to = S - rowsCount;
        // Viaje: ~2 strips + jitter → blur denso sin ser infinito.
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        const travel = S * 2 + Math.floor(Math.random() * S);
        const isLast = i === reelsCount - 1;
        const drama = isLast && (lastExtra > 0 || creepMs > 0);
        specs.push({
          strip,
          from: to - travel,
          to,
          duration: dur + (isLast ? lastExtra : 0),
          delay: i * step,
          decelMs: drama ? Math.round(820 * pace) : Math.round(430 * pace),
          creep: drama ? { ms: Math.round(creepMs * pace), ratio: 0.09 } : undefined,
          onStop: () => casinoAudio.reelStop(i * gain),
        });
      }
      return new Promise<void>((resolve) => {
        engine.start(specs, {
          onFrame: applyFrame,
          onDone: () => {
            clearInterval(tickIv);
            bezelEls.current.forEach((el) => el?.classList.remove('casino-reel-blur'));
            // Squash de aterrizaje en toda la ventana al completar el giro.
            setSquash(true);
            timersRef.current.push(setTimeout(() => setSquash(false), 420));
            resolve();
          },
        });
      });
    },
    [reelsCount, rowsCount, applyFrame]
  );

  // Redimensionar rodillos si cambia el config entre juegos (5×3 ↔ 6×4).
  useEffect(() => {
    resetReels(idleGrid(reelsCount, rowsCount, poolRef.current));
    setVisibleGrid(null);
    setPhase('idle');
  }, [reelsCount, rowsCount, resetReels]);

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
    setBurstB(null);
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

    const celebrate = (win: number, jackpotWin: number) => {
      const betAmt = result.bet > 0 ? result.bet : 1;
      const ratio = win / betAmt;
      if (jackpotWin > 0) {
        casinoAudio.jackpot();
        setShake('hard');
        setBurst({ n: Date.now(), kind: 'confetti', intensity: 1 });
        setBurstB({ n: Date.now() + 1, kind: 'coins', intensity: 1 });
        setTimeout(() => alive() && setShake('none'), 900);
        return;
      }
      // Sound tiering formal por ratio (P1 research §11): mega ≥25×,
      // epic ≥10×, big ≥5×, small ≥1×. El burst visual acompaña el tier.
      const tier = casinoAudio.winTier(ratio);
      if (tier === 'mega' || tier === 'epic') {
        setShake('hard');
        // Celebration rig por tiers: mega = confetti + lluvia de monedas,
        // epic = confetti + monedas al 65%. Layouts distintos por tamaño.
        setBurst({
          n: Date.now(),
          kind: 'confetti',
          intensity: tier === 'mega' ? 1 : 0.9,
        });
        setBurstB({
          n: Date.now() + 1,
          kind: 'coins',
          intensity: tier === 'mega' ? 0.85 : 0.6,
        });
        setTimeout(() => alive() && setShake('none'), 900);
      } else if (tier === 'big') {
        setBurstB(null);
        setShake('soft');
        setBurst({ n: Date.now(), kind: 'coins', intensity: 0.9 });
        setTimeout(() => alive() && setShake('none'), 600);
      } else if (win > 0) {
        setBurstB(null);
        // LDW o premio chico: tier 'small' ya sonó; si ni eso (0<win<bet)
        // un tick suave + chispas discretas.
        if (tier === 'none') casinoAudio.winSmall();
        // Fruit Classic: hasta el premio chico paga en monedas — es la
        // fantasía del fruit machine (premios chicos perofreqüentes).
        const fruitCoins = skin?.id === 'fruit';
        setBurst({
          n: Date.now(),
          kind: fruitCoins || win >= betAmt ? 'coins' : 'sparks',
          intensity: fruitCoins ? 0.6 : 0.45,
        });
      } else {
        setBurstB(null);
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
        // Hold/creep: el último rodillo no solo "dura más" — su perfil de
        // velocidad lleva un tramo final a ~9% de crucero durante ~0.8s
        // (creep real del reelEngine) mientras el overlay sigue activo.
        const lastExtra = Math.round((lastReelDrama ? 1500 : 0) * pace);
        const creepMs = Math.round((lastReelDrama ? 800 : 0) * pace);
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
        await spinReels(result.grid, {
          dur: mainDur,
          step: mainStep,
          gain: 1,
          lastExtra,
          creepMs,
          pace,
        });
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
            await spinReels(bs.grid, { dur: bsDur, step: bsStep, gain: 0.5, pace });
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
          await spinReels(result.grid, {
            dur: Math.round(650 * pace),
            step: Math.round(80 * pace),
            pace,
          });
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
  }, [result, spinKey]);

  // Limpieza de timers y engine al desmontar. El token invalida las
  // continuaciones async (un spin a medio camino no sigue en componente muerto).
  useEffect(
    () => () => {
      tokenRef.current += 1;
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      engineRef.current?.stop();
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

  // Ratio win/bet para el banner de celebración (≥8× = "gran premio")
  // y tier visual del celebration rig: mega ≥25×, epic ≥10×, big ≥8×.
  const doneRatio =
    phase === 'done' && result && result.bet > 0 ? result.total_win / result.bet : 0;
  const showWinBanner = doneRatio >= 8 || ((result?.jackpot_win ?? 0) > 0 && phase === 'done');
  const doneTier =
    (result?.jackpot_win ?? 0) > 0
      ? 'jackpot'
      : doneRatio >= 25
        ? 'mega'
        : doneRatio >= 10
          ? 'epic'
          : doneRatio >= 8
            ? 'big'
            : 'none';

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
      {/* Segunda capa de celebración para tiers mega/epic/jackpot. */}
      {burstB && (
        <ParticleBurst
          key={`b${burstB.n}`}
          burst={burstB.n}
          kind={burstB.kind}
          intensity={burstB.intensity}
          originY={0.55}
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
        } ${phase === 'done' && (result?.total_win ?? 0) > 0 ? 'casino-glow-pulse' : ''}`}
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
        {/* Acentos de luz laterales (bisel metálico de gabinete). */}
        <div className="pointer-events-none absolute inset-y-8 left-1.5 w-1 rounded-full bg-gradient-to-b from-transparent via-white/10 to-transparent blur-[2px]" />
        <div className="pointer-events-none absolute inset-y-8 right-1.5 w-1 rounded-full bg-gradient-to-b from-transparent via-white/10 to-transparent blur-[2px]" />
        {/* Brillo de paño en los bordes */}
        <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_0_60px_rgba(16,185,129,0.12)]" />
        {/* Scanlines CRT: textura de monitor sobre la ventana de juego. */}
        <div className="casino-scanlines pointer-events-none absolute inset-0 z-10 rounded-2xl opacity-70" />

        <div className="relative">
          {/* Overlay SVG: dibuja las paylines que pagaron (stroke vectorial
            sobre la ventana de rodillos, solo cuando phase==='done'). */}
          {phase === 'done' && result && visibleGrid && paylines && result.line_wins.length > 0 && (
            <svg
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {result.line_wins.map((w, wi) => {
                const line = paylines[w.line];
                if (!line) return null;
                const pts = line
                  .map((row, reel) => {
                    const x = ((reel + 0.5) / reelsCount) * 100;
                    const y = ((row + 0.5) / rowsCount) * 100;
                    return `${x.toFixed(2)},${y.toFixed(2)}`;
                  })
                  .join(' ');
                return (
                  <polyline
                    key={wi}
                    points={pts}
                    fill="none"
                    stroke={skin?.colors.primary ?? '#F5C542'}
                    strokeWidth={0.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.9}
                    pathLength={1}
                    strokeDasharray={1}
                    style={{
                      filter: `drop-shadow(0 0 3px ${skin?.colors.primary ?? '#F5C542'})`,
                      animation: `casino-payline-draw 0.7s ${wi * 0.12}s ease-out both`,
                    }}
                  />
                );
              })}
            </svg>
          )}
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${reelsCount}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: reelsCount }, (_, i) => (
              <div
                key={i}
                ref={(el) => {
                  bezelEls.current[i] = el;
                }}
                className={`casino-bezel relative overflow-hidden rounded-lg border border-zinc-600/80 bg-gradient-to-b shadow-[inset_0_0_20px_rgba(0,0,0,0.7)] ${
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
                {Array.from({ length: poolSize }, (_, s) => {
                  const row = s - REEL_BUF;
                  const inWindow = row >= 0 && row < rowsCount;
                  const isWin =
                    inWindow && phase === 'done' && !!result && winCells.has(`${i}:${row}`);
                  return (
                    <ReelCellView
                      key={s}
                      sym={cellSyms[i]?.[s] ?? '?'}
                      reel={i}
                      slot={s}
                      isWin={isWin}
                      pop={squash && inWindow}
                      wild={wild}
                      scatter={scatter}
                      accent={skin?.colors.primary ?? '#64748B'}
                      accentSoft={skin?.colors.primarySoft ?? 'rgba(245,197,66,0.35)'}
                      cellRef={getCellRef(i, s)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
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

        {/* Deck de control del gabinete: la máquina lleva sus propios
            botones (spin/bet/auto) integrados — no controles externos. */}
        {deck}
      </div>

      {/* Banner de gran premio: multiplicador grande con entrada spring
          + barrido de luz (celebration rig — tiers del research P2 §15). */}
      {showWinBanner && result && (
        <div
          className={`casino-win-banner pointer-events-none relative z-30 -mt-2 mb-1 flex justify-center ${
            doneTier === 'mega'
              ? 'casino-win-banner-mega'
              : doneTier === 'epic'
                ? 'casino-win-banner-epic'
                : ''
          }`}
        >
          <span
            className={`relative overflow-hidden rounded-2xl border-2 px-8 py-3 font-black tracking-widest tabular ${
              doneTier === 'mega'
                ? 'border-fuchsia-200 bg-gradient-to-b from-fuchsia-300 via-purple-400 to-indigo-600 px-10 py-4 text-4xl text-white shadow-[0_0_70px_rgba(217,70,239,0.8)]'
                : doneTier === 'epic'
                  ? 'border-violet-200 bg-gradient-to-b from-violet-300 via-purple-400 to-fuchsia-600 px-9 py-3 text-4xl text-white shadow-[0_0_60px_rgba(168,85,247,0.75)]'
                  : (result.jackpot_win ?? 0) > 0
                    ? 'border-yellow-200 bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 text-3xl text-black shadow-[0_0_60px_rgba(250,204,21,0.8)]'
                    : 'border-amber-300 bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-600 text-3xl text-black shadow-[0_0_45px_rgba(245,197,66,0.6)]'
            }`}
          >
            {doneTier === 'jackpot'
              ? '★ ¡JACKPOT! ★'
              : doneTier === 'mega'
                ? '★ ¡MEGA WIN! ★'
                : doneTier === 'epic'
                  ? '¡GRAN PREMIO!'
                  : `¡PREMIO ×${doneRatio.toFixed(1).replace('.', ',')}!`}
          </span>
        </div>
      )}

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
