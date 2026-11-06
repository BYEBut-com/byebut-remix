'use client';

/**
 * ScrollReveal - Secciones que se revelan al scroll con animación suave
 * Basado en Purist Design Library - Skeleton Reveal pattern
 */

import { motion, useScroll, useTransform } from 'framer-motion';
import { ReactNode } from 'react';

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
}

export function ScrollReveal({ children, className = '' }: ScrollRevealProps) {
  const { scrollYProgress } = useScroll();
  const opacity = useTransform(scrollYProgress, [0, 0.2], [0, 1]);
  const y = useTransform(scrollYProgress, [0, 0.2], [50, 0]);

  return (
    <motion.div
      style={{ opacity, y }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
