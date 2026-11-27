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

export function GlyphCat({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M5 10 6.5 4.5 11 7" />
      <path d="M19 10 17.5 4.5 13 7" />
      <path d="M12 7c-4.2 0-7 2.8-7 6.5 0 3.2 2.5 5.5 7 5.5s7-2.3 7-5.5c0-3.7-2.8-6.5-7-6.5Z" />
      <path d="M9.8 10.6v2.4M12 10.2v2.6M14.2 10.6v2.4" />
      <path d="M11 16.6c.6.5 1.3.7 2 .7s1.4-.2 2-.7" />
      <circle cx="9.3" cy="12.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="12.2" r="0.9" fill="currentColor" stroke="none" />
      <path d="M4.5 13.5h3M4 15.5l3-.8M19.5 13.5h-3M20 15.5l-3-.8" />
      <path d="M8 19.5c-.5 1.5.5 2.5 4 2.5s4.5-1 4-2.5" />
    </svg>
  );
}

export function GlyphOwl({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M6 9 7 4.5 10.5 7" />
      <path d="M18 9 17 4.5 13.5 7" />
      <path d="M12 6c-4.6 0-8 3.2-8 7.6 0 3.6 2.8 6.4 8 6.4s8-2.8 8-6.4C20 9.2 16.6 6 12 6Z" />
      <circle cx="9" cy="11.5" r="2.2" />
      <circle cx="15" cy="11.5" r="2.2" />
      <circle cx="9" cy="11.5" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11.5" r="0.95" fill="currentColor" stroke="none" />
      <path d="M12 12.8l-1 1.4h2Z" fill="currentColor" stroke="none" />
      <path d="M9 19.5c.8 1 1.9 1.5 3 1.5s2.2-.5 3-1.5" />
    </svg>
  );
}

export function GlyphRabbit({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M9.5 3.5c-.8 3.5-.5 7 .5 10" />
      <path d="M14.5 3.5c.8 3.5.5 7-.5 10" />
      <path d="M10.6 4.5c-.3 3-.1 6 .4 8.6M13.4 4.5c.3 3 .1 6-.4 8.6" />
      <path d="M12 9.5c-4 0-6.8 2.6-6.8 6.3 0 3 2.3 5.2 6.8 5.2s6.8-2.2 6.8-5.2c0-3.7-2.8-6.3-6.8-6.3Z" />
      <circle cx="9.3" cy="12" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="12" r="0.85" fill="currentColor" stroke="none" />
      <path d="M10.8 15.5h2.4v1.2c-.4.4-1.6.4-2 0Z" fill="currentColor" stroke="none" />
      <path d="M8.5 19.5c.7 1.2 2 1.8 3.5 1.8s2.8-.6 3.5-1.8" />
    </svg>
  );
}

export function GlyphAlien({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M9 5.5 8 2.5M15 5.5l1-3" />
      <circle cx="8" cy="2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="16" cy="2" r="0.9" fill="currentColor" stroke="none" />
      <path d="M12 6c-4.8 0-8 3.4-8 8 0 3.8 3 6.5 8 6.5s8-2.7 8-6.5c0-4.6-3.2-8-8-8Z" />
      <ellipse cx="9" cy="12" rx="1.9" ry="2.6" fill="currentColor" stroke="none" />
      <ellipse cx="15" cy="12" rx="1.9" ry="2.6" fill="currentColor" stroke="none" />
      <path d="M10.8 18c.8.6 1.6.9 2.4.9s1.6-.3 2.4-.9" />
    </svg>
  );
}

export function GlyphDragon({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M7.5 8.5 5 4l3.8 1.6M16.5 8.5 19 4l-3.8 1.6" />
      <path d="M12 6.5c-4.6 0-7.8 3-7.8 7.3 0 3.5 2.9 6 7.8 6s7.8-2.5 7.8-6c0-4.3-3.2-7.3-7.8-7.3Z" />
      <path d="M8.5 10.5c1 .8 2.5 1.2 3.5 1.2s2.5-.4 3.5-1.2" />
      <circle cx="9.4" cy="12.6" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="14.6" cy="12.6" r="0.85" fill="currentColor" stroke="none" />
      <path d="M10.4 16.8v1.6M12 17.2v1.7M13.6 16.8v1.6" />
      <path d="M8 19.5c-.6 1.3.8 2.3 4 2.3s4.6-1 4-2.3" />
      <path d="M5.5 16.5c-1.5.5-2.3 1.6-2.5 3l2.8-.5M18.5 16.5c1.5.5 2.3 1.6 2.5 3l-2.8-.5" />
    </svg>
  );
}

export function GlyphTurtle({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M5.5 13.5c0-4 2.9-7 6.5-7s6.5 3 6.5 7H5.5Z" />
      <path d="M12 6.5V3M8.8 7.5 6.5 5M15.2 7.5l2.3-2.5" />
      <path d="M12 9.5c-1.4 0-2.4.8-2.9 2h5.8c-.5-1.2-1.5-2-2.9-2Z" />
      <circle cx="9.6" cy="14.5" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="14.4" cy="14.5" r="0.8" fill="currentColor" stroke="none" />
      <path d="M4.5 14.5c-1.5.3-2.5 1-3 2.5M19.5 14.5c1.5.3 2.5 1 3 2.5" />
      <path d="M8 19.5h8" />
    </svg>
  );
}

export function GlyphMedusa({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M4 10c0-4 3.6-7 8-7s8 3 8 7H4Z" />
      <path d="M6 10v1.5M18 10v1.5" />
      <path d="M8.5 10.5c.5 2.5.4 4.5-.4 6M12 11c0 2.5 0 4.5 0 6.5M15.5 10.5c-.5 2.5-.4 4.5.4 6" />
      <path d="M9.5 10.8c-.2 3-.8 5-1.8 6.7M14.5 10.8c.2 3 .8 5 1.8 6.7" />
      <circle cx="10.2" cy="6.4" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="13.8" cy="6.4" r="0.85" fill="currentColor" stroke="none" />
      <path d="M11 8.8c.6.5 1.4.5 2 0" />
    </svg>
  );
}

export function GlyphShark({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M12 3.5 14 7.5h-4Z" />
      <path d="M4 11c0-3.4 3.6-6 8-6s8 2.6 8 6c0 1.8-1 3.4-2.6 4.4L20 19l-4.4-1.6c-1 .5-2.2.8-3.6.8s-2.6-.3-3.6-.8L4 19l2.6-3.6C5 14.4 4 12.8 4 11Z" />
      <path d="M7 8.5c1-.7 2.2-1 3.5-1M13.5 7.5c1.3.2 2.4.6 3.3 1.2" />
      <path d="M6.5 11.8l1.2 1.2M8.6 11.8l1.2 1.2M17.4 11.8l-1.2 1.2M15.3 11.8l-1.2 1.2" />
      <circle cx="9.6" cy="10.6" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="14.4" cy="10.6" r="0.85" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function GlyphDrone({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <ellipse cx="12" cy="13" rx="5.5" ry="4.5" />
      <path d="M6.5 10 3.5 6M17.5 10l3-4" />
      <circle cx="3.5" cy="5" r="1.8" />
      <circle cx="20.5" cy="5" r="1.8" />
      <path d="M9.8 13h4.4" />
      <circle cx="9.9" cy="12.6" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="14.1" cy="12.6" r="0.8" fill="currentColor" stroke="none" />
      <path d="M10.5 16.8c.5.5 1 .7 1.5.7s1-.2 1.5-.7" />
      <path d="M12 8V5.5M12 5.5c.8-.4 1.4-.4 2.2 0" />
    </svg>
  );
}

export function GlyphAngel({ size, ...rest }: GlyphProps) {
  return (
    <svg {...base(size)} {...rest}>
      <ellipse cx="12" cy="15.5" rx="6" ry="5" />
      <path d="M12 9.5c-2.4 0-4 1.6-4 4 0 1.4 1 2.5 2.5 3l1.5-1.5 1.5 1.5c1.5-.5 2.5-1.6 2.5-3 0-2.4-1.6-4-4-4Z" />
      <path d="M4 10c-2 .5-3.5 2-4 4 1.8.3 3.2-.5 4-2M20 10c2 .5 3.5 2 4 4-1.8.3-3.2-.5-4-2" />
      <path d="M12 3a2.6 2.6 0 1 0 0 5.2A2.6 2.6 0 0 0 12 3Z" />
      <circle cx="10.6" cy="11" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="13.4" cy="11" r="0.8" fill="currentColor" stroke="none" />
      <path d="M11 13.2c.6.5 1.4.5 2 0" />
      <circle cx="9.4" cy="12.4" r="0.7" fill="currentColor" stroke="none" opacity="0.6" />
      <circle cx="14.6" cy="12.4" r="0.7" fill="currentColor" stroke="none" opacity="0.6" />
    </svg>
  );
}
