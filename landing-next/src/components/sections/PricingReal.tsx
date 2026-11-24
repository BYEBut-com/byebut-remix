'use client';

/**
 * PricingReal - Sección de precios de la home.
 *
 * Delega el render en PricingExplorer, que consume el SSOT @byebut/pricing
 * vía @/lib/pricing-view. Muestra la tabla completa según el segmento
 * elegido (familias, escuelas, organizaciones, ESG) con opción de cambiar.
 */

import type { Segment } from '@/lib/segments';
import { PricingExplorer } from './PricingExplorer';

interface PricingRealProps {
  segment?: Segment | null;
}

export function PricingReal({ segment }: PricingRealProps) {
  return (
    <section
      id="pricing"
      className="relative py-28 sm:py-36 bg-transparent text-white overflow-hidden border-t border-white/5"
    >
      {/* Background Ambient Aura */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-emerald-500/[0.04] blur-[150px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 mb-4">
            INVERSIÓN CLARA & TRANSPARENTE
          </span>
          <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase leading-[1.1]">
            ELEGÍ TU NIVEL DE BIENESTAR
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            Planes directos, sin costos ocultos, con cancelación instantánea y precios que ya
            contemplan el ahorro que generás.
          </p>
        </div>

        <PricingExplorer segment={segment} />
      </div>
    </section>
  );
}
