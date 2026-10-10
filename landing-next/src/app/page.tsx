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
    <section className="relative py-12 sm:py-16 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
        <div className="text-center mb-12">
          <h2 id="segment-heading" className="text-2xl sm:text-3xl font-bold text-slate-900 mb-3">
            ¿Cuál es tu segmento?
          </h2>
          <p className="text-base sm:text-lg text-slate-600">
            Elige tu opción para ver funcionalidades específicas
          </p>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="segment-heading"
          onKeyDown={handleKeyDown}
          className="grid grid-cols-1 sm:grid-cols-3 gap-6"
        >
          {segments.map((segment, idx) => (
            <button
              key={segment.id}
              ref={(el) => {
                segmentRefs.current[idx] = el;
              }}
              onClick={() => handleSelect(segment.id)}
              role="radio"
              aria-checked={selected === segment.id}
              aria-label={segment.description}
              tabIndex={selected === segment.id || (!selected && idx === 0) ? 0 : -1}
              className={`p-6 rounded-2xl border-2 transition-all duration-300 text-left focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:outline-none ${
                selected === segment.id
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="text-3xl mb-3">{segment.label.split(' ')[0]}</div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                {segment.label.split(' ').slice(1).join(' ')}
              </h3>
              <p className="text-sm text-slate-600">{segment.description}</p>
            </button>
          ))}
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
              <p className="text-slate-600 mt-2">
                Diferenciador empresarial o bonus familiar
              </p>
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

      <FooterPremium segment={selectedSegment ?? undefined} />
    </main>
  );
}
