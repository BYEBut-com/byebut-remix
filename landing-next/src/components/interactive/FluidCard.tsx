'use client';

/**
 * FluidCards - Cards que crecen al recibir contenido
 * Basado en Purist Design Library - Card Resize pattern
 * 
 * - Cards crecen al recibir nuevo contenido
 * - Animación suave sin saltos
 * - Transición fluida
 */

import { motion } from 'framer-motion';

interface FluidCardProps {
  children: React.ReactNode;
  className?: string;
}

export function FluidCard({ children, className = '' }: FluidCardProps) {
  return (
    <motion.div
      layout
      transition={{ duration: 0.4, ease: 'easeInOut' }}
      className={`bg-slate-800 rounded-lg p-6 border border-slate-700 ${className}`}
    >
      {children}
    </motion.div>
  );
}
