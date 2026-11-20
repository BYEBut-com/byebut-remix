'use client';

/**
 * Iconos SVG de símbolos de slots — set ByeBut Games.
 *
 * Cada símbolo del config (olympus/classic) tiene un icono vectorial
 * propio: dorado/blanco sobre transparente, estilo "casino premium".
 * IDs desconocidos (juegos generados con configs custom) caen al
 * fallback tipográfico — nunca rompe la máquina.
 */

interface IconProps {
  size?: number;
  className?: string;
}

const S = ({ children, size = 56, className }: IconProps & { children: React.ReactNode }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">
    {children}
  </svg>
);

const GOLD = '#F5C542';
const GOLD_HI = '#FFE9A3';
const WHITE = '#F8FAFC';
const STEEL = '#93C5FD';
const RED = '#F87171';
const PURPLE = '#C084FC';
const GREEN = '#4ADE80';

const stroke = {
  stroke: GOLD,
  strokeWidth: 2.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Bolt({
  x = 34,
  y = 12,
  s = 1,
  color = GOLD,
}: {
  x?: number;
  y?: number;
  s?: number;
  color?: string;
}) {
  return (
    <path
      d={`M ${x + 8 * s} ${y} L ${x - 4 * s} ${y + 22 * s} L ${x + 2 * s} ${y + 22 * s} L ${x - 6 * s} ${y + 44 * s} L ${x + 12 * s} ${y + 18 * s} L ${x + 4 * s} ${y + 18 * s} Z`}
      fill={color}
      opacity={0.95}
    />
  );
}

const ICONS: Record<string, (p: IconProps) => React.ReactNode> = {
  // ── Olympus ──────────────────────────────────────────────────────
  zeus: (p) => (
    <S {...p}>
      <circle cx="32" cy="20" r="9" fill={GOLD} opacity="0.9" />
      <path d="M26 14 q6 -8 12 0" {...stroke} fill="none" />
      <Bolt x={26} y={30} s={0.9} color={GOLD_HI} />
    </S>
  ),
  poseidon: (p) => (
    <S {...p}>
      <line x1="32" y1="8" x2="32" y2="56" {...stroke} />
      <line x1="20" y1="14" x2="20" y2="34" {...stroke} />
      <line x1="44" y1="14" x2="44" y2="34" {...stroke} />
      <path d="M14 10 h12 M14 18 h12 M38 10 h12 M38 18 h12" {...stroke} fill="none" />
      <circle cx="32" cy="44" r="6" fill={STEEL} opacity="0.85" />
    </S>
  ),
  hades: (p) => (
    <S {...p}>
      <path d="M14 44 V26 a18 18 0 0 1 36 0 V44 Z" fill="#1E1B4B" {...stroke} />
      <path d="M14 30 L8 20 M50 30 L56 20" {...stroke} />
      <circle cx="26" cy="34" r="3" fill={PURPLE} />
      <circle cx="38" cy="34" r="3" fill={PURPLE} />
      <path d="M26 44 q6 6 12 0" {...stroke} fill="none" />
    </S>
  ),
  athena: (p) => (
    <S {...p}>
      <path
        d="M32 10 L40 22 L56 24 L44 34 L48 50 L32 42 L16 50 L20 34 L8 24 L24 22 Z"
        fill={STEEL}
        opacity="0.9"
        {...stroke}
      />
      <circle cx="32" cy="30" r="7" fill="#0B1020" />
      <circle cx="29.5" cy="29" r="2" fill={GOLD_HI} />
      <circle cx="34.5" cy="29" r="2" fill={GOLD_HI} />
    </S>
  ),
  aphrodite: (p) => (
    <S {...p}>
      <path
        d="M32 50 C12 36 10 22 20 18 C26 15 31 19 32 24 C33 19 38 15 44 18 C54 22 52 36 32 50 Z"
        fill={RED}
        opacity="0.9"
        {...stroke}
      />
      <path d="M22 20 q-4 -6 2 -8" {...stroke} fill="none" />
    </S>
  ),
  ares: (p) => (
    <S {...p}>
      <line x1="14" y1="50" x2="50" y2="14" {...stroke} />
      <path d="M44 10 l10 4 -6 8 Z" fill={GOLD_HI} />
      <circle cx="22" cy="40" r="10" fill="#7F1D1D" {...stroke} />
      <circle cx="22" cy="40" r="4" fill={GOLD} />
    </S>
  ),
  hermes: (p) => (
    <S {...p}>
      <path
        d="M12 40 Q24 18 44 16 Q34 26 30 34 Q24 44 12 40 Z"
        fill={GOLD}
        opacity="0.85"
        {...stroke}
      />
      <path d="M16 44 Q30 34 48 30" {...stroke} fill="none" />
      <circle cx="46" cy="18" r="3.5" fill={WHITE} />
    </S>
  ),
  pegasus: (p) => (
    <S {...p}>
      <path
        d="M14 50 L18 34 Q20 24 30 22 L34 12 L40 20 Q50 22 50 32 L46 50 Z"
        fill="#E0F2FE"
        opacity="0.92"
        {...stroke}
      />
      <circle cx="36" cy="26" r="2.4" fill="#0B1020" />
      <path d="M22 40 q8 4 16 0" {...stroke} fill="none" opacity="0.7" />
    </S>
  ),
  wild_trident: (p) => (
    <S {...p}>
      <defs>
        <radialGradient id="wtg" cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor={GOLD_HI} />
          <stop offset="100%" stopColor={GOLD} />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="24" fill="url(#wtg)" opacity="0.22" />
      <line
        x1="32"
        y1="10"
        x2="32"
        y2="54"
        stroke="url(#wtg)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M32 10 V22 M20 14 V30 M44 14 V30"
        stroke="url(#wtg)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M20 14 q-6 8 0 16 M44 14 q6 8 0 16"
        stroke="url(#wtg)"
        strokeWidth="3.5"
        fill="none"
        strokeLinecap="round"
      />
    </S>
  ),
  scatter_bolt: (p) => (
    <S {...p}>
      <circle cx="32" cy="32" r="24" fill="none" stroke={GOLD} strokeWidth="2" opacity="0.6" />
      <Bolt x={25} y={14} s={1.15} color={GOLD_HI} />
    </S>
  ),
  // ── Classic ──────────────────────────────────────────────────────
  seven: (p) => (
    <S {...p}>
      <text
        x="32"
        y="46"
        textAnchor="middle"
        fontSize="44"
        fontWeight="900"
        fill={RED}
        stroke={GOLD_HI}
        strokeWidth="1.2"
        fontFamily="Arial, sans-serif"
      >
        7
      </text>
    </S>
  ),
  bar: (p) => (
    <S {...p}>
      <rect
        x="8"
        y="18"
        width="48"
        height="28"
        rx="6"
        fill="#1E293B"
        stroke={GOLD}
        strokeWidth="2.5"
      />
      <text
        x="32"
        y="39"
        textAnchor="middle"
        fontSize="17"
        fontWeight="900"
        letterSpacing="2"
        fill={GOLD_HI}
        fontFamily="Arial, sans-serif"
      >
        BAR
      </text>
    </S>
  ),
  bell: (p) => (
    <S {...p}>
      <path
        d="M32 10 C20 10 16 22 16 32 L12 44 h40 L48 32 C48 22 44 10 32 10 Z"
        fill={GOLD}
        opacity="0.9"
        {...stroke}
      />
      <circle cx="32" cy="50" r="4" fill={GOLD_HI} />
      <path d="M32 6 v4" {...stroke} />
    </S>
  ),
  melon: (p) => (
    <S {...p}>
      <circle cx="32" cy="34" r="20" fill="#16A34A" opacity="0.85" {...stroke} />
      <path
        d="M32 16 v34 M20 20 q-4 14 0 30 M44 20 q4 14 0 30"
        stroke="#14532D"
        strokeWidth="2"
        fill="none"
        opacity="0.8"
      />
      <rect x="29" y="8" width="6" height="10" rx="2" fill="#92400E" />
    </S>
  ),
  grape: (p) => (
    <S {...p}>
      {[
        [22, 22],
        [32, 20],
        [42, 22],
        [17, 32],
        [27, 31],
        [37, 31],
        [47, 32],
        [22, 42],
        [32, 41],
        [42, 42],
      ].map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="7"
          fill={PURPLE}
          opacity="0.9"
          stroke={GOLD}
          strokeWidth="1.4"
        />
      ))}
      <path d="M32 14 q6 -6 12 -2" {...stroke} fill="none" />
    </S>
  ),
  lemon: (p) => (
    <S {...p}>
      <ellipse
        cx="32"
        cy="36"
        rx="20"
        ry="14"
        fill="#FDE047"
        opacity="0.9"
        {...stroke}
        transform="rotate(-18 32 36)"
      />
      <path d="M44 24 q8 -6 10 2" {...stroke} fill="none" />
    </S>
  ),
  wild_star: (p) => (
    <S {...p}>
      <defs>
        <radialGradient id="wsg" cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor={GOLD_HI} />
          <stop offset="100%" stopColor={GOLD} />
        </radialGradient>
      </defs>
      <path
        d="M32 8 L39 25 L57 25 L43 35 L48 53 L32 43 L16 53 L21 35 L7 25 L25 25 Z"
        fill="url(#wsg)"
        stroke="#B45309"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </S>
  ),
  scatter_diamond: (p) => (
    <S {...p}>
      <path d="M32 10 L50 28 L32 54 L14 28 Z" fill={STEEL} opacity="0.9" {...stroke} />
      <path
        d="M14 28 H50 M32 10 L24 28 L32 54 M32 10 L40 28 L32 54"
        stroke={WHITE}
        strokeWidth="1"
        opacity="0.6"
        fill="none"
      />
    </S>
  ),
};

/** Alias comunes por si un config usa ids genéricos. */
const ALIASES: Record<string, string> = {
  wild: 'wild_star',
  scatter: 'scatter_diamond',
  star: 'wild_star',
  diamond: 'scatter_diamond',
  bolt: 'scatter_bolt',
  lightning: 'scatter_bolt',
  coin: 'scatter_diamond',
};

export function SlotIcon({
  id,
  size = 56,
  className,
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  const key = ALIASES[id] ?? id;
  const icon = ICONS[key];
  if (icon) return <>{icon({ size, className })}</>;
  // Fallback tipográfico para ids desconocidos.
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="26" fill="#1E293B" stroke={GOLD} strokeWidth="2" opacity="0.9" />
      <text
        x="32"
        y="42"
        textAnchor="middle"
        fontSize="24"
        fontWeight="800"
        fill={GOLD_HI}
        fontFamily="Arial, sans-serif"
      >
        {id.slice(0, 2).toUpperCase()}
      </text>
    </svg>
  );
}
