'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { ScrollReveal } from '@/components/interactive/ScrollReveal';
import { HoverCardTilt } from '@/components/interactive/HoverCardTilt';
import { CursorGlow } from '@/components/interactive/CursorReactive';
import { SmoothScroll } from '@/components/interactive/WheelPhysics';
import { AdaptiveGrid } from '@/components/interactive/AdaptiveGrid';
import { FluidCard } from '@/components/interactive/FluidCard';
import { ThemeSwitcher } from '@/components/interactive/ThemeSwitcher';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { HeroInnovation } from '@/components/sections/HeroInnovation';
import { InnovationMotorsShowcase } from '@/components/sections/InnovationMotorsShowcase';
import { EcosystemShowcase } from '@/components/sections/EcosystemShowcase';
import { SmartQuiz } from '@/components/sections/SmartQuiz';
import { ImpactCounter } from '@/components/sections/ImpactCounter';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { BenefitsPremium } from '@/components/sections/BenefitsPremium';
import { PricingReal } from '@/components/sections/PricingReal';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { RiskDisclaimer } from '@/components/sections/RiskDisclaimer';
import { ByeButLiveFeed } from '@/components/sections/ByeButLiveFeed';
import { useLandingMetrics } from '@/hooks/useLandingMetrics';
import { useLandingPredictor } from '@/hooks/useLandingPredictor';
import { useBehaviorTracking } from '@/hooks/useBehaviorTracking';
import { useNeuroHeatmap } from '@/hooks/useNeuroHeatmap';
import { SEGMENT_METADATA, type Segment } from '@/lib/segments';
import {
  OrganizationSchema,
  ProductSchema,
  FAQSchema,
  BreadcrumbSchema,
} from '@/components/seo/StructuredData';
import { LandingMetricsDashboard } from '@/components/dashboard/LandingMetricsDashboard';

const CinematicVideoBackground = dynamic(
  () =>
    import('@/components/sections/CinematicVideoBackground').then(
      (mod) => mod.CinematicVideoBackground
    ),
  { ssr: false }
);

const CinematicGamingPortal = dynamic(
  () =>
    import('@/components/sections/CinematicGamingPortal').then((mod) => mod.CinematicGamingPortal),
  { ssr: false }
);

const NeuroHeatmapOverlay = dynamic(
  () => import('@/components/dev/NeuroHeatmapOverlay').then((mod) => mod.NeuroHeatmapOverlay),
  { ssr: false }
);

// Performance: Lazy-load heavy components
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

type LandingSegment = Segment;

const SEGMENT_GROUPS = [
  { id: 'home', label: 'Hogar y educación', segments: ['families', 'schools'] },
  {
    id: 'organizations',
    label: 'Organizaciones',
    segments: ['enterprise', 'government', 'healthcare', 'retail', 'casino', 'office'],
  },
  {
    id: 'technology',
    label: 'Tecnología e impacto',
    segments: ['video-studio', 'tech-startups', 'web3', 'esg'],
  },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  segments: readonly Segment[];
}>;

// Loading skeleton for EsgCalculatorSection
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
  const [activeGroup, setActiveGroup] = useState<(typeof SEGMENT_GROUPS)[number]['id']>('home');

  const activeSegments = SEGMENT_GROUPS.find((group) => group.id === activeGroup)?.segments ?? [];
  const segments = activeSegments.map((segment) => ({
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
    <section
      id="segmentos"
      className="relative py-16 sm:py-24 bg-gradient-to-b from-[#050811] via-[#090d18] to-slate-900 border-t border-b border-white/5 overflow-hidden"
    >
      {/* Luz ambiental sutil de fondo */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[300px] bg-emerald-500/10 blur-[140px] pointer-events-none rounded-full" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 md:px-8 z-10">
        <div className="text-center mb-14">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 mb-4">
            Elegí Tu Experiencia
          </span>
          <h2
            id="segment-heading"
            className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight mb-4"
          >
            Tu Espacio, Tu Decisión
          </h2>
          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto font-normal">
            Explora las soluciones disponibles y elige la que corresponde a tu contexto.
          </p>
        </div>

        <div>
          <div className="mb-8 flex flex-wrap justify-center gap-2">
            {SEGMENT_GROUPS.map((group) => (
              <button
                key={group.id}
                type="button"
                aria-pressed={activeGroup === group.id}
                onClick={() => {
                  setActiveGroup(group.id);
                  segmentRefs.current = [];
                }}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  activeGroup === group.id
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                }`}
              >
                {group.label}
              </button>
            ))}
          </div>

          <div
            role="radiogroup"
            aria-labelledby="segment-heading"
            onKeyDown={handleKeyDown}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6"
          >
            {segments.map((segment, idx) => {
              const isSelected = selected === segment.id;
              const selectedInGroup = segments.some((item) => item.id === selected);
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
                  tabIndex={isSelected || (!selectedInGroup && idx === 0) ? 0 : -1}
                  className={`group relative p-6 rounded-3xl border text-left transition-all duration-300 backdrop-blur-xl focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:outline-none hover:-translate-y-1 hover:shadow-2xl ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-950/30 shadow-[0_0_40px_rgba(16,185,129,0.25)]'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="text-3xl p-3 rounded-2xl bg-white/[0.05] border border-white/10 group-hover:scale-110 transition-transform duration-300">
                      {segment.label.slice(0, 1)}
                    </div>
                    {isSelected && (
                      <span className="px-3 py-1 rounded-full text-[11px] font-semibold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30">
                        Activo
                      </span>
                    )}
                  </div>

                  <h3 className="text-xl font-bold text-white mb-2 tracking-tight group-hover:text-emerald-300 transition-colors">
                    {segment.label}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-400 group-hover:text-slate-300 transition-colors">
                    {segment.description}
                  </p>

                  <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-emerald-400 opacity-90 group-hover:translate-x-1 transition-transform">
                    <span>Ver esta experiencia</span>
                    <span aria-hidden="true">→</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function LandingPageClient() {
  const [selectedSegment, setSelectedSegment] = useState<LandingSegment | null>(null);
  const [showEsgOptional, setShowEsgOptional] = useState(false);
  const landingMetrics = useLandingMetrics();
  const {
    recommendations: landingRecommendations,
    recommendationBasis,
    fetchForSegment,
    usingFallback: predictorFallback,
    personalize,
    isLoading: predictorLoading,
  } = useLandingPredictor();
  const { insights } = useNeuroHeatmap();
  const { metrics: behaviorMetrics, resetTracking } = useBehaviorTracking({
    onBehaviorChange: (metrics) => {
      // Trigger personalization when behavior threshold is reached
      handleBehaviorPersonalize(metrics);
    },
    personalizeThreshold: 30, // Personalize every 30 seconds
    scrollThreshold: 0.5, // Personalize at 50% scroll depth
  });

  // Memoized segment selection handler
  const handleSegmentSelect = useCallback(
    (segment: LandingSegment) => {
      setSelectedSegment(segment);
      // Reset behavior tracking when segment changes
      resetTracking();
      // Scroll to top smoothly
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [resetTracking]
  );

  // Behavior-based personalization handler
  const handleBehaviorPersonalize = useCallback(
    async (metrics: any) => {
      console.log('[LandingPage] Behavior change detected:', metrics);

      // Call personalize endpoint with behavior metrics
      if (personalize) {
        const personalizationResult = await personalize({
          segment: selectedSegment || undefined,
          current_section: metrics.current_section,
          scroll_depth: metrics.scroll_depth,
          time_on_page: metrics.time_on_page,
        });

        if (personalizationResult) {
          console.log('[LandingPage] Personalization applied:', personalizationResult);
          // Apply personalization results dynamically
          // For example: show suggested content, adjust hero, etc.
        }
      }
    },
    [selectedSegment, personalize]
  );

  // Query the landing predictor with the active audience instead of a generic code-analysis context.
  useEffect(() => {
    void fetchForSegment(selectedSegment);
  }, [fetchForSegment, selectedSegment]);

  return (
    <main className="public-page antialiased relative">
      {/* Background Cinemático y Cuántico reactivo */}
      <CinematicVideoBackground segment={selectedSegment} />

      {/* Structured Data for SEO */}
      <OrganizationSchema />
      <ProductSchema />
      <FAQSchema />
      <BreadcrumbSchema />

      <UnfoldingHeader />
      <div className="fixed top-4 right-4 z-50">
        <ThemeSwitcher onThemeChange={(theme) => console.log('Theme changed:', theme)} />
      </div>
      <CursorGlow>
        <ScrollReveal>
          <HeroInnovation
            segment={selectedSegment}
            predictorSuggestion={landingRecommendations[0]?.action}
            predictorBasis={recommendationBasis}
            predictorLoading={predictorLoading}
            predictorFallback={predictorFallback}
          />
        </ScrollReveal>
      </CursorGlow>
      <ScrollReveal>
        <HoverCardTilt>
          <SegmentSelector selected={selectedSegment} onSelect={handleSegmentSelect} />
        </HoverCardTilt>
      </ScrollReveal>
      <SmoothScroll className="max-h-screen overflow-y-auto">
        {selectedSegment && (
          <>
            <CinematicGamingPortal segment={selectedSegment} />
            <BenefitsPremium segment={selectedSegment} />
            <SocialProofReal segment={selectedSegment} />
          </>
        )}
        {!selectedSegment && (
          <>
            <CinematicGamingPortal segment={null} />
            <BenefitsPremium segment={null} />
            <EcosystemShowcase
              segment={null}
              metrics={landingMetrics.metrics}
              isRealTime={landingMetrics.isRealTime}
            />
          </>
        )}
        <ScrollReveal>
          <AdaptiveGrid cols={{ mobile: 1, tablet: 2, desktop: 3, wide: 4 }} gap={6}>
            <FluidCard>
              <h3 className="text-xl font-bold text-white mb-2">Bienestar Digital</h3>
              <p className="text-slate-400">Control parental inteligente con IA predictiva</p>
            </FluidCard>
            <FluidCard>
              <h3 className="text-xl font-bold text-white mb-2">Productividad</h3>
              <p className="text-slate-400">Mejora de rendimiento empresarial con analytics</p>
            </FluidCard>
            <FluidCard>
              <h3 className="text-xl font-bold text-white mb-2">ESG Reporting</h3>
              <p className="text-slate-400">Certificaciones automáticas de impacto ambiental</p>
            </FluidCard>
            <FluidCard>
              <h3 className="text-xl font-bold text-white mb-2">Blockchain</h3>
              <p className="text-slate-400">ByeBut Chain L1 con Proof-of-Impact</p>
            </FluidCard>
          </AdaptiveGrid>
        </ScrollReveal>
        <PricingReal segment={selectedSegment} />
        <SmartQuiz />
      </SmoothScroll>
      {selectedSegment && (
        <>
          <CinematicGamingPortal segment={selectedSegment} />
          <BenefitsPremium segment={selectedSegment} />
          <SocialProofReal segment={selectedSegment} />
        </>
      )}
      {!selectedSegment && (
        <>
          <CinematicGamingPortal segment={null} />
          <BenefitsPremium segment={null} />
          <EcosystemShowcase
            segment={null}
            metrics={landingMetrics.metrics}
            isRealTime={landingMetrics.isRealTime}
          />
        </>
      )}
      <PricingReal segment={selectedSegment} />
      <SmartQuiz />

      <FooterPremium segment={selectedSegment ?? undefined} />

      {/* Landing Metrics Dashboard - Development Only */}
      <LandingMetricsDashboard showInProduction={false} refreshInterval={60000} />

      {/* Neuro UX Insights & Heatmap Overlay */}
      <NeuroHeatmapOverlay insights={insights} />
    </main>
  );
}
