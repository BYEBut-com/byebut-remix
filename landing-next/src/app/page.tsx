/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Flujo simplificado de secciones:
 *
 * 1. Header          → navegación y login
 * 2. HeroPremium     → "¿Qué es ByeBut?" — hook inmediato, CTA único, neutral
 * 3. SegmentSelector → "¿Cuál es tu mejor opción?" — bifurcación: Familia | Empresa | Escuela
 * 4. BenefitsPremium → "¿Por qué ByeBut?" — beneficios contextualizados por segmento
 * 5. SmartQuiz       → "Cuestionario" — personalización breve
 * 6. ImpactCounter   → "¿Funciona?" — métricas reales de impacto
 * 7. EsgCalculatorSection (optional) → "Impacto Ambiental" — toggle para ver módulo opcional
 * 8. PricingReal     → "¿Cuánto cuesta?" — planes simples
 * 9. FooterPremium  → enlaces y legal
 *
 * Principios de diseño:
 * - Segment selector neutral al inicio (no hardcodeado a familias)
 * - Énfasis en bienestar digital como term umbrella
 * - ESG opcional y reposicionado (módulo add-on, no core)
 * - Métricas reales de impacto medible, no simulaciones
 * - Cada sección tiene un propósito claro para el usuario
 * - Navegación intuitiva a soluciones personalizadas
 */

'use client';

import { useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { HeroPremium } from '@/components/sections/HeroPremium';
import { EcosystemShowcase } from '@/components/sections/EcosystemShowcase';
import { SmartQuiz } from '@/components/sections/SmartQuiz';
import { ImpactCounter } from '@/components/sections/ImpactCounter';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { BenefitsPremium } from '@/components/sections/BenefitsPremium';
import { PricingReal } from '@/components/sections/PricingReal';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { RiskDisclaimer } from '@/components/sections/RiskDisclaimer';
import { useLandingMetrics } from '@/hooks/useLandingMetrics';
import { ALL_SEGMENTS, SEGMENT_METADATA, type Segment } from '@/lib/segments';

type LandingSegment = Segment;

// E1.1: Lazy-load EsgCalculatorSection with loading skeleton
const EsgCalculatorSection = dynamic(
  () =>
    import('@/components/sections/EsgCalculatorSection').then((mod) => ({
      default: mod.EsgCalculatorSection,
    })),
  {
    ssr: false,
    loading: () => <EsgCalculatorSkeleton />,
  }
);

// E1.1: Minimal loading skeleton for EsgCalculatorSection
function EsgCalculatorSkeleton() {
  return (
    <div
      className="h-96 animate-pulse bg-gradient-to-b from-slate-100 to-slate-50 rounded-lg"
      aria-label="Cargando sección de impacto ambiental"
    >
      <div className="p-8 space-y-4">
        <div className="h-8 bg-slate-200 rounded w-2/3" />
        <div className="space-y-3">
          <div className="h-4 bg-slate-200 rounded w-full" />
          <div className="h-4 bg-slate-200 rounded w-5/6" />
        </div>
      </div>
    </div>
  );
}

// E1.2: Segment selector with WCAG AA keyboard navigation and ARIA support
function SegmentSelector({
  selected,
  onSelect,
}: {
  selected: LandingSegment | null;
  onSelect: (segment: LandingSegment) => void;
}) {
  const segmentRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const segments = ALL_SEGMENTS.map((segment) => ({
    id: segment,
    label: SEGMENT_METADATA[segment].label,
    description: SEGMENT_METADATA[segment].description,
  }));

  const handleSelect = (segmentId: LandingSegment) => {
    onSelect(segmentId);
  };

  // E1.2: Keyboard navigation handler
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const currentIndex = segmentRefs.current.findIndex((ref) => ref?.contains(e.target as Node));
    if (currentIndex === -1) return;

    if (['ArrowRight', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % segments.length;
      segmentRefs.current[nextIndex]?.focus();
      handleSelect(segments[nextIndex].id);
    } else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const prevIndex = (currentIndex - 1 + segments.length) % segments.length;
      segmentRefs.current[prevIndex]?.focus();
      handleSelect(segments[prevIndex].id);
    }
  };

  return (
    <section className="relative py-16 sm:py-24 bg-gradient-to-b from-[#050811] via-[#090d18] to-slate-900 border-t border-b border-white/5 overflow-hidden">
      {/* Luz ambiental sutil de fondo */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[300px] bg-emerald-500/10 blur-[140px] pointer-events-none rounded-full" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 md:px-8 z-10">
        <div className="text-center mb-14">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 mb-4">
            Personalización Instantánea
          </span>
          <h2
            id="segment-heading"
            className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight mb-4"
          >
            ¿En qué espacio necesitas equilibrio?
          </h2>
          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto font-normal">
            Selecciona tu entorno para adaptar automáticamente las herramientas, métricas y límites
            a tus necesidades específicas.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="segment-heading"
          onKeyDown={handleKeyDown}
          className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8"
        >
          {segments.map((segment, idx) => {
            const isSelected = selected === segment.id;
            return (
              <button
                key={segment.id}
                ref={(el) => {
                  segmentRefs.current[idx] = el;
                }}
                onClick={() => handleSelect(segment.id)}
                role="radio"
                aria-checked={isSelected}
                aria-label={segment.description}
                tabIndex={isSelected || (!selected && idx === 0) ? 0 : -1}
                className={`group relative p-8 rounded-3xl border text-left transition-all duration-300 backdrop-blur-xl focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:outline-none hover:-translate-y-1 hover:shadow-2xl ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-950/30 shadow-[0_0_40px_rgba(16,185,129,0.25)]'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="text-4xl p-3 rounded-2xl bg-white/[0.05] border border-white/10 group-hover:scale-110 transition-transform duration-300">
                    {segment.label.split(' ')[0]}
                  </div>
                  {isSelected && (
                    <span className="px-3 py-1 rounded-full text-[11px] font-semibold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 animate-pulse">
                      Activo
                    </span>
                  )}
                </div>

                <h3 className="text-xl font-bold text-white mb-2 tracking-tight group-hover:text-emerald-300 transition-colors">
                  {segment.label.split(' ').slice(1).join(' ')}
                </h3>
                <p className="text-sm leading-relaxed text-slate-400 group-hover:text-slate-300 transition-colors">
                  {segment.description}
                </p>

                <div className="mt-6 flex items-center gap-2 text-xs font-semibold text-emerald-400 opacity-90 group-hover:translate-x-1 transition-transform">
                  <span>Ver funcionalidades</span>
                  <span>→</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function LandingPage() {
  const [selectedSegment, setSelectedSegment] = useState<LandingSegment | null>(null);
  const [showEsgOptional, setShowEsgOptional] = useState(false);
  const landingMetrics = useLandingMetrics();

  return (
    <main className="public-page antialiased">
      <HeaderSegmentedTheme segment={selectedSegment ?? undefined} />
      <HeroPremium
        segment={selectedSegment}
        metrics={landingMetrics.metrics}
        isRealTime={landingMetrics.isRealTime}
        onSegmentSelect={setSelectedSegment}
      />
      {selectedSegment && (
        <>
          <BenefitsPremium segment={selectedSegment} />
          <SocialProofReal segment={selectedSegment} />
          <PricingReal segment={selectedSegment} />
        </>
      )}
      {!selectedSegment && (
        <>
          <SegmentSelector selected={selectedSegment} onSelect={setSelectedSegment} />
          <BenefitsPremium segment={null} />
          <EcosystemShowcase
            segment={null}
            metrics={landingMetrics.metrics}
            isRealTime={landingMetrics.isRealTime}
          />
          <ImpactCounter
            metrics={landingMetrics.metrics}
            isRealTime={landingMetrics.isRealTime}
            connectionError={landingMetrics.connectionError}
          />
        </>
      )}
      <SmartQuiz />

      {/* ESG Optional Section - moved to end as add-on */}
      <section className="relative py-16 sm:py-20 md:py-28 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Mide Impacto Ambiental
              </h2>
              <p className="text-slate-600 mt-2">Diferenciador empresarial o bonus familiar</p>
            </div>
            <button
              onClick={() => setShowEsgOptional(!showEsgOptional)}
              className={`px-6 py-3 rounded-lg font-medium transition-all ${
                showEsgOptional
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
              aria-pressed={showEsgOptional}
            >
              {showEsgOptional ? 'Ocultar' : 'Ver módulo'}
            </button>
          </div>

          {showEsgOptional && <EsgCalculatorSection />}
        </div>
      </section>

      {/* Risk Disclaimer - Compliance */}
      <section className="relative py-12 bg-white border-t border-slate-100">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
          <RiskDisclaimer />
        </div>
      </section>

      <FooterPremium segment={selectedSegment ?? undefined} />
    </main>
  );
}
