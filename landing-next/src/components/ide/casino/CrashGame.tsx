'use client';

/**
 * CrashGame — visualización animada del crash (estilo Bustabit/Aviator).
 *
 * La curva es visual: el resultado (crash_point + outcome) ya viene
 * decidido del engine determinista — acá solo se "replica" la subida.
 * Multiplicador en centi-x del engine (200 = 2.00x).
 */

import { useEffect, useRef, useState } from 'react';
import { casinoAudio } from '@/lib/casinoAudio';
import { ParticleBurst } from './ParticleBurst';
import { reducedMotion, useCountUp } from './gameFeel';

export interface CrashOutcome {
  result: 'cashed_out' | 'busted';
  cashout?: number;
  win?: number;
  crash_point?: number;
}

export interface CrashSpinResult {
  crash_point: number; // centi-multiplicador (ej. 740 = 7.40x)
  outcome: CrashOutcome;
  bet: number;
}

interface Props {
  result: CrashSpinResult | null;
  animKey: number;
  onAnimatingChange?: (b: boolean) => void;
  /** Historial de crash_points (centi-x) del juego — se muestra como
   *  tira color-coded estilo Bustabit: rojo <2x, ámbar 2-10x, verde >10x. */
  history?: number[];
}

const W = 600;
const H = 220;
const PAD = 24;
const ANIM_MS = 2600;
const DISPLAY_CAP = 25; // la curva se dibuja hasta 25x aunque el crash sea mayor

const fmtMult = (centis: number) => (centis / 100).toFixed(2) + 'x';

function multAt(t: number, peak: number): number {
  // Curva tipo crash real: crecimiento cada vez más empinado.
  return 1 + (peak - 1) * Math.pow(t, 2.4);
}

function pointAt(t: number, peak: number) {
  const m = multAt(t, peak);
  const x = PAD + t * (W - 2 * PAD);
  const y = H - PAD - ((m - 1) / (DISPLAY_CAP - 1)) * (H - 2 * PAD);
  return { x, y, m };
}

export function CrashGame({ result, animKey, onAnimatingChange, history }: Props) {
  const [progress, setProgress] = useState(0); // 0..1
  const [head, setHead] = useState({ x: PAD, y: H - PAD });
  const [liveMult, setLiveMult] = useState(1);
  const [phase, setPhase] = useState<'idle' | 'flying' | 'done'>('idle');
  const [burst, setBurst] = useState(0);
  const rafRef = useRef<number>(0);
  const tokenRef = useRef(0);

  // Win presentation: el premio del cashout "cuenta" ~900ms.
  const winShown = useCountUp(
    result?.outcome.result === 'cashed_out' ? (result.outcome.win ?? 0) : 0,
    { duration: 900, delay: 300 }
  );

  useEffect(() => {
    if (!result || animKey === 0) return;
    const token = ++tokenRef.current;
    const alive = () => token === tokenRef.current;
    const peak = Math.min(
      (Number.isFinite(result.crash_point) ? result.crash_point : 100) / 100,
      DISPLAY_CAP
    );
    const animMs = reducedMotion() ? 900 : ANIM_MS;
    const t0 = performance.now();
    setPhase('flying');
    onAnimatingChange?.(true);

    // Slow-mo pre-bust (P1 research §10): si el crash es alto (>10x),
    // los últimos ~300ms de animación corren a 0.5× — el remate se siente
    // más peligroso. Se acumula "tiempo simulado" para estirar la cola
    // en wall-clock sin tocar la curva.
    const slowMo =
      !reducedMotion() &&
      (Number.isFinite(result.crash_point) ? result.crash_point : 100) / 100 > 10;
    const SLOWMO_WINDOW_MS = 300;
    const SLOWMO_RATE = 0.5;
    let simMs = 0;
    let lastTs = t0;

    const tick = (now: number) => {
      if (!alive()) return;
      const dt = now - lastTs;
      lastTs = now;
      const remaining = animMs - simMs;
      const rate = slowMo && remaining <= SLOWMO_WINDOW_MS ? SLOWMO_RATE : 1;
      simMs = Math.min(animMs, simMs + dt * rate);
      const t = simMs / animMs;
      // ease-out suave para que no se sienta lineal
      const te = 1 - Math.pow(1 - t, 1.6);
      setProgress(te);
      const p = pointAt(te, peak);
      setHead({ x: p.x, y: p.y });
      setLiveMult(p.m);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        // Desenlace al final de la animación: sonido + celebración.
        casinoAudio.crashRiserStop();
        if (result.outcome.result === 'cashed_out') {
          casinoAudio.cashout();
          setBurst((b) => b + 1);
        } else {
          casinoAudio.crashBust();
        }
        setPhase('done');
        onAnimatingChange?.(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, animKey]);

  if (!result) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-sm text-zinc-600">
        Hacé una apuesta y lanzá el cohete
      </div>
    );
  }

  // crash_point puede venir undefined en respuestas degradadas — sin
  // guard, pointAt() produce NaN y el SVG escupe transform="...NaN".
  const crashCp = Number.isFinite(result.crash_point) ? result.crash_point : 100;
  const peakDisplay = Math.min(crashCp / 100, DISPLAY_CAP);
  const cashoutMult =
    result.outcome.result === 'cashed_out' ? (result.outcome.cashout ?? 0) / 100 : null;
  const cashoutY =
    cashoutMult != null && cashoutMult <= DISPLAY_CAP
      ? H - PAD - ((cashoutMult - 1) / (DISPLAY_CAP - 1)) * (H - 2 * PAD)
      : null;

  // Path de la curva completa (se revela con strokeDashoffset).
  const pathD = (() => {
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const p = pointAt(t, peakDisplay);
      pts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return pts.join(' ');
  })();

  const busted = result.outcome.result === 'busted';
  const bustImpact = phase === 'done' && busted;

  return (
    <div
      className={`relative rounded-xl border border-zinc-700/80 bg-gradient-to-b from-zinc-900 to-zinc-950 p-3 shadow-[inset_0_1px_0_rgba(245,197,66,0.15)] ${
        bustImpact ? 'casino-shake-hard' : ''
      }`}
    >
      {/* Flash rojo de bust: un solo golpe visual al explotar */}
      {bustImpact && (
        <div className="casino-bust-flash pointer-events-none absolute inset-0 z-10 rounded-xl bg-red-500/25" />
      )}
      {burst > 0 && <ParticleBurst burst={burst} kind="coins" intensity={0.8} originY={0.4} />}
      {/* Historial color-coded: últimos crashes, más viejo → más nuevo.
          Rangos estilo Bustabit: rojo <2x, ámbar 2-10x, verde >10x. */}
      {history && history.length > 0 && (
        <div className="mb-2 flex items-center gap-1.5 px-1">
          <span className="text-[9px] font-bold uppercase tracking-[0.25em] text-zinc-600">
            ultimos
          </span>
          {/* history llega newest-first desde CasinoPanel: slice agarra
              los 14 más recientes y reverse los ordena viejo→nuevo. */}
          {[...history]
            .slice(0, 14)
            .reverse()
            .map((cp, i, arr) => {
              const mult = cp / 100;
              const cls =
                mult < 2
                  ? 'bg-red-500/80 text-red-50'
                  : mult < 10
                    ? 'bg-amber-400/80 text-amber-950'
                    : 'bg-emerald-400/80 text-emerald-950';
              return (
                <span
                  key={`${cp}-${i}`}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${cls} ${i === arr.length - 1 ? 'ring-1 ring-white/60' : ''}`}
                  title={`${mult.toFixed(2)}x`}
                >
                  {mult.toFixed(1)}x
                </span>
              );
            })}
        </div>
      )}

      {/* Multiplicador gigante */}
      <div className="mb-1 flex items-end justify-between px-2">
        <div
          className={`font-mono text-4xl font-black tabular-nums transition-colors ${
            phase === 'done' ? (busted ? 'text-red-400' : 'text-emerald-400') : 'text-amber-300'
          }`}
        >
          {phase === 'done' ? fmtMult(crashCp) : liveMult.toFixed(2) + 'x'}
        </div>
        <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">
          {phase === 'done' ? (busted ? 'Busted' : 'Retirado') : 'volando…'}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {/* grid de fondo */}
        {[0.5, 1, 2, 5, 10, 20].map((m) => {
          const y = H - PAD - ((m - 1) / (DISPLAY_CAP - 1)) * (H - 2 * PAD);
          if (y < PAD) return null;
          return (
            <g key={m}>
              <line x1={PAD} x2={W - PAD} y1={y} y2={y} stroke="#27272a" strokeWidth="1" />
              <text x={PAD - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#52525b">
                {m}x
              </text>
            </g>
          );
        })}

        {/* marcador de cashout */}
        {cashoutY != null && (
          <g>
            <line
              x1={PAD}
              x2={W - PAD}
              y1={cashoutY}
              y2={cashoutY}
              stroke="#34D399"
              strokeWidth="1.5"
              strokeDasharray="6 5"
            />
            <text
              x={W - PAD - 4}
              y={cashoutY - 5}
              textAnchor="end"
              fontSize="11"
              fill="#34D399"
              fontWeight="700"
            >
              cashout {fmtMult(cashoutMult! * 100)}
            </text>
          </g>
        )}

        {/* curva */}
        <path
          d={pathD}
          fill="none"
          stroke={busted ? '#F87171' : '#34D399'}
          strokeWidth="3"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset={phase === 'idle' ? 100 : 100 - progress * 100}
          style={{ transition: 'stroke-dashoffset 60ms linear' }}
        />

        {/* cabeza del cohete: SVG con llama animada + estela */}
        {phase !== 'idle' && (
          <g transform={`translate(${head.x} ${head.y}) rotate(-38)`}>
            {/* estela */}
            <path
              d="M -3 8 L 0 26 L 3 8 Z"
              fill={busted ? '#F87171' : '#F5C542'}
              opacity="0.55"
            >
              <animate
                attributeName="opacity"
                values="0.3;0.7;0.3"
                dur="0.28s"
                repeatCount="indefinite"
              />
            </path>
            {/* cuerpo */}
            <path
              d="M 0 -14 Q 9 -5 7 7 L -7 7 Q -9 -5 0 -14 Z"
              fill={busted ? '#F87171' : '#F5C542'}
              stroke="#0c0c0e"
              strokeWidth="1"
            />
            {/* cabina */}
            <circle cx="0" cy="-4" r="3" fill="#0c0c0e" />
            <circle cx="0" cy="-4" r="1.6" fill="#7dd3fc" />
            {/* aletas */}
            <path d="M -7 4 L -13 12 L -6 10 Z M 7 4 L 13 12 L 6 10 Z" fill={busted ? '#b91c1c' : '#b45309'} />
            {/* halo de propulsión */}
            <circle r="16" fill={busted ? '#F87171' : '#F5C542'} opacity="0.14">
              <animate attributeName="r" values="12;20;12" dur="0.7s" repeatCount="indefinite" />
            </circle>
          </g>
        )}
      </svg>

      {/* Resultado final */}
      {phase === 'done' && (
        <div className="mt-2 flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-sm">
          {result.outcome.result === 'cashed_out' ? (
            <>
              <span className="text-emerald-400 font-semibold">
                ✓ Retirado a {fmtMult(result.outcome.cashout ?? 0)}
              </span>
              <span className="font-bold text-emerald-300 tabular-nums">
                +{Math.round(winShown)}
              </span>
            </>
          ) : (
            <>
              <span className="text-red-400 font-semibold">
                ✗ Crash en {fmtMult(crashCp)}
              </span>
              <span className="text-zinc-500">perdiste {result.bet}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
