'use client';

/**
 * PricingReal - Sección de precios de la home.
 *
 * Delega el render en PricingExplorer, que consume el SSOT @byebut/pricing
 * vía @/lib/pricing-view. Muestra la tabla de la audiencia activa
 * (personas, escuelas, organizaciones, ESG) con opción de cambiar.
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
      className="relative py-28 sm:py-36 bg-transparent text-zinc-100 overflow-hidden border-t border-zinc-800/60"
    >
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
          <span className="inline-block text-xs font-medium tracking-wide text-emerald-400 mb-4">
            INVERSIÓN CLARA & TRANSPARENTE
          </span>
          <h2 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold text-zinc-50 tracking-tight leading-[1.1]">
            ELEGÍ TU PLAN
          </h2>
          <p className="mt-4 text-base sm:text-lg text-zinc-300 font-light leading-relaxed">
            Planes directos, sin costos ocultos, con cancelación instantánea y precios que ya
            contemplan el ahorro que generás.
          </p>
        </div>

        {/* Home = narrativa centrada: solo planes personales, sin tabs
            de verticales. /pricing muestra todas las audiencias. */}
        <PricingExplorer segment={segment} audienceLock="families" />
      </div>
    </section>
  );
}
