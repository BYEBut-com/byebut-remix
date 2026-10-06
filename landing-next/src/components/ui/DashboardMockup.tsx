interface DashboardMockupProps {
  glow?: boolean;
  variant?: 'main' | 'alt';
  className?: string;
}

export function DashboardMockup({
  glow = false,
  variant = 'main',
  className = '',
}: DashboardMockupProps) {
  const glowClass = glow ? 'animate-screen-glow' : '';

  return (
    <div className={`${glowClass} ${className}`}>
      <svg
        viewBox="0 0 480 320"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto"
        aria-hidden="true"
      >
        {/* Monitor Frame */}
        <defs>
          <linearGradient id={`monitorGrad-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
          <linearGradient id={`screenGrad-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1a2332" />
          </linearGradient>
          <linearGradient id={`bar1-${variant}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
          <linearGradient id={`bar2-${variant}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient id={`bar3-${variant}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <filter id={`glow-${variant}`}>
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Monitor Body */}
        <rect
          x="20"
          y="10"
          width="440"
          height="270"
          rx="12"
          fill={`url(#monitorGrad-${variant})`}
          stroke="#334155"
          strokeWidth="2"
        />

        {/* Screen */}
        <rect x="32" y="22" width="416" height="246" rx="6" fill={`url(#screenGrad-${variant})`} />

        {/* Top Bar */}
        <rect x="32" y="22" width="416" height="32" rx="6" fill="#0d1520" />
        <circle cx="52" cy="38" r="5" fill="#EF4444" opacity="0.8" />
        <circle cx="68" cy="38" r="5" fill="#F59E0B" opacity="0.8" />
        <circle cx="84" cy="38" r="5" fill="#10B981" opacity="0.8" />
        <text
          x="240"
          y="42"
          textAnchor="middle"
          fill="#64748B"
          fontSize="10"
          fontFamily="Inter, sans-serif"
        >
          ByeBut Dashboard
        </text>

        {/* Sidebar */}
        <rect x="32" y="54" width="80" height="214" fill="#0a1018" />
        {/* Sidebar items */}
        <rect x="42" y="68" width="60" height="8" rx="4" fill="#1E293B" />
        <rect x="42" y="86" width="50" height="8" rx="4" fill="#3B82F6" opacity="0.6" />
        <rect x="42" y="104" width="55" height="8" rx="4" fill="#1E293B" />
        <rect x="42" y="122" width="45" height="8" rx="4" fill="#1E293B" />
        <rect x="42" y="140" width="52" height="8" rx="4" fill="#1E293B" />
        <rect x="42" y="168" width="60" height="6" rx="3" fill="#1E293B" opacity="0.5" />
        <rect x="42" y="182" width="48" height="6" rx="3" fill="#1E293B" opacity="0.5" />

        {variant === 'main' ? (
          <>
            {/* Main Content Area - Stats Cards */}
            <rect
              x="124"
              y="64"
              width="96"
              height="52"
              rx="8"
              fill="#111827"
              stroke="#1E293B"
              strokeWidth="1"
            />
            <text x="134" y="82" fill="#64748B" fontSize="8" fontFamily="Inter, sans-serif">
              Tiempo de pantalla
            </text>
            <text
              x="134"
              y="102"
              fill="#3B82F6"
              fontSize="18"
              fontWeight="bold"
              fontFamily="Inter, sans-serif"
            >
              3h 24m
            </text>

            <rect
              x="230"
              y="64"
              width="96"
              height="52"
              rx="8"
              fill="#111827"
              stroke="#1E293B"
              strokeWidth="1"
            />
            <text x="240" y="82" fill="#64748B" fontSize="8" fontFamily="Inter, sans-serif">
              Score Bienestar
            </text>
            <text
              x="240"
              y="102"
              fill="#10B981"
              fontSize="18"
              fontWeight="bold"
              fontFamily="Inter, sans-serif"
            >
              87/100
            </text>

            <rect
              x="336"
              y="64"
              width="100"
              height="52"
              rx="8"
              fill="#111827"
              stroke="#1E293B"
              strokeWidth="1"
            />
            <text x="346" y="82" fill="#64748B" fontSize="8" fontFamily="Inter, sans-serif">
              CO₂ Ahorrado
            </text>
            <text
              x="346"
              y="102"
              fill="#F59E0B"
              fontSize="18"
              fontWeight="bold"
              fontFamily="Inter, sans-serif"
            >
              1.2 kg
            </text>

            {/* Bar Chart */}
            <rect
              x="124"
              y="126"
              width="206"
              height="130"
              rx="8"
              fill="#111827"
              stroke="#1E293B"
              strokeWidth="1"
            />
            <text x="134" y="144" fill="#94A3B8" fontSize="9" fontFamily="Inter, sans-serif">
              Actividad semanal
            </text>

            {/* Bar chart bars */}
            <rect x="144" y="200" width="18" height="40" rx="4" fill={`url(#bar1-${variant})`} />
            <rect x="168" y="180" width="18" height="60" rx="4" fill={`url(#bar2-${variant})`} />
            <rect x="192" y="190" width="18" height="50" rx="4" fill={`url(#bar1-${variant})`} />
            <rect x="216" y="170" width="18" height="70" rx="4" fill={`url(#bar3-${variant})`} />
            <rect x="240" y="195" width="18" height="45" rx="4" fill={`url(#bar1-${variant})`} />
            <rect x="264" y="210" width="18" height="30" rx="4" fill={`url(#bar2-${variant})`} />
            <rect x="288" y="185" width="18" height="55" rx="4" fill={`url(#bar3-${variant})`} />

            {/* X-axis labels */}
            <text
              x="153"
              y="250"
              textAnchor="middle"
              fill="#475569"
              fontSize="7"
              fontFamily="Inter, sans-serif"
            >
              Lun
            </text>
            <text
              x="177"
              y="250"
              textAnchor="middle"
              fill="#475569"
              fontSize="7"
              fontFamily="Inter, sans-serif"
            >
              Mar
            </text>
            <text
              x="201"
              y="250"
              textAnchor="middle"
              fill="#475569"
              fontSize="7"
              fontFamily="Inter, sans-serif"
            >
              Mié
            </text>
            <text
              x="225"
              y="250"
              textAnchor="middle"
              fill="#475569"
              fontSize="7"
              fontFamily="Inter, sans-serif"
            >
              Jue
            </text>
            <text
              x="249"
              y="250"
              textAnchor="middle"
              fill="#475569"
              fontSize="7"
              fontFamily="Inter, sans-serif"
            >
              Vie
            </text>
            <text
              x="273"
              y="250"
              textAnchor="middle"
              fill="#475569"
              fontSize="7"
              fontFamily="Inter, sans-serif"
            >
              Sáb
            </text>
            <text
              x="297"
              y="250"
              textAnchor="middle"
              fill="#475569"
              fontSize="7"
              fontFamily="Inter, sans-serif"
            >
              Dom
            </text>

            {/* Right side - Device list */}
            <rect
              x="340"
              y="126"
              width="96"
              height="130"
              rx="8"
              fill="#111827"
              stroke="#1E293B"
              strokeWidth="1"
            />
            <text x="350" y="144" fill="#94A3B8" fontSize="9" fontFamily="Inter, sans-serif">
              Dispositivos
            </text>

            <circle cx="358" cy="164" r="4" fill="#10B981" />
            <text x="368" y="167" fill="#CBD5E1" fontSize="8" fontFamily="Inter, sans-serif">
              Tablet Ana
            </text>

            <circle cx="358" cy="184" r="4" fill="#10B981" />
            <text x="368" y="187" fill="#CBD5E1" fontSize="8" fontFamily="Inter, sans-serif">
              Celular Tomás
            </text>

            <circle cx="358" cy="204" r="4" fill="#F59E0B" />
            <text x="368" y="207" fill="#CBD5E1" fontSize="8" fontFamily="Inter, sans-serif">
              PC Estudio
            </text>

            <circle cx="358" cy="224" r="4" fill="#64748B" />
            <text x="368" y="227" fill="#64748B" fontSize="8" fontFamily="Inter, sans-serif">
              iPad (offline)
            </text>
          </>
        ) : (
          <>
            {/* Alt variant - different dashboard view */}
            <rect
              x="124"
              y="64"
              width="312"
              height="52"
              rx="8"
              fill="#111827"
              stroke="#1E293B"
              strokeWidth="1"
            />
            <text x="134" y="82" fill="#64748B" fontSize="8" fontFamily="Inter, sans-serif">
              Resumen familiar — Última semana
            </text>
            <text
              x="134"
              y="102"
              fill="#E2E8F0"
              fontSize="14"
              fontWeight="bold"
              fontFamily="Inter, sans-serif"
            >
              Todo en orden 🌟 Score promedio: 91
            </text>

            {/* Line chart area */}
            <rect
              x="124"
              y="126"
              width="312"
              height="130"
              rx="8"
              fill="#111827"
              stroke="#1E293B"
              strokeWidth="1"
            />
            <text x="134" y="144" fill="#94A3B8" fontSize="9" fontFamily="Inter, sans-serif">
              Tendencia de bienestar
            </text>

            {/* Line chart */}
            <polyline
              points="144,220 180,200 216,210 252,185 288,175 324,180 360,160 396,155"
              fill="none"
              stroke="#3B82F6"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#glow-${variant})`}
            />
            <polyline
              points="144,230 180,215 216,225 252,210 288,200 324,195 360,185 396,175"
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.7"
            />
            {/* Data point dots */}
            <circle cx="252" cy="185" r="4" fill="#3B82F6" />
            <circle cx="360" cy="160" r="4" fill="#3B82F6" />
            <circle cx="396" cy="155" r="4" fill="#3B82F6" />
          </>
        )}

        {/* Monitor Stand */}
        <path d="M200,280 L280,280 L270,310 L210,310 Z" fill="#1E293B" />
        <rect x="190" y="308" width="100" height="6" rx="3" fill="#334155" />

        {/* Subtle reflection on screen */}
        <rect
          x="32"
          y="22"
          width="416"
          height="246"
          rx="6"
          fill="url(#screenReflection)"
          opacity="0.03"
        />
        <defs>
          <linearGradient id="screenReflection" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="white" />
            <stop offset="50%" stopColor="transparent" />
            <stop offset="100%" stopColor="white" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
