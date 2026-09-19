import React from 'react';

export interface LogoProps {
  variant?: 'full' | 'icon' | 'app-icon' | 'stacked';
  size?: 'sm' | 'md' | 'lg' | 'xl' | number;
  theme?: 'default' | 'white' | 'dark' | 'mono';
  /** Logo concept: 1=Bio-Kinetic B, 2=Sentinel Prism, 3=Harmony Spark */
  concept?: 1 | 2 | 3;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

const sizeMap = { sm: 32, md: 44, lg: 56, xl: 72 };

// ─────────────────────────────────────────────────────────────────────────────
// CONCEPT 1: Bio-Kinetic B
// Deep-forest gradient square + geometric "B" where the right strokes
// naturally curve into a sprouting leaf form. Pure curvature, no drop-shadow.
// ─────────────────────────────────────────────────────────────────────────────
function ConceptBioKinetic({ px, theme, idSuffix }: { px: number; theme: string; idSuffix: string }) {
  const isMono = theme === 'mono';
  const bgFill = isMono ? '#000' : `url(#bk-bg-${idSuffix})`;
  const mainFill = isMono ? '#fff' : `url(#bk-main-${idSuffix})`;
  const accentFill = isMono ? '#fff' : `url(#bk-accent-${idSuffix})`;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: px, height: px, display: 'block' }}
    >
      <defs>
        {/* Deep-forest background */}
        <linearGradient id={`bk-bg-${idSuffix}`} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#052e16" />
          <stop offset="100%" stopColor="#14532d" />
        </linearGradient>
        {/* Emerald body gradient */}
        <linearGradient id={`bk-main-${idSuffix}`} x1="30" y1="20" x2="70" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="60%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        {/* Lime accent for the leaf sprout */}
        <linearGradient id={`bk-accent-${idSuffix}`} x1="55" y1="20" x2="75" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a3e635" />
          <stop offset="100%" stopColor="#65a30d" />
        </linearGradient>
      </defs>

      {/* Squircle background */}
      <rect width="100" height="100" rx="22" fill={bgFill} />

      {/* Geometric B stem (vertical bar) */}
      <rect x="28" y="22" width="10" height="56" rx="5" fill={mainFill} />

      {/* Upper bowl of B — clean semicircle */}
      <path
        d="M 38 22 L 57 22 C 66 22 71 27 71 34.5 C 71 42 66 47 57 47 L 38 47 Z"
        fill={mainFill}
      />
      {/* Upper inner cutout */}
      <path
        d="M 39 28 L 55 28 C 61 28 64 31 64 34.5 C 64 38 61 41 55 41 L 39 41 Z"
        fill={bgFill}
      />

      {/* Lower bowl of B — wider, organic, transitions into leaf */}
      <path
        d="M 38 47 L 59 47 C 70 47 76 52.5 76 60 C 76 68 69 73.5 58 74 C 52 74.3 44 72 38 68 Z"
        fill={mainFill}
      />
      {/* Lower inner cutout */}
      <path
        d="M 39 53 L 57 53 C 65 53 69 56 69 60 C 69 64 65 67.5 57 68 L 39 67 Z"
        fill={bgFill}
      />

      {/* Leaf/sprout sprouting from top-right of B — the DNA of ByeBut */}
      {!isMono && (
        <path
          d="M 65 22 C 72 14 84 12 84 12 C 84 12 82 24 75 30 C 70 34 64 33 64 33 C 64 33 62 27 65 22 Z"
          fill={accentFill}
          opacity="0.95"
        />
      )}
      {isMono && (
        <path
          d="M 65 22 C 72 14 84 12 84 12 C 84 12 82 24 75 30 C 70 34 64 33 64 33 C 64 33 62 27 65 22 Z"
          fill="#fff"
          opacity="0.7"
        />
      )}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CONCEPT 2: Sentinel Prism (Supabase/Vercel-style faceted prism)
// A bold hexagonal shield shape with two inner triangle planes creating
// a 3D-faceted "glass" effect without any drop-shadow filter.
// ─────────────────────────────────────────────────────────────────────────────
function ConceptSentinelPrism({ px, theme, idSuffix }: { px: number; theme: string; idSuffix: string }) {
  const isMono = theme === 'mono';
  const isLight = theme === 'white';
  const bg = isMono ? '#000' : isLight ? '#f0fdf4' : '#06020f';

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: px, height: px, display: 'block' }}
    >
      <defs>
        {/* Deep violet-to-cyan background for card */}
        <linearGradient id={`sp-bg-${idSuffix}`} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f0a2a" />
          <stop offset="100%" stopColor="#042f2e" />
        </linearGradient>
        {/* Top-left facet: cyan */}
        <linearGradient id={`sp-a-${idSuffix}`} x1="18" y1="18" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
        {/* Top-right facet: emerald */}
        <linearGradient id={`sp-b-${idSuffix}`} x1="82" y1="18" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        {/* Bottom facet: deeper teal */}
        <linearGradient id={`sp-c-${idSuffix}`} x1="50" y1="82" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="100%" stopColor="#134e4a" />
        </linearGradient>
      </defs>

      {/* Card background */}
      <rect width="100" height="100" rx="22" fill={isMono ? '#000' : `url(#sp-bg-${idSuffix})`} />

      {/* The prism: outer hexagon outline */}
      {/* Hexagon centered at 50,52, radius 34 (pointy-top) */}
      {/* Vertices: top(50,18), TR(79,35), BR(79,69), Bot(50,86), BL(21,69), TL(21,35) */}

      {/* Left facet (TL → Bot → BL) */}
      <path
        d="M 50 50 L 21 35 L 50 18 Z"
        fill={isMono ? '#fff' : `url(#sp-a-${idSuffix})`}
        opacity={isMono ? 0.9 : 1}
      />
      {/* Right facet (Top → TR → center) */}
      <path
        d="M 50 50 L 79 35 L 50 18 Z"
        fill={isMono ? '#aaa' : `url(#sp-b-${idSuffix})`}
        opacity={isMono ? 0.7 : 0.95}
      />
      {/* Bottom-left facet */}
      <path
        d="M 50 50 L 21 35 L 21 69 L 50 86 Z"
        fill={isMono ? '#666' : `url(#sp-c-${idSuffix})`}
        opacity={isMono ? 0.5 : 0.85}
      />
      {/* Bottom-right facet */}
      <path
        d="M 50 50 L 79 35 L 79 69 L 50 86 Z"
        fill={isMono ? '#888' : `url(#sp-b-${idSuffix})`}
        opacity={isMono ? 0.4 : 0.6}
      />
      {/* Bottom-center facet */}
      <path
        d="M 50 50 L 21 69 L 50 86 L 79 69 Z"
        fill={isMono ? '#555' : `url(#sp-a-${idSuffix})`}
        opacity={isMono ? 0.3 : 0.45}
      />

      {/* Center gem highlight */}
      <circle cx="50" cy="50" r="5" fill={isMono ? '#fff' : '#a7f3d0'} opacity="0.9" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CONCEPT 3: Harmony Spark (Copilot/Antigravity-style)
// Fluid orbital arc pair forming a balanced, continuous yin-yang-like
// symbol of equilibrium between digital life and wellbeing.
// ─────────────────────────────────────────────────────────────────────────────
function ConceptHarmonySpark({ px, theme, idSuffix }: { px: number; theme: string; idSuffix: string }) {
  const isMono = theme === 'mono';
  const isLight = theme === 'white';

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: px, height: px, display: 'block' }}
    >
      <defs>
        {/* Dark card bg */}
        <linearGradient id={`hs-bg-${idSuffix}`} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#080f1a" />
          <stop offset="100%" stopColor="#0c1a14" />
        </linearGradient>
        {/* Primary arc: electric cyan → emerald */}
        <linearGradient id={`hs-arc1-${idSuffix}`} x1="20" y1="20" x2="80" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#a3e635" />
        </linearGradient>
        {/* Secondary arc: gold → emerald */}
        <linearGradient id={`hs-arc2-${idSuffix}`} x1="80" y1="80" x2="20" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="60%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      {/* Card bg */}
      <rect width="100" height="100" rx="22" fill={isLight ? '#f0fdf4' : isMono ? '#000' : `url(#hs-bg-${idSuffix})`} />

      {/* Primary fluid arc (upper-left sweeping right) — thick stroke */}
      <path
        d="M 18 50 C 18 28 35 16 50 16 C 65 16 80 28 80 44 C 80 56 70 62 58 58 C 46 54 40 44 50 38"
        stroke={isMono ? '#fff' : `url(#hs-arc1-${idSuffix})`}
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
        opacity={isMono ? 0.9 : 1}
      />

      {/* Secondary fluid arc (lower-right sweeping left, complementary) */}
      <path
        d="M 82 50 C 82 72 65 84 50 84 C 35 84 20 72 20 56 C 20 44 30 38 42 42 C 54 46 60 56 50 62"
        stroke={isMono ? '#ccc' : `url(#hs-arc2-${idSuffix})`}
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
        opacity={isMono ? 0.65 : 0.9}
      />

      {/* Harmonic center spark */}
      <circle cx="50" cy="50" r="4.5" fill={isMono ? '#fff' : '#a7f3d0'} />
      <circle cx="50" cy="50" r="2" fill={isMono ? '#000' : '#052e16'} />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Wordmark (crisp vector text for 'ByeBut')
// ─────────────────────────────────────────────────────────────────────────────
function Wordmark({ px, theme }: { px: number; theme: string }) {
  const color =
    theme === 'white' ? '#ffffff'
    : theme === 'dark' ? '#ffffff'
    : theme === 'mono' ? '#000000'
    : '#10b981';

  return (
    <span
      style={{
        fontFamily: "'Inter', 'Outfit', system-ui, sans-serif",
        fontWeight: 800,
        fontSize: Math.round(px * 0.54),
        lineHeight: 1,
        letterSpacing: '-0.04em',
        color,
        userSelect: 'none',
      }}
    >
      ByeBut
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Root Logo Component
// ─────────────────────────────────────────────────────────────────────────────
const Logo: React.FC<LogoProps> = ({
  variant = 'full',
  size = 'md',
  theme = 'default',
  concept = 1,
  className = '',
  onClick,
  ariaLabel = 'ByeBut Logo',
}) => {
  const px = typeof size === 'number' ? size : sizeMap[size];
  const idSuffix = `${concept}-${variant}-${px}`;

  const IconNode = (() => {
    switch (concept) {
      case 2: return <ConceptSentinelPrism px={px} theme={theme} idSuffix={idSuffix} />;
      case 3: return <ConceptHarmonySpark px={px} theme={theme} idSuffix={idSuffix} />;
      default: return <ConceptBioKinetic px={px} theme={theme} idSuffix={idSuffix} />;
    }
  })();

  // Standalone icon variants
  if (variant === 'icon' || variant === 'app-icon') {
    return (
      <div
        onClick={onClick}
        className={`shrink-0 select-none transition-all duration-300 hover:scale-105 rounded-[22%] overflow-hidden ${onClick ? 'cursor-pointer' : ''} ${className}`}
        style={{ width: px, height: px }}
        role={onClick ? 'button' : undefined}
        aria-label={ariaLabel}
      >
        {IconNode}
      </div>
    );
  }

  // Stacked: icon above wordmark
  if (variant === 'stacked') {
    return (
      <div
        onClick={onClick}
        className={`inline-flex flex-col items-center gap-3 select-none group ${onClick ? 'cursor-pointer' : ''} ${className}`}
        role={onClick ? 'button' : undefined}
        aria-label={ariaLabel}
      >
        <div className="transition-transform duration-300 group-hover:scale-105 rounded-[22%] overflow-hidden">
          {IconNode}
        </div>
        <Wordmark px={px} theme={theme} />
      </div>
    );
  }

  // Default 'full': icon beside wordmark
  return (
    <div
      onClick={onClick}
      className={`inline-flex items-center gap-3 shrink-0 select-none group ${onClick ? 'cursor-pointer' : ''} ${className}`}
      role={onClick ? 'button' : undefined}
      aria-label={ariaLabel}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className="shrink-0 transition-transform duration-300 group-hover:scale-105 rounded-[22%] overflow-hidden">
        {IconNode}
      </div>
      <Wordmark px={px} theme={theme} />
    </div>
  );
};

export default Logo;

export const Isotipo: React.FC<Omit<LogoProps, 'variant'>> = (props) => (
  <Logo {...props} variant="icon" />
);

export const AppIcon: React.FC<Omit<LogoProps, 'variant'>> = (props) => (
  <Logo {...props} variant="app-icon" />
);
