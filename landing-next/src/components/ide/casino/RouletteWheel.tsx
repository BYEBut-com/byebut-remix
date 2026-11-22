'use client';

/**
 * RouletteWheel — rueda de ruleta europea REAL en SVG puro.
 *
 * - 37 casilleros en el ORDEN oficial europeo (0,32,15,...,26).
 * - Cada pocket: segmento rojo/negro/dorado(0) + número en el rim.
 * - La rueda gira con ease-out y la bolilla orbita en el track externo
 *   decreciendo de radio hasta caer en el pocket destino (bajo el marcador).
 * - `spinning=false` → reposo con bolilla en el último pocket.
 *
 * Matemática: el ángulo del pocket i es `i/37*360`. Para que el pocket
 * caiga bajo el marcador (arriba, -90°), la rueda rota
 * `targetRot = -(i/37)*360 + extraGiros*360` (sentido horario visual).
 */

import { useEffect, useRef } from 'react';

export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1,
  20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const pocketColor = (n: number) => (n === 0 ? '#0d9488' : RED.has(n) ? '#dc2626' : '#18181b');
const pocketText = (n: number) => (n === 0 ? '#ccfbf1' : RED.has(n) ? '#fecaca' : '#e4e4e7');

const SIZE = 320;
const C = SIZE / 2;
const R_OUT = 150; // borde exterior del paño
const R_POCKET = 118; // radio medio de los pockets
const R_NUM = 136; // radio de los números
const R_BALL_TRACK = 143; // radio del track de la bolilla
const R_BALL_DROP = 122; // radio final (dentro del pocket)

interface Props {
  /** Pocket 0-36 que debe quedar bajo el marcador al terminar. */
  pocket: number;
  /** true mientras corre la animación de giro. */
  spinning: boolean;
  /** Duración del giro en ms (default 1900). */
  durationMs?: number;
  /** Giri extra completos antes de frenar (default 4). */
  extraTurns?: number;
}

export function RouletteWheel({ pocket, spinning, durationMs = 1900, extraTurns = 4 }: Props) {
  const wheelRef = useRef<SVGGElement>(null);
  const ballRef = useRef<SVGGElement>(null);
  const rafRef = useRef(0);
  const posRef = useRef({ rot: 0, ballR: R_BALL_TRACK, ballA: 0 });

  // Ángulo base del pocket destino en la rueda (grados, 0 = arriba).
  const pocketIndex = WHEEL_ORDER.indexOf(pocket);
  const pocketFrac = (pocketIndex < 0 ? 0 : pocketIndex) / 37;

  useEffect(() => {
    if (!spinning) return;
    const t0 = performance.now();
    // Rotación total: extraTurns vueltas + fracción para alinear el pocket.
    const targetRot = -(pocketFrac * 360) + extraTurns * 360;
    const startRot = posRef.current.rot;
    // La bolilla orbita en sentido contrario a la rueda y termina
    // EXACTAMENTE arriba (-90° = bajo el marcador, sobre el pocket).
    const ballStartA = posRef.current.ballA;
    const endBase = -90;
    const frac = ((ballStartA - endBase) % 360 + 360) % 360;
    const totalDeg = 360 * (extraTurns + 1) + frac;
    const ballEndA = ballStartA - totalDeg;
    const ballStartR = R_BALL_TRACK;
    const ballEndR = R_BALL_DROP;

    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / durationMs);
      // ease-out cúbico: arranca rápido, frena como bola real.
      const e = 1 - Math.pow(1 - t, 3);
      const rot = startRot + (targetRot - startRot) * e;
      // Bolilla: radio decrece sobre todo el trayecto; el último 25%
      // del tiempo hace la caída final al pocket.
      const dropT = Math.max(0, (t - 0.72) / 0.28);
      const ballR = ballStartR + (ballEndR - ballStartR) * dropT * dropT;
      const ballA = ballStartA + (ballEndA - ballStartA) * e;

      posRef.current = { rot, ballR, ballA };
      if (wheelRef.current) {
        wheelRef.current.setAttribute('transform', `rotate(${rot} ${C} ${C})`);
      }
      if (ballRef.current) {
        const rad = (ballA * Math.PI) / 180;
        const x = C + Math.cos(rad) * ballR;
        const y = C + Math.sin(rad) * ballR;
        ballRef.current.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      }
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [spinning, pocketFrac, durationMs, extraTurns]);

  // Reposo: rueda quieta con el pocket bajo el marcador y la bolilla
  // apoyada en el casillero (misma posición visual que el fin del spin).
  useEffect(() => {
    if (spinning) return;
    const restRot = -pocketFrac * 360;
    posRef.current = { rot: restRot, ballR: R_BALL_DROP, ballA: -90 };
    wheelRef.current?.setAttribute('transform', `rotate(${restRot} ${C} ${C})`);
    ballRef.current?.setAttribute(
      'transform',
      `translate(${C} ${(C - R_BALL_DROP).toFixed(1)})`
    );
  }, [spinning, pocketFrac]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  // Segmentos + números (37 pockets).
  const seg = 360 / 37;
  const pockets = WHEEL_ORDER.map((n, i) => {
    const a0 = i * seg - 90 - seg / 2; // centrado en el segmento
    const a1 = a0 + seg;
    const r = (a: number) => {
      const rad = (a * Math.PI) / 180;
      return { x: C + Math.cos(rad) * R_POCKET, y: C + Math.sin(rad) * R_POCKET };
    };
    const p0 = r(a0);
    const p1 = r(a1);
    const large = seg > 180 ? 1 : 0;
    const midA = (a0 + a1) / 2;
    const numRad = (midA * Math.PI) / 180;
    const nx = C + Math.cos(numRad) * R_NUM;
    const ny = C + Math.sin(numRad) * R_NUM;
    return { n, d: `M ${C} ${C} L ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A ${R_POCKET} ${R_POCKET} 0 ${large} 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Z`, nx, ny, midA };
  });

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="h-full w-full drop-shadow-[0_10px_30px_rgba(0,0,0,0.6)]"
      role="img"
      aria-label="Rueda de ruleta"
    >
      {/* carcasa exterior */}
      <circle cx={C} cy={C} r={R_OUT + 14} fill="#1c1917" />
      <circle
        cx={C}
        cy={C}
        r={R_OUT + 14}
        fill="none"
        stroke="#8a6508"
        strokeWidth="3"
      />
      <circle
        cx={C}
        cy={C}
        r={R_OUT + 6}
        fill="none"
        stroke="#F5C542"
        strokeWidth="1.5"
        opacity="0.5"
      />

      {/* ══ RUEDA (rota) ══ */}
      <g ref={wheelRef}>
        {pockets.map((p) => (
          <path key={p.n} d={p.d} fill={pocketColor(p.n)} stroke="#0c0a09" strokeWidth="0.8" />
        ))}
        {/* números en el rim — contra-rotados para leerse derechos */}
        {pockets.map((p) => (
          <text
            key={`n${p.n}`}
            x={p.nx}
            y={p.ny}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="11"
            fontWeight="800"
            fill={pocketText(p.n)}
            transform={`rotate(${p.midA + 90} ${p.nx} ${p.ny})`}
            style={{ fontFamily: 'ui-monospace, monospace' }}
          >
            {p.n}
          </text>
        ))}
        {/* cono central + cruz */}
        <circle cx={C} cy={C} r={46} fill="#292524" stroke="#F5C542" strokeWidth="2" />
        <circle cx={C} cy={C} r={38} fill="none" stroke="#F5C542" strokeWidth="1" opacity="0.4" />
        <path
          d={`M ${C - 14} ${C} H ${C + 14} M ${C} ${C - 14} V ${C + 14}`}
          stroke="#F5C542"
          strokeWidth="2"
          opacity="0.7"
        />
      </g>

      {/* track de la bolilla (estático) */}
      <circle
        cx={C}
        cy={C}
        r={R_BALL_TRACK}
        fill="none"
        stroke="#a8a29e"
        strokeWidth="2"
        opacity="0.35"
      />

      {/* ══ BOLILLA (órbita independiente) ══ */}
      <g ref={ballRef} transform={`translate(${C} ${C - R_BALL_DROP})`}>
        <circle r="7" fill="#f5f5f4" stroke="#a8a29e" strokeWidth="1" />
        <circle r="3" fill="#d6d3d1" />
      </g>

      {/* marcador superior fijo */}
      <g>
        <path
          d={`M ${C - 7} ${R_OUT + 2} L ${C} ${R_OUT - 14} L ${C + 7} ${R_OUT + 2} Z`}
          fill="#F5C542"
          stroke="#78350f"
          strokeWidth="1"
        />
      </g>
    </svg>
  );
}
