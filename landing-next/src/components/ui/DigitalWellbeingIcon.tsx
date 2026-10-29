interface DigitalWellbeingIconProps {
  className?: string;
  size?: number;
}

export function DigitalWellbeingIcon({ className = '', size = 48 }: DigitalWellbeingIconProps) {
  return (
    <div
      className={`inline-flex items-center justify-center animate-breathe ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dw-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
          <filter id="dw-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Outer glowing ambient ring */}
        <circle
          cx="50"
          cy="50"
          r="44"
          stroke="url(#dw-grad)"
          strokeWidth="1.5"
          strokeDasharray="6 4"
          opacity="0.6"
        />

        {/* Monitor / Screen Base shape */}
        <rect
          x="25"
          y="30"
          width="50"
          height="35"
          rx="6"
          stroke="url(#dw-grad)"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M42 65 L36 78 L64 78 L58 65"
          stroke="url(#dw-grad)"
          strokeWidth="4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <line
          x1="30"
          y1="78"
          x2="70"
          y2="78"
          stroke="url(#dw-grad)"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Heart / Pulse inside Screen representing Wellness */}
        <path
          d="M50 48 C50 48 47 43 43 43 C39 43 36 46 36 50 C36 55 42 58 50 61 C58 58 64 55 64 50 C64 46 61 43 57 43 C53 43 50 48 50 48 Z"
          fill="#10B981"
          opacity="0.9"
          filter="url(#dw-glow)"
        />

        {/* Sprouting leaf growing out from top right of the screen (representing growth and life balance) */}
        <path
          d="M68 28 C74 22 84 18 84 18 C84 18 82 28 76 34 C72 38 66 36 66 36 C66 36 64 30 68 28 Z"
          fill="url(#dw-grad)"
        />
        <path
          d="M66 36 C72 30 84 18 84 18"
          stroke="white"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Sparkles of digital balance */}
        <path d="M22 22 L24 16 L26 22 L32 24 L26 26 L24 32 L22 26 L16 24 Z" fill="#F59E0B" />
        <path d="M78 68 L79 64 L80 68 L84 69 L80 70 L79 74 L78 70 L74 69 Z" fill="#3B82F6" />
      </svg>
    </div>
  );
}
