'use client';

/**
 * MorphingButton - Botón que se transforma en menú
 * Basado en Purist Design Library - Menu Morph pattern
 * 
 * - El botón se convierte en el menú que abre
 * - Transición fluida con framer-motion
 * - Diseño para confirmaciones y acciones contextuales
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface MorphingButtonProps {
  label: string;
  menu: string[];
  onAction?: (action: string) => void;
  className?: string;
}

export function MorphingButton({ label, menu, onAction, className = '' }: MorphingButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  const handleAction = (action: string) => {
    setIsOpen(false);
    onAction?.(action);
  };

  return (
    <motion.button
      onClick={() => setIsOpen(!isOpen)}
      className={`relative bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-3 rounded-lg font-medium transition-colors ${className}`}
      layout
      transition={{ duration: 0.3, ease: 'easeInOut' }}
    >
      <AnimatePresence mode="wait">
        {!isOpen ? (
          <motion.span
            key="label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            {label}
          </motion.span>
        ) : (
          <motion.div
            key="menu"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col gap-2 min-w-[200px]"
          >
            {menu.map((item) => (
              <button
                key={item}
                onClick={() => handleAction(item)}
                className="hover:bg-emerald-700 px-4 py-2 rounded text-left transition-colors"
              >
                {item}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
