'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { ScrollReveal } from '@/components/interactive/ScrollReveal';
import { HeroInnovation } from '@/components/sections/HeroInnovation';
import { useBehaviorTracking } from '@/hooks/useBehaviorTracking';
import { useLandingAnalytics } from '@/hooks/useLandingAnalytics';
import { useLandingContent } from '@/hooks/useLandingContent';
import { ConciergeLayer } from '@/components/concierge/ConciergeLayer';
import { Avatar3D } from '@/components/avatar3d/Avatar3D';
import { avatarForSegment } from '@/components/concierge/avatars';
import { AnnouncementSlot } from '@/components/marketing/AnnouncementSlot';
import { SEGMENT_METADATA, type Segment } from '@/lib/segments';
import { ProductSchema, FAQSchema, BreadcrumbSchema } from '@/components/seo/StructuredData';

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
const HowItWorks = dynamic(() =>
  import('@/components/sections/HowItWorks').then((m) => m.HowItWorks)
);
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
      className="relative py-14 sm:py-20 bg-transparent border-t border-b border-zinc-800/60 overflow-hidden"
    >
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 md:px-8 z-10">
        <div className="text-center mb-10">
          <p className="text-xs font-medium text-emerald-400 tracking-wide mb-2">
            Elegí Tu Experiencia
          </p>
          <h2
            id="segment-heading"
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-zinc-100 tracking-tight mb-3"
          >
            Tu Espacio, Tu Decisión
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 max-w-xl mx-auto font-normal">
            Un camino para cada contexto. Tocá el que suene tuyo.
          </p>
        </div>

        <div>
          <div className="mb-6 flex flex-wrap justify-center gap-2">
            {SEGMENT_GROUPS.map((group) => (
              <button
                key={group.id}
                type="button"
                aria-pressed={activeGroup === group.id}
                onClick={() => {
                  setActiveGroup(group.id);
                  segmentRefs.current = [];
                }}
                className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  activeGroup === group.id
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300'
                    : 'border-zinc-700 bg-transparent text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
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
            className="flex flex-wrap justify-center gap-3 sm:gap-4"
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
                  className={`group relative p-5 rounded-xl border text-left transition-all duration-300 focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:outline-none hover:-translate-y-0.5 w-full sm:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)] xl:w-[calc(25%-12px)] ${
                    isSelected
                      ? 'border-emerald-500/60 bg-emerald-500/[0.07]'
                      : 'border-zinc-800 bg-zinc-900/40 hover:border-zinc-700 hover:bg-zinc-900/70'
                  }`}
                >
                  {/* Línea de energía lateral al hover/selección — microinteracción
                      sutil, sin saturar. */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-4 bottom-4 w-[2px] rounded-full transition-all duration-300 ${
                      isSelected ? 'bg-emerald-400' : 'bg-transparent group-hover:bg-emerald-400/40'
                    }`}
                  />

                  <div className="flex items-center justify-between mb-3 pl-2">
                    <span className="font-mono text-[11px] font-medium text-emerald-400/80">
                      {SEGMENT_METADATA[segment.id].label}
                    </span>
                    {isSelected && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-emerald-950 bg-emerald-400">
                        Activo
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-base font-bold text-zinc-100 mb-1.5 pl-2 tracking-tight group-hover:text-emerald-300 transition-colors">
                    {segment.label}
                  </h3>
                  <p className="text-xs leading-relaxed text-zinc-400 group-hover:text-zinc-300 transition-colors pl-2">
                    {segment.description}
                  </p>

                  <div className="mt-4 pl-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                    <span>Explorar</span>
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

  // Telemetría real: comportamiento + content store. Todo fire-and-forget
  // — la landing funciona igual si el backend está caído.
  const {
    trackBehavior,
    trackSectionView,
    trackClick,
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
    const SECTION_IDS = ['segmentos', 'beneficios', 'pricing', 'faq-home'];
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
    document.body.style.backgroundColor = '#09090b';
    return () => {
      document.body.style.backgroundColor = previous;
    };
  }, []);


  return (
    <main className="public-page antialiased relative bg-[#09090b] min-h-screen text-zinc-100">

      {/* Structured Data for SEO — Organization/WebSite los emite el layout
          raíz (una sola vez, global). Acá solo los schemas propios de la
          landing para no duplicar JSON-LD. */}
      <ProductSchema />
      <FAQSchema />
      <BreadcrumbSchema />

      <UnfoldingHeader />
      {/* Publicidad propia no intrusiva — solo si NEXT_PUBLIC_ANNOUNCEMENTS=on */}
      <AnnouncementSlot segment={selectedSegment} />
      <div className="relative z-10">
        <ScrollReveal>
          <HeroInnovation
            segment={selectedSegment}
            content={getLandingSection('hero')}
          />
        </ScrollReveal>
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
          <HowItWorks />
        </ScrollReveal>
        <ScrollReveal>
          <PricingReal segment={selectedSegment} />
        </ScrollReveal>
        <ScrollReveal>
          <LandingFAQ content={getLandingSection('faq')} />
        </ScrollReveal>
      </div>
      {/* FinalCTA eliminado: repetía el hero ("Tu tiempo vale oro") y
          sumaba un bloque genérico más al final del funnel. */}

      {/* Landing Concierge: el "mozo" que observa la sesión y sirve la
          acción correcta en el momento indicado (no intrusivo). */}
      <ConciergeLayer avatarId={avatarForSegment(selectedSegment)} />

      {/* Mascota 3D flotante y draggable — vive sobre toda la landing. */}
      <Avatar3D landing />

      <div className="relative z-10">
        <FooterPremium segment={selectedSegment ?? undefined} />
      </div>
    </main>
  );
}
