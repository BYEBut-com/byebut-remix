'use client';

/**
 * ScrollReveal - Secciones que se revelan al scroll con animación suave
 * Basado en Purist Design Library - Skeleton Reveal pattern
 *
 * Implementación con IntersectionObserver: cada elemento se revela cuando
 * entra en el viewport. Los elementos ya visibles al montar (ej. el hero)
 * aparecen inmediatamente — nunca quedan en opacity:0 por scroll global.
 */

import { motion } from 'framer-motion';
import { ReactNode } from 'react';

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

export function ScrollReveal({ children, className = '', delay = 0 }: ScrollRevealProps) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 50 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15, margin: '0px 0px -50px 0px' }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
