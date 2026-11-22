'use client';

/**
 * GameEmblem — identidad visual contextual por tipo de juego.
 *
 * Cada juego del casino muestra un emblema SVG grande y tenue detrás
 * del contenido (watermark), distinto por tipo: rodillos, rueda,
 * cohete, dado, cartas. Cero assets — todo vector con el color del
 * skin activo. `pointer-events-none`, opacidad baja: decorativo puro.
 */

import type { CasinoSkin } from './skins';
import { SlotIcon } from './symbols';

interface Props {
  type: string;
  skin: CasinoSkin;
}

const SYMBOLS_BY_SKIN: Record<string, string[]> = {
  olympus: ['zeus', 'pegasus', 'wild_trident'],
  vegas: ['seven', 'bar', 'bell'],
  neon: ['neon_star', 'grid', 'bolt'],
  fruit: ['cherry', 'lemon', 'melon'],
  crypto: ['btc', 'eth', 'satoshi'],
};

function SlotsEmblem({ skin }: { skin: CasinoSkin }) {
  const syms = SYMBOLS_BY_SKIN[skin.id] ?? SYMBOLS_BY_SKIN.olympus;
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
      {syms.map((s, i) => (
        <g key={s} transform={`translate(${70 + i * 90} 100)`} opacity="0.9">
          <rect
            x="-34"
            y="-46"
            width="68"
            height="92"
            rx="10"
            fill="none"
            stroke={skin.colors.primary}
            strokeWidth="3"
            opacity="0.5"
          />
          <foreignObject x="-30" y="-42" width="60" height="84">
            <div className="flex h-full w-full items-center justify-center">
              <SlotIcon id={s} size={52} />
            </div>
          </foreignObject>
        </g>
      ))}
    </svg>
  );
}

function RouletteEmblem({ skin }: { skin: CasinoSkin }) {
  // Rueda estilizada: anillos + números cardinales.
  const nums = [0, 8, 16, 24, 32];
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
      <g transform="translate(160 100)">
        <circle r="86" fill="none" stroke={skin.colors.primary} strokeWidth="3" opacity="0.45" />
        <circle r="70" fill="none" stroke={skin.colors.primary} strokeWidth="1.5" opacity="0.3" />
        <circle r="30" fill="none" stroke={skin.colors.primary} strokeWidth="2" opacity="0.4" />
        {nums.map((n, i) => {
          const a = (i / nums.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <text
              key={n}
              x={Math.cos(a) * 78}
              y={Math.sin(a) * 78}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="15"
              fontWeight="800"
              fill={skin.colors.primary}
              opacity="0.55"
              fontFamily="ui-monospace, monospace"
            >
              {n}
            </text>
          );
        })}
      </g>
    </svg>
  );
}

function CrashEmblem({ skin }: { skin: CasinoSkin }) {
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
      <g transform="translate(60 100)">
        {/* curva de multiplicador ascendente */}
        <path
          d="M 0 70 Q 60 -10 200 -80"
          fill="none"
          stroke={skin.colors.primary}
          strokeWidth="4"
          opacity="0.5"
          strokeLinecap="round"
        />
        {/* cohete en la punta */}
        <g transform="translate(200 -80) rotate(-38)">
          <path
            d="M 0 -16 Q 10 -6 8 8 L -8 8 Q -10 -6 0 -16 Z"
            fill={skin.colors.primary}
            opacity="0.75"
          />
          <circle cx="0" cy="-4" r="3" fill="#0c0c0e" />
          <path
            d="M -8 8 L -14 18 L -6 14 Z M 8 8 L 14 18 L 6 14 Z"
            fill={skin.colors.primary}
            opacity="0.5"
          />
        </g>
        {/* marcas de multiplicador */}
        {[2, 5, 10].map((m, i) => (
          <text
            key={m}
            x={30 + i * 55}
            y={88}
            fontSize="11"
            fontWeight="700"
            fill={skin.colors.primary}
            opacity="0.45"
            fontFamily="ui-monospace, monospace"
          >
            {m}x
          </text>
        ))}
      </g>
    </svg>
  );
}

function DiceEmblem({ skin }: { skin: CasinoSkin }) {
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
      <g transform="translate(160 100)">
        {[-70, 0, 70].map((dx, i) => (
          <g key={i} transform={`translate(${dx} 0) rotate(${i * 14 - 14})`}>
            <rect
              x="-34"
              y="-34"
              width="68"
              height="68"
              rx="14"
              fill="none"
              stroke={skin.colors.primary}
              strokeWidth="3"
              opacity="0.55"
            />
            {/* pips */}
            {[
              [-14, -14],
              [14, -14],
              [-14, 14],
              [14, 14],
              [0, 0],
            ].map(([px, py], j) => (
              <circle
                key={j}
                cx={px}
                cy={py}
                r="6"
                fill={skin.colors.primary}
                opacity={j === 4 && i !== 1 ? 0 : 0.8}
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}

function BaccaratEmblem({ skin }: { skin: CasinoSkin }) {
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
      <g transform="translate(160 100)">
        <g transform="rotate(-12) translate(-34 0)">
          <rect
            x="-30"
            y="-44"
            width="60"
            height="88"
            rx="8"
            fill="none"
            stroke={skin.colors.primary}
            strokeWidth="3"
            opacity="0.6"
          />
          <text
            x="0"
            y="8"
            textAnchor="middle"
            fontSize="34"
            fontWeight="900"
            fill={skin.colors.primary}
            opacity="0.8"
            fontFamily="Georgia, serif"
          >
            A
          </text>
        </g>
        <g transform="rotate(12) translate(34 0)">
          <rect
            x="-30"
            y="-44"
            width="60"
            height="88"
            rx="8"
            fill="none"
            stroke={skin.colors.secondary}
            strokeWidth="3"
            opacity="0.6"
          />
          <text
            x="0"
            y="8"
            textAnchor="middle"
            fontSize="34"
            fontWeight="900"
            fill={skin.colors.secondary}
            opacity="0.8"
            fontFamily="Georgia, serif"
          >
            K
          </text>
        </g>
      </g>
    </svg>
  );
}

function MinesEmblem({ skin }: { skin: CasinoSkin }) {
  // Grid 5×5 con una mina marcada + tiles seguras.
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
      <g transform="translate(160 100)">
        {Array.from({ length: 25 }, (_, i) => {
          const r = Math.floor(i / 5);
          const c = i % 5;
          const x = (c - 2) * 44;
          const y = (r - 2) * 36;
          const isMine = i === 12;
          return (
            <g key={i}>
              <rect
                x={x - 17}
                y={y - 15}
                width="34"
                height="30"
                rx="6"
                fill="none"
                stroke={isMine ? '#ef4444' : skin.colors.primary}
                strokeWidth="2"
                opacity={isMine ? 0.85 : 0.4}
              />
              {isMine ? (
                <text
                  x={x}
                  y={y + 5}
                  textAnchor="middle"
                  fontSize="16"
                  fontWeight="900"
                  fill="#ef4444"
                  opacity="0.9"
                >
                  ✸
                </text>
              ) : i % 3 === 0 ? (
                <text
                  x={x}
                  y={y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={skin.colors.primary}
                  opacity="0.5"
                >
                  ✓
                </text>
              ) : null}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function PlinkoEmblem({ skin }: { skin: CasinoSkin }) {
  // Pirámide de pegs + bola + slots base.
  return (
    <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
      <g transform="translate(160 100)">
        {Array.from({ length: 7 }, (_, r) =>
          Array.from({ length: r + 1 }, (_, c) => {
            const x = (c - r / 2) * 34;
            const y = -70 + r * 24;
            return (
              <circle
                key={`${r}-${c}`}
                cx={x}
                cy={y}
                r="4"
                fill={skin.colors.primary}
                opacity="0.55"
              />
            );
          })
        )}
        <circle cx="0" cy="-52" r="9" fill="#fff" opacity="0.9" />
        {Array.from({ length: 8 }, (_, s) => {
          const x = (s - 3.5) * 34;
          const hot = s === 3 || s === 4;
          return (
            <rect
              key={s}
              x={x - 15}
              y="52"
              width="30"
              height="16"
              rx="5"
              fill="none"
              stroke={hot ? '#fbbf24' : skin.colors.primary}
              strokeWidth="2"
              opacity={hot ? 0.9 : 0.45}
            />
          );
        })}
      </g>
    </svg>
  );
}

export function GameEmblem({ type, skin }: Props) {
  const inner = (() => {
    switch (type) {
      case 'roulette':
        return <RouletteEmblem skin={skin} />;
      case 'crash':
        return <CrashEmblem skin={skin} />;
      case 'dice':
        return <DiceEmblem skin={skin} />;
      case 'baccarat':
        return <BaccaratEmblem skin={skin} />;
      case 'mines':
        return <MinesEmblem skin={skin} />;
      case 'plinko':
        return <PlinkoEmblem skin={skin} />;
      default:
        return <SlotsEmblem skin={skin} />;
    }
  })();

  return (
    <div
      className="pointer-events-none absolute -right-10 -top-6 h-56 w-80 opacity-[0.08] sm:h-64 sm:w-96"
      aria-hidden="true"
    >
      {inner}
    </div>
  );
}
