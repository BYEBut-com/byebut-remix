'use client';

/**
 * ThemeSwitcher - Switch de tema con micro-interacción
 * Basado en Purist Design Library - Toggle pattern
 * 
 * - Switch con overshoot y settle
 * - Animación suave
 * - Visual feedback
 */

import { useState } from 'react';
import { motion } from 'framer-motion';

interface ThemeSwitcherProps {
  className?: string;
  onThemeChange?: (theme: 'light' | 'dark') => void;
}

export function ThemeSwitcher({ className = '', onThemeChange }: ThemeSwitcherProps) {
  const [isDark, setIsDark] = useState(true);
  
  const handleToggle = () => {
    const newTheme = !isDark ? 'dark' : 'light';
    setIsDark(newTheme === 'dark');
    onThemeChange?.(newTheme);
  };
  
  return (
    <motion.button
      onClick={handleToggle}
      className={`relative w-16 h-8 rounded-full bg-slate-700 p-1 ${className}`}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
    >
      <motion.div
        layout
        animate={{
          x: isDark ? 32 : 0,
        }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className={`w-6 h-6 rounded-full ${
          isDark ? 'bg-emerald-500' : 'bg-yellow-400'
        }`}
      >
        <motion.div
          initial={false}
          animate={{
            scale: [1, 1.2, 1],
          }}
          transition={{ duration: 0.3 }}
          className="w-full h-full flex items-center justify-center text-slate-900"
        >
          {isDark ? '🌙' : '☀️'}
        </motion.div>
      </motion.div>
    </motion.button>
  );
}
