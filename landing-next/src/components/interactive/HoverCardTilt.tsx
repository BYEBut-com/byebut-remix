'use client';

/**
 * HoverCardTilt - Cards que se inclinan hacia el pointer con efecto 3D
 * Basado en Purist Design Library - Card Tilt pattern
 * 
 * - Card se inclina hacia la posición del cursor
 * - Efecto glare suave
 * - Transición fluida
 */

import { motion, useMotionValue, useTransform, MotionValue } from 'framer-motion';
import { ReactNode, useRef } from 'react';

interface HoverCardTiltProps {
  children: ReactNode;
  className?: string;
}

export function HoverCardTilt({ children, className = '' }: HoverCardTiltProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const ref = useRef<HTMLDivElement>(null);

  const rotateX = useTransform(y, [-100, 100], [30, -30]);
  const rotateY = useTransform(x, [-100, 100], [-30, 30]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    
    const mouseX = e.clientX - rect.left - width / 2;
    const mouseY = e.clientY - rect.top - height / 2;
    
    x.set(mouseX);
    y.set(mouseY);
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
