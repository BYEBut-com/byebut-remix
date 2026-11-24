/**
 * avatarGlyphs — iconos SVG propios de cada personaje del avatar.
 * Glifos flat de trazo grueso, consistentes entre sí (no emojis
 * genéricos de sistema). Se usan en el selector de avatares.
 */

import type { SVGProps } from 'react';

type GlyphProps = SVGProps<SVGSVGElement> & { size?: number };

const base = (size = 20) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export function GlyphRobot({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <rect x="5" y="8" width="14" height="11" rx="3" />
      <line x1="12" y1="8" x2="12" y2="4" />
      <circle cx="12" cy="3.4" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="9.4" cy="13" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="14.6" cy="13" r="1.4" fill="currentColor" stroke="none" />
      <path d="M9.5 16.8h5" />
      <path d="M3 12h2M19 12h2" />
    </svg>
  );
}

export function GlyphFox({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M4.5 9.5 6 4l4.5 3.5" />
      <path d="M19.5 9.5 18 4l-4.5 3.5" />
      <path d="M12 6.5c-4.4 0-7.5 3-7.5 7.2 0 3.4 2.6 5.8 7.5 5.8s7.5-2.4 7.5-5.8c0-4.2-3.1-7.2-7.5-7.2Z" />
      <path d="M12 10.5v3.5" />
      <path d="M9.8 17.5c.8 1 1.5 1.5 2.2 1.5s1.4-.5 2.2-1.5" />
      <circle cx="9.4" cy="12.4" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.6" cy="12.4" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function GlyphDog({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M6 4c-1.8 1-2.6 3.4-2 6l1.6 1.5" />
      <path d="M18 4c1.8 1 2.6 3.4 2 6l-1.6 1.5" />
      <path d="M12 6.5c-4.4 0-7.5 3-7.5 7.2 0 3.4 2.6 5.8 7.5 5.8s7.5-2.4 7.5-5.8c0-4.2-3.1-7.2-7.5-7.2Z" />
      <ellipse cx="12" cy="14.5" rx="3.4" ry="2.6" />
      <circle cx="12" cy="13.4" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="9.2" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <path d="M10.5 19.5h3" />
    </svg>
  );
}

export function GlyphGhost({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M12 3.5c-4.4 0-7 3-7 7v6.5l1.8-1.5 1.7 1.5 1.7-1.5 1.8 1.5 1.7-1.5 1.7 1.5 1.8-1.5L19 17V10.5c0-4-2.6-7-7-7Z" />
      <circle cx="9.6" cy="11" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="14.4" cy="11" r="1.15" fill="currentColor" stroke="none" />
      <path d="M9.5 14.8c1.6 1.4 3.4 1.4 5 0" />
    </svg>
  );
}

export function GlyphBrain({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M8.5 5.5c-2.2.4-3.7 2.2-3.7 4.4 0 1 .4 1.9 1 2.6-.6.8-.9 1.8-.7 2.8.3 1.4 1.6 2.4 3.1 2.4.5 0 1-.1 1.4-.3.4 1.2 1.6 2 3 2 1.7 0 3-1.3 3-3 0-.4-.1-.8-.2-1.1.9-.5 1.5-1.4 1.5-2.5 0-1.2-.8-2.2-1.9-2.6.3-1.8-.6-3.6-2.3-4.3-1-.4-2.1-.3-3 .2-.6-.5-1.3-.8-2-.6Z" />
      <path d="M9.5 9.5c1 0 1.8.8 1.8 1.8M13 7.8c.9.3 1.5 1.1 1.5 2" />
      <path d="M12 5V3M9.5 4.5 8.8 3M14.5 4.5l.7-1.5" />
      <circle cx="10.4" cy="13" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="13.8" cy="13" r="0.85" fill="currentColor" stroke="none" />
      <path d="M10.8 16.2c.8.7 1.6.7 2.4 0" />
    </svg>
  );
}
