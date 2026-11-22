'use client';

/**
 * PlinkoGame — la bola cae por 12 filas de pegs y aterriza en uno de
 * 13 slots multiplicadores.
 *
 * La animación reproduce el `path[]` REAL del engine: en cada fila la
 * bola viaja del waypoint k-1 al k interpolando x según las decisiones
 * izq/der acumuladas — el slot final queda pixel-perfect sobre el
 * casillero ganador. Los pegs de la fila recién superada flashean en
 * onda y la bola deja estela. Cada bounce suena `pegTick`; el aterrizaje
 * dispara `ballLand` + el tier de premio correspondiente.
 *
 * Tablas de multiplicadores espejo del engine Rust (display-only —
 * el resultado autoritativo siempre viene del server).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { casinoAudio } from '@/lib/casinoAudio';
import type { CasinoSkin } from './skins';

export interface PlinkoSpinResult {
  rows: number;
  slots: number;
  risk: 'low' | 'medium' | 'high';
  path: boolean[];
  slot: number;
  multiplier_centimult: number;
  bet: number;
  win: number;
}

// Espejo de `multiplier_table` en rust .../games/plinko.rs (centi-mult).
const TABLES: Record<PlinkoSpinResult['risk'], number[]> = {
  low: [1284, 535, 267, 160, 107, 75, 53, 75, 107, 160, 267, 535, 1284],
  medium: [2141, 803, 357, 178, 107, 62, 45, 62, 107, 178, 357, 803, 2141],
  high: [3167, 1140, 443, 190, 95, 57, 38, 57, 95, 190, 443, 1140, 3167],
};

interface Props {
  result: PlinkoSpinResult | null;
  animKey: number;
  risk: PlinkoSpinResult['risk'];
  skin: CasinoSkin;
  onAnimatingChange?: (v: boolean) => void;
}

const ROWS = 12;
const SLOTS = 13;
const STEP_MS = 80;

export function PlinkoGame({ result, animKey, risk, skin, onAnimatingChange }: Props) {
  const [step, setStep] = useState(-1); // -1 idle · 0..12 waypoints · 12 = aterrizó
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const table = useMemo(() => TABLES[risk] ?? TABLES.medium, [risk]);

  const W = 380;
  const H = 400;
  const topY = 30;
  const botY = 336;
  const rowH = (botY - topY) / (ROWS + 1);
  const slotW = W / SLOTS;

  // Waypoints del ball: x(k) = centro + (rights(k) - k/2)·slotW —
  // el slot final cae EXACTO sobre el centro del casillero ganador.
  const waypoints = useMemo(() => {
    if (!result) return [];
    const pts: { x: number; y: number }[] = [];
    let rights = 0;
    for (let k = 0; k <= ROWS; k++) {
      if (k > 0 && result.path[k - 1]) rights += 1;
      pts.push({
        x: W / 2 + (rights - k / 2) * slotW,
        y: topY + rowH * k,
      });
    }
    return pts;
  }, [result, slotW]);

  useEffect(() => {
    if (!result || animKey === 0) {
      setStep(-1);
      return;
    }
    setStep(0);
    onAnimatingChange?.(true);
    casinoAudio.spin();
    let i = 0;
    const tick = () => {
      i += 1;
      casinoAudio.pegTick();
      setStep(i);
      if (i < ROWS) {
        timer.current = setTimeout(tick, STEP_MS);
      } else {
        timer.current = setTimeout(() => {
          onAnimatingChange?.(false);
          casinoAudio.ballLand();
          if (result.win >= result.bet && result.win > 0) {
            casinoAudio.winTier(result.win / Math.max(1, result.bet));
          }
        }, 300);
      }
    };
    timer.current = setTimeout(tick, STEP_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      onAnimatingChange?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animKey]);

  // Posición actual: interpola entre waypoint[step-1] y waypoint[step].
  // step=-1 idle (escondida), step=ROWS+ → reposo en el slot.
  const ballPos = useMemo(() => {
    if (!result || waypoints.length === 0 || step < 0) return null;
    const k = Math.min(step, ROWS);
    const a = waypoints[Math.max(0, k - 1)];
    const b = waypoints[k];
    const frac = step >= ROWS ? 1 : 0.999; // durante el trayecto casi llega
    const x = a.x + (b.x - a.x) * frac;
    const y = a.y + (b.y - a.y) * frac;
    // Rebote sutil: arco parabólico entre waypoints.
    const arc = Math.sin(frac * Math.PI) * 6;
    return { x, y: y - arc, landed: step >= ROWS };
  }, [result, waypoints, step]);

  // Estela real: últimos waypoints visitados (step-1, step-2, ...).
  const trailDots = useMemo(() => {
    if (step < 1) return [];
    const dots: { x: number; y: number; o: number }[] = [];
    for (let d = 1; d <= 8 && step - d >= 0; d++) {
      const p = waypoints[Math.min(step - d, ROWS)];
      if (p) dots.push({ x: p.x, y: p.y, o: 0.35 - d * 0.04 });
    }
    return dots;
  }, [step, waypoints]);

  const landedSlot = result && step >= ROWS ? result.slot : null;
  // Fila de pegs que acaba de ser superada (para el flash en onda).
  const hitRow = step >= 1 && step <= ROWS ? step - 1 : -1;

  return (
    <div className="relative mx-auto w-full max-w-md">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {/* Estela de la bola */}
        {trailDots.map((p, i) => (
          <circle
            key={`t${i}-${step}`}
            cx={p.x}
            cy={p.y}
            r={7 - i * 0.6}
            fill={skin.colors.primary}
            opacity={Math.max(0.05, p.o)}
          />
        ))}
        {/* Pegs triangulares */}
        {Array.from({ length: ROWS }, (_, r) =>
          Array.from({ length: r + 1 }, (_, c) => {
            const y = topY + rowH * (r + 1);
            const xs = W / 2 + (c - r / 2) * ((W * 0.72) / ROWS);
            const hit = r === hitRow;
            return (
              <circle
                key={`${r}-${c}`}
                cx={xs}
                cy={y}
                r={hit ? 5.5 : 3.4}
                fill={hit ? '#ffffff' : skin.colors.primary}
                opacity={hit ? 1 : 0.75}
                className={hit ? 'casino-peg-hit' : undefined}
                style={
                  hit
                    ? { animationDelay: `${c * 28}ms` }
                    : { filter: `drop-shadow(0 0 3px ${skin.colors.primary}66)` }
                }
              />
            );
          })
        )}
        {/* Slots base */}
        {Array.from({ length: SLOTS }, (_, s) => {
          const isHit = landedSlot === s;
          const cm = table[s];
          // Jerarquía de color: extremos (alto riesgo) cálidos, centro frío.
          const edge = Math.abs(s - (SLOTS - 1) / 2);
          const edgeColor = edge >= 5 ? '#fb923c' : edge >= 3 ? '#facc15' : '#a1a1aa';
          const idleFill =
            edge >= 5
              ? 'rgba(251,146,60,0.10)'
              : edge >= 3
                ? 'rgba(250,204,21,0.07)'
                : 'rgba(39,39,42,0.9)';
          return (
            <g key={s} className={isHit ? 'casino-slot-land' : undefined}>
              <rect
                x={s * slotW + 2}
                y={botY + 10}
                width={slotW - 4}
                height={38}
                rx={9}
                fill={isHit ? `${skin.colors.primary}40` : idleFill}
                stroke={isHit ? skin.colors.primary : edge >= 3 ? `${edgeColor}88` : '#52525b'}
                strokeWidth={isHit ? 2.2 : edge >= 5 ? 1.4 : 1}
                style={
                  isHit
                    ? { filter: `drop-shadow(0 0 12px ${skin.colors.primary})` }
                    : edge >= 5
                      ? { filter: `drop-shadow(0 0 4px ${edgeColor}44)` }
                      : undefined
                }
              />
              <text
                x={s * slotW + slotW / 2}
                y={botY + 27}
                textAnchor="middle"
                fontSize={cm >= 1000 ? 9 : 10}
                fontWeight={800}
                fill={isHit ? '#ffffff' : edgeColor}
                fontFamily="ui-monospace, monospace"
                style={isHit ? { textShadow: `0 0 8px ${skin.colors.primary}` } : undefined}
              >
                {(cm / 100).toFixed(cm >= 1000 ? 0 : 1)}×
              </text>
            </g>
          );
        })}
        {/* Ball */}
        {ballPos && (
          <circle
            cx={ballPos.x}
            cy={ballPos.y}
            r={ballPos.landed ? 9 : 8}
            fill="#fff"
            style={{
              filter: `drop-shadow(0 0 ${ballPos.landed ? 16 : 9}px ${skin.colors.primary})`,
              transition: 'r 0.2s',
            }}
          />
        )}
      </svg>

      {/* Leyenda de riesgo + resultado */}
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="font-bold uppercase tracking-widest text-zinc-400">
          Riesgo: <span style={{ color: skin.colors.primary }}>{risk}</span>
        </span>
        {result && step >= ROWS && (
          <span
            className={`font-mono font-black tabular ${
              result.win >= result.bet ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            slot {result.slot} · {(result.multiplier_centimult / 100).toFixed(2)}× ·{' '}
            {result.win >= result.bet ? '+' : ''}
            {result.win - result.bet}
          </span>
        )}
        {!result && <span className="text-zinc-600">la bola cae al girar…</span>}
      </div>
    </div>
  );
}
