/**
 * BrandMark — isotipo de ByeBut Games: ficha de casino dorada con filo
 * esmeralda y el "B" de la marca grabado. SVG puro, escalable.
 */

interface Props {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 44, className = '' }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="ByeBut Games"
    >
      <defs>
        <radialGradient id="bbg-gold" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#FFF3C4" />
          <stop offset="55%" stopColor="#F5C542" />
          <stop offset="100%" stopColor="#B8860B" />
        </radialGradient>
        <linearGradient id="bbg-felt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
      </defs>
      {/* Filo exterior esmeralda (borde de ficha real) */}
      <circle cx="32" cy="32" r="30" fill="url(#bbg-felt)" stroke="#F5C542" strokeWidth="2.5" />
      {/* Disco dorado interior */}
      <circle cx="32" cy="32" r="23" fill="url(#bbg-gold)" stroke="#8a6508" strokeWidth="1" />
      {/* Marcadores de ficha */}
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <rect
          key={a}
          x="29.5"
          y="11"
          width="5"
          height="7"
          rx="1"
          fill="#F8FAFC"
          opacity="0.9"
          transform={`rotate(${a} 32 32)`}
        />
      ))}
      {/* B de la marca */}
      <text
        x="32"
        y="42"
        textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="30"
        fontWeight="700"
        fill="#3D2B00"
      >
        B
      </text>
    </svg>
  );
}
