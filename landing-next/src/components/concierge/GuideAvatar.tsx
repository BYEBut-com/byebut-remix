'use client';

/**
 * GuideAvatar - El "mozo" de ByeBut con presencia propia.
 *
 * Avatar SVG minimalista (cara esmeralda sobre obsidiana). Idle: flotación
 * sutil. Speaking: la boca se anima — el componente padre le pasa
 * `speaking=true` mientras suena el TTS del sidecar.
 *
 * Sin assets externos, sin canvas: dos círculos + arco, CSS puro.
 */

interface GuideAvatarProps {
  speaking?: boolean;
  size?: number;
}

export function GuideAvatar({ speaking = false, size = 44 }: GuideAvatarProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 rounded-full transition-transform duration-300 ${
        speaking ? 'scale-110' : 'animate-[guideFloat_4s_ease-in-out_infinite]'
      }`}
      style={{ width: size, height: size }}
    >
      {/* Halo */}
      <div
        className={`absolute inset-0 rounded-full transition-all duration-300 ${
          speaking
            ? 'bg-emerald-400/25 blur-md scale-125'
            : 'bg-emerald-500/10 blur-sm'
        }`}
      />
      {/* Cara */}
      <svg viewBox="0 0 44 44" className="relative w-full h-full drop-shadow-lg">
        <circle cx="22" cy="22" r="20" fill="#0B1120" stroke="#10B981" strokeWidth="1.5" />
        <circle cx="22" cy="22" r="20" fill="url(#guideGrad)" fillOpacity="0.12" />
        {/* Ojos */}
        <circle
          cx="16"
          cy="19"
          r="2"
          fill={speaking ? '#34D399' : '#A7F3D0'}
          className="transition-all duration-200"
          style={{ transformOrigin: '16px 19px' }}
        />
        <circle cx="28" cy="19" r="2" fill="#A7F3D0" />
        {/* Boca: sonrisa quieta ↔ habla animada */}
        {speaking ? (
          <ellipse
            cx="22"
            cy="29"
            rx="4"
            ry="5"
            fill="#10B981"
            className="animate-[guideTalk_0.28s_ease-in-out_infinite_alternate]"
            style={{ transformOrigin: '22px 29px' }}
          />
        ) : (
          <path
            d="M16 28 Q22 33 28 28"
            stroke="#34D399"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        )}
        <defs>
          <radialGradient id="guideGrad" cx="0.5" cy="0.35" r="0.8">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>
      <style>{`
        @keyframes guideFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-3px); }
        }
        @keyframes guideTalk {
          from { transform: scaleY(0.4); }
          to { transform: scaleY(1.3); }
        }
      `}</style>
    </div>
  );
}
