'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { NeuroInsights } from '@/hooks/useNeuroHeatmap';

interface NeuroHeatmapOverlayProps {
  insights: NeuroInsights;
}

export function NeuroHeatmapOverlay({ insights }: NeuroHeatmapOverlayProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'h' || e.key === 'H')) {
        setVisible((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (process.env.NODE_ENV !== 'development') return null;

  if (!visible) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setVisible(true)}
          className="text-xs px-2.5 py-1 bg-black/60 hover:bg-black/80 text-emerald-400/80 border border-emerald-500/30 rounded backdrop-blur-md transition-all shadow-lg"
          title="Panel de depuración Neuro UX (Alt+H)"
          aria-label="Abrir panel de depuración Neuro UX"
        >
          Neuro UX demo: Alt+H
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {/* Visual Heatmap Nodes */}
      <div className="absolute inset-0">
        {insights.heatmap.map((pt, i) => (
          <div
            key={i}
            className="absolute rounded-full pointer-events-none -translate-x-1/2 -translate-y-1/2 blur-md transition-all duration-500"
            style={{
              left: `${pt.x * 100}%`,
              top: `${pt.y * 100}%`,
              width: `${Math.max(20, pt.intensity * 80)}px`,
              height: `${Math.max(20, pt.intensity * 80)}px`,
              background:
                pt.type === 'rage_click'
                  ? 'radial-gradient(circle, rgba(239, 68, 68, 0.8) 0%, transparent 70%)'
                  : pt.type === 'click'
                  ? 'radial-gradient(circle, rgba(59, 130, 246, 0.7) 0%, transparent 70%)'
                  : 'radial-gradient(circle, rgba(16, 185, 129, 0.5) 0%, transparent 70%)',
            }}
          />
        ))}
      </div>

      {/* Floating HUD Panel */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="fixed top-20 right-6 pointer-events-none bg-slate-950/90 border border-emerald-500/40 rounded-xl p-4 shadow-2xl backdrop-blur-xl text-white font-mono text-xs w-72 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Neuro UX · demo local
          </span>
          <button
            onClick={() => setVisible(false)}
            className="pointer-events-auto text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            aria-label="Cerrar panel de depuración Neuro UX"
          >
            ✕
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Interacción local:</span>
            <span className="text-emerald-400 font-bold">
              {(insights.attention_score * 100).toFixed(0)}%
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-slate-400">Señal heurística:</span>
            <span className="text-cyan-400 font-bold">
              {(insights.conversion_readiness * 100).toFixed(0)}%
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-slate-400">Umbral heurístico CTA:</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${
                insights.optimal_cta_timing
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {insights.optimal_cta_timing ? 'ACTIVO (PULSAR)' : 'ESPERA'}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-slate-400">Velocidad:</span>
            <span className="text-purple-400 capitalize">
              {insights.engagement_velocity}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <span className="text-slate-400 block mb-1">Siguiente sección sugerida:</span>
            <div className="text-emerald-300 font-medium truncate">
              {insights.recommended_next_section || 'HeroInnovation'}
            </div>
          </div>
          <p className="border-t border-slate-800 pt-2 text-[10px] leading-relaxed text-slate-400">
            Señales calculadas en este navegador; no son analíticas de visitas ni probabilidades de conversión.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
