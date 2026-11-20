'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { ScrollReveal } from '@/components/interactive/ScrollReveal';
import { CursorGlow } from '@/components/interactive/CursorReactive';
import { HeroInnovation } from '@/components/sections/HeroInnovation';
import { useLandingPredictor } from '@/hooks/useLandingPredictor';
import { useBehaviorTracking } from '@/hooks/useBehaviorTracking';
import { useLandingAnalytics } from '@/hooks/useLandingAnalytics';
import { useLandingContent } from '@/hooks/useLandingContent';
import { ConciergeLayer } from '@/components/concierge/ConciergeLayer';
import { AnnouncementSlot } from '@/components/marketing/AnnouncementSlot';
import { SEGMENT_METADATA, type Segment } from '@/lib/segments';
import {
  OrganizationSchema,
  ProductSchema,
  FAQSchema,
  BreadcrumbSchema,
} from '@/components/seo/StructuredData';

// Secciones below-the-fold: code-splitting con SSR (default) — el HTML se
// sigue renderizando en servidor para SEO, pero el JS se baja/evalúa en
// chunks separados, reduciendo el main-thread del arranque (Lighthouse TBT/TTI).
const ProblemDark = dynamic(() =>
  import('@/components/sections/ProblemDark').then((m) => m.ProblemDark)
);
const BenefitsPremium = dynamic(() =>
  import('@/components/sections/BenefitsPremium').then((m) => m.BenefitsPremium)
);
const PricingReal = dynamic(() =>
  import('@/components/sections/PricingReal').then((m) => m.PricingReal)
);
const LandingFAQ = dynamic(() =>
  import('@/components/sections/LandingFAQ').then((m) => m.LandingFAQ)
);
const FinalCTA = dynamic(() => import('@/components/sections/FinalCTA').then((m) => m.FinalCTA));
const FooterPremium = dynamic(() =>
  import('@/components/sections/FooterPremium').then((m) => m.FooterPremium)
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
  const {
    recommendations: landingRecommendations,
    recommendationBasis,
    fetchForSegment,
    usingFallback: predictorFallback,
    isLoading: predictorLoading,
  } = useLandingPredictor();

  // Telemetría real: comportamiento + content store + recomendaciones
  // data-driven. Todo fire-and-forget — la landing funciona igual si el
  // backend está caído (fallbacks locales en cada hook).
  const {
    trackBehavior,
    trackSectionView,
    trackClick,
    recommendations: publicRecommendations,
    fetchRecommendations: fetchPublicRecommendations,
  } = useLandingAnalytics(selectedSegment);
  const { get: getLandingSection } = useLandingContent(selectedSegment);

  // Activa el tracking de comportamiento (estaba importado pero nunca
  // invocado — cero telemetría salía de la landing).
  useBehaviorTracking({
    onBehaviorChange: trackBehavior,
    personalizeThreshold: 30,
    scrollThreshold: 0.5,
  });

  // Vista de sección por IntersectionObserver (sections clave de la home)
  useEffect(() => {
    const SECTION_IDS = ['segmentos', 'beneficios', 'pricing', 'faq-home', 'empezar'];
    const seen = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !seen.has(entry.target.id)) {
            seen.add(entry.target.id);
            trackSectionView(entry.target.id);
          }
        }
      },
      { threshold: 0.3 }
    );
    for (const id of SECTION_IDS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [trackSectionView]);

  // Recomendaciones data-driven por engagement real (complementa al
  // predictor Rust basado en reglas; gana la fuente con datos reales).
  useEffect(() => {
    void fetchPublicRecommendations(selectedSegment);
  }, [fetchPublicRecommendations, selectedSegment]);

  const topPublicRec = publicRecommendations[0] || null;
  const heroSuggestion = topPublicRec
    ? `${topPublicRec.section}: ${topPublicRec.views} vistas, ${topPublicRec.clicks} clicks observados`
    : landingRecommendations[0]?.action;
  const heroBasis = topPublicRec ? 'real_engagement_data' : recommendationBasis;

  // Memoized segment selection handler
  const handleSegmentSelect = useCallback(
    (segment: LandingSegment) => {
      setSelectedSegment(segment);
      trackClick('segment-selector', segment);
      // Scroll to top smoothly
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [trackClick]
  );

  // Paint the canvas color on <body> while the landing is mounted so overscroll
  // and pre-paint flashes never expose the global white background.
  useEffect(() => {
    const previous = document.body.style.backgroundColor;
    document.body.style.backgroundColor = '#070A12';
    return () => {
      document.body.style.backgroundColor = previous;
    };
  }, []);

  // Query the landing predictor with the active audience instead of a generic code-analysis context.
  useEffect(() => {
    void fetchForSegment(selectedSegment);
  }, [fetchForSegment, selectedSegment]);

  return (
    <main className="public-page antialiased relative bg-[#070A12] min-h-screen">
      {/* Structured Data for SEO */}
      <OrganizationSchema />
      <ProductSchema />
      <FAQSchema />
      <BreadcrumbSchema />

      <UnfoldingHeader />
      {/* Publicidad propia no intrusiva — solo si NEXT_PUBLIC_ANNOUNCEMENTS=on */}
      <AnnouncementSlot segment={selectedSegment} />
      <CursorGlow>
        <ScrollReveal>
          <HeroInnovation
            segment={selectedSegment}
            predictorSuggestion={heroSuggestion}
            predictorBasis={heroBasis}
            predictorLoading={predictorLoading}
            predictorFallback={topPublicRec ? false : predictorFallback}
            content={getLandingSection('hero')}
          />
        </ScrollReveal>
      </CursorGlow>
      <ScrollReveal>
        <SegmentSelector selected={selectedSegment} onSelect={handleSegmentSelect} />
      </ScrollReveal>
      <ScrollReveal>
        <ProblemDark />
      </ScrollReveal>
      <ScrollReveal>
        <BenefitsPremium segment={selectedSegment} content={getLandingSection('benefits')} />
      </ScrollReveal>
      <ScrollReveal>
        <PricingReal segment={selectedSegment} />
      </ScrollReveal>
      <ScrollReveal>
        <LandingFAQ content={getLandingSection('faq')} />
      </ScrollReveal>
      <ScrollReveal>
        <FinalCTA content={getLandingSection('final_cta')} />
      </ScrollReveal>

      {/* Landing Concierge: el "mozo" que observa la sesión y sirve la
          acción correcta en el momento indicado (no intrusivo). */}
      <ConciergeLayer />

      <FooterPremium segment={selectedSegment ?? undefined} />
    </main>
  );
}
