"use client";

import { useState, useRef, useEffect } from 'react';
import { Info, X } from 'lucide-react';
import { COLORS } from '@/lib/design-system-v2';

interface TechnicalTermTooltipProps {
  term: string;
  definition: string;
  context?: string;
  variant?: 'inline' | 'card';
}

/**
 * TechnicalTermTooltip - Componente para explicar términos técnicos
 * 
 * Propósito: Proporcionar contexto sobre términos técnicos (Rust Sidecar, ESG, etc.)
 * sin saturar el contenido principal con detalles secundarios.
 * 
 * UX: Hover tooltip rápido + modal completo para explicaciones detalladas
 */
export function TechnicalTermTooltip({ 
  term, 
  definition, 
  context,
  variant = 'inline' 
}: TechnicalTermTooltipProps) {
  const [isTooltipVisible, setIsTooltipVisible] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  // Close tooltip on escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTooltipVisible(false);
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, []);

  // Position tooltip
  useEffect(() => {
    if (!isTooltipVisible || !tooltipRef.current || !triggerRef.current) return;

    const tooltip = tooltipRef.current;
    const trigger = triggerRef.current;
    const triggerRect = trigger.getBoundingClientRect();
    
    tooltip.style.top = `${triggerRect.bottom + 8}px`;
    tooltip.style.left = `${triggerRect.left}px`;
  }, [isTooltipVisible]);

  if (variant === 'card') {
    return (
      <div 
        className="group relative inline-flex items-center gap-2 cursor-help"
        onMouseEnter={() => setIsTooltipVisible(true)}
        onMouseLeave={() => setIsTooltipVisible(false)}
        onClick={() => setIsModalOpen(true)}
        ref={triggerRef}
      >
        <span className="text-[#10B981] font-medium">{term}</span>
        <Info className="w-4 h-4 text-white/40 group-hover:text-[#10B981] transition-colors" />
        
        {isTooltipVisible && (
          <div
            ref={tooltipRef}
            className="fixed z-50 bg-[#161B22] border border-white/10 rounded-lg p-4 shadow-2xl max-w-xs animate-fade-in"
            style={{ 
              backgroundColor: '#161B22',
              borderColor: `${COLORS.white}1a`
            }}
          >
            <p className="text-sm text-white/80 leading-relaxed">{definition}</p>
            {context && (
              <p className="text-xs text-white/50 mt-2 italic">{context}</p>
            )}
          </div>
        )}

        {isModalOpen && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setIsModalOpen(false)}
          >
            <div 
              className="bg-[#161B22] border border-white/10 rounded-2xl p-6 sm:p-8 max-w-lg w-full shadow-2xl animate-scaleIn"
              onClick={(e) => e.stopPropagation()}
              style={{ backgroundColor: '#161B22' }}
            >
              <div className="flex items-start justify-between mb-4">
                <h3 className="text-xl font-bold text-white">{term}</h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/10 transition-colors"
                  aria-label="Cerrar"
                >
                  <X className="w-5 h-5 text-white/60" />
                </button>
              </div>
              <p className="text-white/80 leading-relaxed mb-4">{definition}</p>
              {context && (
                <div className="bg-white/[0.03] rounded-lg p-4">
                  <p className="text-xs text-white/50 mb-1 uppercase tracking-wider">Contexto</p>
                  <p className="text-sm text-white/70 italic">{context}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Inline variant
  return (
    <div 
      className="inline-flex items-center gap-1 cursor-help border-b border-dashed border-white/30 hover:border-[#10B981] transition-colors"
      onMouseEnter={() => setIsTooltipVisible(true)}
      onMouseLeave={() => setIsTooltipVisible(false)}
      onClick={() => setIsModalOpen(true)}
      ref={triggerRef}
    >
      {term}
      <Info className="w-3 h-3 text-white/30 hover:text-[#10B981] transition-colors" />
      
      {isTooltipVisible && (
        <div
          ref={tooltipRef}
          className="fixed z-50 bg-[#161B22] border border-white/10 rounded-lg p-3 shadow-xl max-w-xs animate-fade-in"
          style={{ 
            backgroundColor: '#161B22',
            borderColor: `${COLORS.white}1a`
          }}
        >
          <p className="text-xs text-white/80 leading-relaxed">{definition}</p>
        </div>
      )}

      {isModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setIsModalOpen(false)}
        >
          <div 
            className="bg-[#161B22] border border-white/10 rounded-2xl p-6 sm:p-8 max-w-lg w-full shadow-2xl animate-scaleIn"
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#161B22' }}
          >
            <div className="flex items-start justify-between mb-4">
              <h3 className="text-xl font-bold text-white">{term}</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5 text-white/60" />
              </button>
            </div>
            <p className="text-white/80 leading-relaxed mb-4">{definition}</p>
            {context && (
              <div className="bg-white/[0.03] rounded-lg p-4">
                <p className="text-xs text-white/50 mb-1 uppercase tracking-wider">Contexto</p>
                <p className="text-sm text-white/70 italic">{context}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
