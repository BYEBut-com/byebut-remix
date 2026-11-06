'use client';

/**
 * CursorReactive - Elementos que reaccionan a posición del cursor con física
 * Basado en Plnty (Canvas Interactivo) - Physics-based cursor movement
 *
 * - Cursor tiene física propia (inclinación con velocidad horizontal)
 * - Elementos reaccionan a posición del cursor
 * - Efecto suave y natural
 */

import { motion, useMotionValue, useTransform } from 'framer-motion';
import { ReactNode, useRef, useEffect } from 'react';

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
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const ref = useRef<HTMLDivElement>(null);

  const rotateX = useTransform(y, [-100, 100], [tiltStrength, -tiltStrength]);
  const rotateY = useTransform(x, [-100, 100], [-tiltStrength, tiltStrength]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    const mouseX = e.clientX - rect.left - width / 2;
    const mouseY = e.clientY - rect.top - height / 2;

    // Normalizar a -100 a 100
    const normalizedX = (mouseX / width) * 100;
    const normalizedY = (mouseY / height) * 100;

    x.set(normalizedX);
    y.set(normalizedY);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX,
        rotateY,
        transformStyle: 'preserve-3d',
      }}
      className={`relative ${className}`}
    >
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className="transition-transform duration-100 ease-out"
      >
        {children}
      </motion.div>
    </motion.div>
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
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const ref = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;

    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`relative overflow-hidden ${className}`}
    >
      <motion.div
        className="pointer-events-none absolute inset-0 z-0"
        style={
          {
            background:
              'radial-gradient(600px circle at var(--mouse-x) var(--mouse-y), rgba(16, 185, 129, 0.15), transparent 40%)',
            '--mouse-x': useTransform(mouseX, (val) => `${val}px`),
            '--mouse-y': useTransform(mouseY, (val) => `${val}px`),
          } as any
        }
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
