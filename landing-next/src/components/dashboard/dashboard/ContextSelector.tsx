'use client';

/**
 * ContextSelector — Selector de Contexto Premium
 *
 * Modal premium con glassmorphism que permite al usuario seleccionar
 * su contexto de uso (empresa, escuela, familia, otro).
 * Se muestra automáticamente en el primer acceso.
 */

import { motion, AnimatePresence } from 'motion/react';
import { useContextTheme, CONTEXT_OPTIONS, type ContextType } from '@/contexts/context-theme';
import { X, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';

interface ContextSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  isFirstVisit?: boolean;
}

export default function ContextSelector({
  isOpen,
  onClose,
  isFirstVisit = false,
}: ContextSelectorProps) {
  const { config, setContext, dismissFirstVisit } = useContextTheme();
  const [hoveredOption, setHoveredOption] = useState<ContextType | null>(null);
  const [selectedOption, setSelectedOption] = useState<ContextType>(config.type);

  const handleSelect = (type: ContextType) => {
    setSelectedOption(type);
  };

  const handleConfirm = () => {
    setContext(selectedOption);
    if (isFirstVisit) dismissFirstVisit();
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backdropFilter: 'blur(12px)', background: 'rgba(0,0,0,0.7)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isFirstVisit) onClose();
          }}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="relative w-full max-w-2xl rounded-3xl overflow-hidden"
            style={{
              background:
                'linear-gradient(135deg, rgba(15,23,42,0.98) 0%, rgba(30,41,59,0.98) 100%)',
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 25px 60px rgba(0,0,0,0.5), 0 0 80px rgba(59,130,246,0.1)',
            }}
          >
            {/* Ambient glow top */}
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-32 opacity-30 pointer-events-none"
              style={{ background: 'radial-gradient(ellipse, #3b82f6 0%, transparent 70%)' }}
            />

            {/* Header */}
            <div className="relative px-8 pt-8 pb-6">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">✨</span>
                    <span className="text-xs font-semibold text-blue-400 uppercase tracking-widest">
                      {isFirstVisit ? 'Bienvenido a ByeBut' : 'Cambiar contexto'}
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-white">
                    {isFirstVisit ? '¿Cómo usarás ByeBut?' : 'Adapta tu experiencia'}
                  </h2>
                  <p className="text-slate-400 mt-1 text-sm">
                    {isFirstVisit
                      ? 'Selecciona tu entorno para personalizar toda la experiencia'
                      : 'Cambia el contexto para adaptar el dashboard a tu entorno actual'}
                  </p>
                </div>
                {!isFirstVisit && (
                  <button
                    onClick={onClose}
                    className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-700 transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>
            </div>

            {/* Options Grid */}
            <div className="px-8 pb-6 grid grid-cols-2 gap-3">
              {CONTEXT_OPTIONS.map((option, index) => {
                const isSelected = selectedOption === option.id;
                const isHovered = hoveredOption === option.id;

                return (
                  <motion.button
                    key={option.id}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: index * 0.07,
                      type: 'spring',
                      stiffness: 400,
                      damping: 30,
                    }}
                    onClick={() => handleSelect(option.id)}
                    onMouseEnter={() => setHoveredOption(option.id)}
                    onMouseLeave={() => setHoveredOption(null)}
                    className="relative p-4 rounded-2xl text-left transition-all duration-200 cursor-pointer"
                    style={{
                      background: isSelected
                        ? `linear-gradient(135deg, ${option.palette.gradientFrom}33, ${option.palette.gradientTo}33)`
                        : isHovered
                          ? 'rgba(255,255,255,0.06)'
                          : 'rgba(255,255,255,0.03)',
                      border: isSelected
                        ? `1px solid ${option.palette.primary}60`
                        : '1px solid rgba(255,255,255,0.08)',
                      boxShadow: isSelected ? `0 0 24px ${option.palette.primary}20` : 'none',
                    }}
                  >
                    {/* Selected check */}
                    <AnimatePresence>
                      {isSelected && (
                        <motion.div
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          className="absolute top-3 right-3"
                        >
                          <CheckCircle2
                            className="w-5 h-5"
                            style={{ color: option.palette.primary }}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="flex items-center gap-3 mb-2">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
                        style={{
                          background: `linear-gradient(135deg, ${option.palette.gradientFrom}40, ${option.palette.gradientTo}40)`,
                          border: `1px solid ${option.palette.primary}30`,
                        }}
                      >
                        {option.icon}
                      </div>
                      <div>
                        <p className="font-bold text-white text-sm">{option.label}</p>
                      </div>
                    </div>
                    <p className="text-slate-400 text-xs leading-relaxed">{option.description}</p>
                  </motion.button>
                );
              })}
            </div>

            {/* Social proof */}
            <div className="px-8 pb-4">
              <p className="text-center text-xs text-slate-500">
                <span className="text-blue-400 font-semibold">Empresas líderes</span> confían en
                ByeBut para el bienestar de sus equipos
              </p>
            </div>

            {/* CTA */}
            <div className="px-8 pb-8">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleConfirm}
                className="w-full py-3.5 rounded-2xl font-bold text-white text-sm flex items-center justify-center gap-2 transition-all"
                style={{
                  background:
                    CONTEXT_OPTIONS.find((o) => o.id === selectedOption)?.palette.gradient ||
                    'linear-gradient(135deg, #1e40af, #7c3aed)',
                  boxShadow: `0 8px 24px ${CONTEXT_OPTIONS.find((o) => o.id === selectedOption)?.palette.primary}40`,
                }}
              >
                {isFirstVisit ? 'Comenzar mi experiencia' : 'Aplicar contexto'}
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
