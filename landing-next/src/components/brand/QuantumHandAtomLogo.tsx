import React from 'react';
import Image from 'next/image';

export interface QuantumHandAtomLogoProps {
  size?: number;
  className?: string;
  variant?: 'svg' | 'image';
  showText?: boolean;
  slogan?: string;
  glow?: boolean;
  onClick?: () => void;
}

export function QuantumHandAtomLogo({
  size = 32,
  className = '',
  variant = 'image',
  showText = false,
  slogan = 'YOU ARE THE CONTROL',
  glow = true,
  onClick,
}: QuantumHandAtomLogoProps) {
  const content = (
    <div
      className={`inline-flex items-center gap-3 select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      onClick={onClick}
    >
      {/* Icon Graphic */}
      <div
        className="relative shrink-0 flex items-center justify-center rounded-xl bg-[#050811] overflow-hidden"
        style={{ width: size, height: size }}
      >
        {variant === 'image' ? (
          <Image
            src="/images/brand/byebut-sovereign-icon.jpg"
            alt="ByeBut Sovereign Logo - Hand & Quantum Atom"
            width={size}
            height={size}
            className="object-cover w-full h-full mix-blend-screen"
            priority
          />
        ) : (
          <VectorHandAtom size={size} />
        )}
        {glow && (
          <div className="absolute inset-0 pointer-events-none rounded-xl ring-1 ring-cyan-500/30 shadow-[0_0_20px_rgba(6,182,212,0.3)]" />
        )}
      </div>

      {/* Brand Typography */}
      {showText && (
        <div className="flex flex-col justify-center leading-none">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold tracking-wider text-white text-base md:text-lg">
              BYEBUT
            </span>
            <span className="text-[10px] font-mono text-emerald-400 bg-cyan-950/60 border border-emerald-500/30 px-1.5 py-0.5 rounded-full">
              .com
            </span>
          </div>
          {slogan && (
            <span className="text-[9px] font-mono tracking-[0.22em] uppercase text-zinc-400 mt-0.5 font-medium">
              {slogan}
            </span>
          )}
        </div>
      )}
    </div>
  );

  return content;
}

/**
 * Pure SVG Fallback representing the minimal line-art hand & quantum atom
 */
export function VectorHandAtom({ size }: { size: number }) {
  const idSuffix = React.useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full p-1"
    >
      <defs>
        <linearGradient
          id={`neon-cyan-violet-${idSuffix}`}
          x1="0"
          y1="0"
          x2="100"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="50%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
        <filter id={`atom-glow-${idSuffix}`}>
          <feGaussianBlur stdDeviation="2.5" result="glow" />
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Symmetrical Quantum Atom in the center */}
      <g
        filter={`url(#atom-glow-${idSuffix})`}
        stroke={`url(#neon-cyan-violet-${idSuffix})`}
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        {/* Core */}
        <circle cx="50" cy="38" r="4" fill="#38BDF8" />
        <circle cx="50" cy="38" r="1.5" fill="#FFFFFF" />

        {/* Vertical Orbit */}
        <ellipse
          cx="50"
          cy="38"
          rx="8"
          ry="22"
          stroke={`url(#neon-cyan-violet-${idSuffix})`}
          strokeWidth="1.8"
        />

        {/* 60 deg Orbit */}
        <ellipse
          cx="50"
          cy="38"
          rx="8"
          ry="22"
          transform="rotate(60 50 38)"
          stroke={`url(#neon-cyan-violet-${idSuffix})`}
          strokeWidth="1.8"
        />

        {/* 120 deg Orbit */}
        <ellipse
          cx="50"
          cy="38"
          rx="8"
          ry="22"
          transform="rotate(120 50 38)"
          stroke={`url(#neon-cyan-violet-${idSuffix})`}
          strokeWidth="1.8"
        />

        {/* Electrons */}
        <circle cx="50" cy="16" r="1.8" fill="#22D3EE" />
        <circle cx="68" cy="48" r="1.8" fill="#818CF8" />
        <circle cx="32" cy="48" r="1.8" fill="#C084FC" />
      </g>

      {/* Elegant Minimalist Human Hand Contour cupping upwards */}
      <g
        stroke={`url(#neon-cyan-violet-${idSuffix})`}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {/* Palm curve */}
        <path d="M 22 72 C 32 64, 42 62, 58 64 C 70 66, 78 60, 84 52" />
        {/* Fingers contour */}
        <path d="M 60 64 C 66 56, 74 52, 80 54 C 84 56, 82 62, 74 68" />
        <path d="M 52 68 C 58 72, 64 74, 72 72" />
        {/* Wrist base */}
        <path d="M 22 72 C 28 80, 36 82, 50 82 C 62 82, 70 78, 76 72" />
      </g>
    </svg>
  );
}

export default QuantumHandAtomLogo;
