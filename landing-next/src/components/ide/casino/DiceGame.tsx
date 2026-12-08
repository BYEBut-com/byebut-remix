'use client';

/**
 * DiceGame — visualización del dado Under/Over (estilo Stake/Dice).
 *
 * El resultado ya viene decidido del engine determinista — acá solo se
 * anima el número que "cae" y se celebra el win. Roll 0-9999.
 */

import { useEffect, useRef, useState } from 'react';
import { casinoAudio } from '@/lib/casinoAudio';
import { ParticleBurst } from './ParticleBurst';
import { PACING, reducedMotion, useCountUp } from './gameFeel';

export interface DiceSpinResult {
  roll: number;
  target: number;
  kind: 'under' | 'over';
  valid: boolean;
  win: number;
  bet: number;
}

interface Props {
  result: DiceSpinResult | null;
  animKey: number;
  /** true mientras corre la coreografía (cierra apuestas en el padre). */
  onAnimatingChange?: (animating: boolean) => void;
}

const ROLL_MS = 1400;

export function DiceGame({ result, animKey, onAnimatingChange }: Props) {
  const [display, setDisplay] = useState<number | null>(null);
  const [phase, setPhase] = useState<'idle' | 'aiming' | 'rolling' | 'done'>('idle');
  const [burst, setBurst] = useState(0);
  const rafRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tokenRef = useRef(0);
  const animatingRef = useRef(false);

  // Win presentation: el premio "cuenta" ~900ms al revelarse.
  const winShown = useCountUp(phase === 'done' && result ? result.win : 0, {
    duration: 900,
    delay: 250,
  });

  const setAnimating = (v: boolean) => {
    if (animatingRef.current === v) return;
    animatingRef.current = v;
    onAnimatingChange?.(v);
  };

  useEffect(() => {
    if (!result || animKey === 0) return;
    const token = ++tokenRef.current;
    const alive = () => token === tokenRef.current;
    const rollMs = reducedMotion() ? 600 : ROLL_MS;
    const aimMs = reducedMotion() ? 120 : PACING.diceAimMs;
    setDisplay(null);
    setPhase('aiming');
    setAnimating(true);
    casinoAudio.resume();
    casinoAudio.aim();

    timerRef.current = setTimeout(() => {
      if (!alive()) return;
      setPhase('rolling');
      casinoAudio.spin();
      const t0 = performance.now();

      const tick = (now: number) => {
        if (!alive()) return;
        const t = Math.min(1, (now - t0) / rollMs);
        // números pseudo-aleatorios que desaceleran hacia el final
        if (t < 0.85) {
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          setDisplay(Math.floor(Math.random() * 10000));
          rafRef.current = requestAnimationFrame(tick);
        } else {
          const ease = 1 - Math.pow(1 - (t - 0.85) / 0.15, 2);
          setDisplay(
            Math.round(
              result.roll * ease +
                (result.roll - result.roll * ease) * 0 +
                // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
                (Math.random() * 40 - 20) * (1 - ease)
            )
          );
          if (t < 1) {
            rafRef.current = requestAnimationFrame(tick);
          } else {
            setDisplay(result.roll);
            setPhase('done');
            setAnimating(false);
            const won = result.valid && result.win > result.bet;
            if (won) {
              casinoAudio.winSmall();
              if (result.win >= result.bet * 5) casinoAudio.winBig();
              setBurst((b) => b + 1);
            }
          }
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    }, aimMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      cancelAnimationFrame(rafRef.current);
      setAnimating(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, animKey]);

  if (!result) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-sm text-zinc-600">
        Elegí under/over y lanzá el dado
      </div>
    );
  }

  const threshold = result.kind === 'under' ? result.target * 100 : (100 - result.target) * 100;
  const won = phase === 'done' && result.valid && result.win > result.bet;
  const lost = phase === 'done' && (!result.valid || result.win <= result.bet);

  return (
    <div
      className={`relative rounded-xl border border-zinc-700/80 bg-gradient-to-b from-zinc-900 to-zinc-950 p-4 ${
        phase === 'aiming' ? 'casino-aim-pulse' : ''
      }`}
    >
      {burst > 0 && <ParticleBurst burst={burst} kind="coins" intensity={0.7} originY={0.4} />}

      {/* Display LCD estilo máquina: bezel oscuro, dígitos brillantes,
          scanlines sutiles y pop al revelar el resultado. */}
      <div className="flex flex-col items-center gap-2 py-4">
        <div
          className="relative w-full max-w-xs overflow-hidden rounded-xl border border-zinc-700 bg-black/85 px-6 py-4 text-center shadow-[inset_0_3px_20px_rgba(0,0,0,0.95),inset_0_0_40px_rgba(16,185,129,0.06),0_0_30px_rgba(52,211,153,0.07)]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 3px)',
          }}
        >
          <div
            className={`font-mono text-5xl font-black tabular-nums transition-colors duration-300 sm:text-6xl ${
              phase === 'done'
                ? won
                  ? 'casino-cell-pop text-emerald-300 [text-shadow:0_0_24px_rgba(52,211,153,0.6)]'
                  : lost
                    ? 'text-red-400'
                    : 'casino-cell-pop text-amber-300 [text-shadow:0_0_24px_rgba(245,197,66,0.5)]'
                : 'text-amber-200 [text-shadow:0_0_18px_rgba(245,197,66,0.35)]'
            }`}
          >
            {display ?? '····'}
          </div>
        </div>
        <div className="text-[11px] font-bold uppercase tracking-[0.3em] text-zinc-500">
          {phase === 'aiming'
            ? 'apuntando…'
            : phase === 'rolling'
              ? 'girando…'
              : result.kind === 'under'
                ? `under ${result.target}`
                : `over ${result.target}`}
        </div>
      </div>

      {/* Barra 0-9999 con marcador del target */}
      <div className="relative h-2.5 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`absolute inset-y-0 ${result.kind === 'under' ? 'left-0 bg-emerald-500/40' : 'right-0 bg-red-500/40'}`}
          style={{
            width: `${result.kind === 'under' ? result.target : 100 - result.target}%`,
          }}
        />
        <div
          className="absolute top-0 h-full w-0.5 bg-amber-300"
          style={{ left: `${result.kind === 'under' ? result.target : 100 - result.target}%` }}
        />
        {phase === 'done' && (
          <div
            className={`absolute top-0 h-full w-1 ${won ? 'bg-emerald-300' : 'bg-red-400'}`}
            style={{ left: `calc(${(result.roll / 10000) * 100}% - 2px)` }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[9px] font-mono text-zinc-600">
        <span>0</span>
        <span className="text-amber-400/80">target {threshold}</span>
        <span>9999</span>
      </div>

      {phase === 'done' && (
        <p
          className={`mt-3 text-center font-mono text-lg font-black tabular ${
            won ? 'text-emerald-300' : lost ? 'text-zinc-500' : 'text-amber-300'
          }`}
        >
          {won
            ? `GANASTE ${Math.max(0, Math.round(winShown) - result.bet)} (total ${Math.round(winShown)})`
            : lost
              ? 'SIN PREMIO — ¡OTRA!'
              : `devuelve ${Math.round(winShown)}`}
        </p>
      )}
      {!result.valid && phase === 'done' && (
        <p className="mt-2 text-center text-xs text-red-400">
          Pick inválido (target fuera de 2-98)
        </p>
      )}
    </div>
  );
}
