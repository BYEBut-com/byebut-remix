'use client';

/**
 * AdaptiveGrid - Grid que se ajusta al tamaño de pantalla
 * Basado en Purist Design Library - Responsive grid patterns
 * 
 * - Grid columns adaptan al tamaño de pantalla
 * - Responsive breakpoints
 * - Smooth transitions entre layouts
 */

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

interface AdaptiveGridProps {
  children: React.ReactNode;
  cols?: {
    mobile?: number;
    tablet?: number;
    desktop?: number;
    wide?: number;
  };
  gap?: number;
  className?: string;
}

export function AdaptiveGrid({ 
  children, 
  cols = { mobile: 1, tablet: 2, desktop: 3, wide: 4 },
  gap = 4,
  className = '' 
}: AdaptiveGridProps) {
  const [currentCols, setCurrentCols] = useState(cols.desktop);
  
  useEffect(() => {
    const updateCols = () => {
      const width = window.innerWidth;
      if (width < 640) setCurrentCols(cols.mobile || 1);
      else if (width < 1024) setCurrentCols(cols.tablet || 2);
      else if (width < 1280) setCurrentCols(cols.desktop || 3);
      else setCurrentCols(cols.wide || 4);
    };
    
    updateCols();
    window.addEventListener('resize', updateCols);
    return () => window.removeEventListener('resize', updateCols);
  }, [cols]);
  
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={`grid gap-${gap} ${className}`}
      style={{
        gridTemplateColumns: `repeat(${currentCols}, minmax(0, 1fr))`,
      }}
    >
      {children}
    </motion.div>
  );
}
