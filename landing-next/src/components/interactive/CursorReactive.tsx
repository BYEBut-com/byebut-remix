'use client';

/**
 * CursorReactive - Elementos que reaccionan a posición del cursor con física
 * Basado en Plnty (Canvas Interactivo) - Physics-based cursor movement
 *
 * - Cursor tiene física propia (inclinación con velocidad horizontal)
 * - Elementos reaccionan a posición del cursor
 * - Efecto suave y natural
 *
 * Sin framer-motion: transforms directos vía rAF (menos JS en el bundle).
 */

import { ReactNode, useRef } from 'react';

interface CursorReactiveProps {
  children: ReactNode;
  className?: string;
  tiltStrength?: number; // Fuerza de inclinación (default: 30)
}

export function CursorReactive({
  children,
  className = '',
  tiltStrength = 30,
}: CursorReactiveProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const rafId = useRef<number | null>(null);
  const pending = useRef<{ x: number; y: number } | null>(null);

  const applyTransform = () => {
    rafId.current = null;
    const p = pending.current;
    if (!p || !outerRef.current || !innerRef.current) return;
    const rotateX = (-p.y / 100) * tiltStrength;
    const rotateY = (p.x / 100) * tiltStrength;
    const t = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    outerRef.current.style.transform = t;
    innerRef.current.style.transform = t;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    const mouseX = e.clientX - rect.left - width / 2;
    const mouseY = e.clientY - rect.top - height / 2;

    pending.current = {
      x: (mouseX / width) * 100,
      y: (mouseY / height) * 100,
    };
    if (rafId.current === null) {
      rafId.current = requestAnimationFrame(applyTransform);
    }
  };

  const handleMouseLeave = () => {
    pending.current = { x: 0, y: 0 };
    if (rafId.current === null) {
      rafId.current = requestAnimationFrame(applyTransform);
    }
  };

  return (
    <div
      ref={outerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative ${className}`}
      style={{ transformStyle: 'preserve-3d' }}
    >
      <div
        ref={innerRef}
        className="transition-transform duration-100 ease-out"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * CursorGlow - Efecto de brillo que sigue al cursor
 * Basado en Plnty - Glow effect cursor tracking
 */
export function CursorGlow({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const rafId = useRef<number | null>(null);
  const pending = useRef<{ x: number; y: number } | null>(null);

  const applyPosition = () => {
    rafId.current = null;
    const p = pending.current;
    if (!p || !glowRef.current) return;
    glowRef.current.style.setProperty('--mouse-x', `${p.x}px`);
    glowRef.current.style.setProperty('--mouse-y', `${p.y}px`);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;

    pending.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (rafId.current === null) {
      rafId.current = requestAnimationFrame(applyPosition);
    }
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        ref={glowRef}
        className="pointer-events-none absolute inset-0 z-0"
        style={
          {
            background:
              'radial-gradient(600px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(16, 185, 129, 0.15), transparent 40%)',
          } as React.CSSProperties
        }
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
