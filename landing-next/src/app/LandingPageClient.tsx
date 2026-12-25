'use client';

import { useEffect } from 'react';
import { applyCraftTheme, useMotionObservability } from '@/lib/motion-craft';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { ScrollReveal } from '@/components/interactive/ScrollReveal';
import { useBehaviorTracking } from '@/hooks/useBehaviorTracking';
import { usePointerTelemetry } from '@/hooks/usePointerTelemetry';
import { useLandingAnalytics } from '@/hooks/useLandingAnalytics';
import { useLandingContent } from '@/hooks/useLandingContent';
import { AnnouncementSlot } from '@/components/marketing/AnnouncementSlot';
import { StickyCTA } from '@/components/sections/StickyCTA';
import { ProductSchema, FAQSchema, BreadcrumbSchema } from '@/components/seo/StructuredData';
import { Home, Building2, Terminal, ArrowRight } from 'lucide-react';

// Secciones below-the-fold: code-splitting con SSR (default) — el HTML se
// sigue renderizando en servidor para SEO, pero el JS se baja/evalúa en
// chunks separados, reduciendo el main-thread del arranque (Lighthouse TBT/TTI).
const HeroAgentOrchestrator = dynamic(() =>
  import('@/components/sections/HeroAgentOrchestrator').then((m) => m.HeroAgentOrchestrator)
);
import { IntentNavigator } from '@/components/interactive/IntentNavigator';
import {
  RevealOnScroll,
  ScrollProgressBar,
  SpotlightBentoCard,
} from '@/components/interactive/MotionPrimitives';
const ProductsSurface = dynamic(() =>
  import('@/components/sections/ProductsSurface').then((m) => m.ProductsSurface)
);
const EcosystemCatalog = dynamic(() =>
  import('@/components/sections/EcosystemCatalog').then((m) => m.EcosystemCatalog)
);
const PlatformFeatures = dynamic(() =>
  import('@/components/sections/PlatformFeatures').then((m) => m.PlatformFeatures)
);
const HowItWorks = dynamic(() =>
  import('@/components/sections/HowItWorks').then((m) => m.HowItWorks)
);
const PricingReal = dynamic(() =>
  import('@/components/sections/PricingReal').then((m) => m.PricingReal)
);
const LandingFAQ = dynamic(() =>
  import('@/components/sections/LandingFAQ').then((m) => m.LandingFAQ)
);
const FooterPremium = dynamic(() =>
  import('@/components/sections/FooterPremium').then((m) => m.FooterPremium)
);

// Experiencias de entrada — el mismo motor (control + ahorro + soberanía)
// con un payoff distinto por audiencia. Cada card es una puerta real a una
// superficie del producto.
const EXPERIENCES = [
  {
    id: 'daily',
    label: 'Día a día',
    title: 'Para mi día a día',
    description:
      'Orden, límites y ahorro en casa: un solo lugar para tus dispositivos, tu tiempo y tu factura.',
    href: '/signup',
    cta: 'Empezar gratis',
    icon: Home,
  },
  {
    id: 'team',
    label: 'Equipos',
    title: 'Para mi equipo',
    description:
      'Soberanía de datos y eficiencia operativa medida: menos consumo, más control, evidencia real.',
    href: '/enterprise',
    cta: 'Conocer empresas',
    icon: Building2,
  },
  {
    id: 'builders',
    label: 'Builders',
    title: 'Para construir',
    description: 'Las mismas APIs, el CLI y los agentes para extender el ecosistema con lo tuyo.',
    href: '/developers',
    cta: 'Ver developers',
    icon: Terminal,
  },
] as const;

// Acento cromático por experiencia — rompe la monotonía esmeralda del
// resto de la página y refuerza que son tres caminos distintos.
const EXPERIENCE_ACCENTS: Record<
  string,
  {
    label: string;
    iconHover: string;
    iconIdle: string;
    titleHover: string;
    line: string;
    bar: string;
    cta: string;
  }
> = {
  daily: {
    label: 'text-emerald-400/80',
    iconHover: 'group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10',
    iconIdle: 'text-zinc-400 group-hover:text-emerald-400',
    titleHover: 'group-hover:text-emerald-300',
    line: 'bg-emerald-400/70',
    bar: 'group-hover:bg-emerald-400/60',
    cta: 'text-emerald-400',
  },
  team: {
    label: 'text-violet-400/80',
    iconHover: 'group-hover:border-violet-500/40 group-hover:bg-violet-500/10',
    iconIdle: 'text-zinc-400 group-hover:text-violet-300',
    titleHover: 'group-hover:text-violet-200',
    line: 'bg-violet-400/70',
    bar: 'group-hover:bg-violet-400/60',
    cta: 'text-violet-300',
  },
  builders: {
    label: 'text-cyan-400/80',
    iconHover: 'group-hover:border-cyan-500/40 group-hover:bg-cyan-500/10',
    iconIdle: 'text-zinc-400 group-hover:text-cyan-300',
    titleHover: 'group-hover:text-cyan-200',
    line: 'bg-cyan-400/70',
    bar: 'group-hover:bg-cyan-400/60',
    cta: 'text-cyan-300',
  },
};

export default function LandingPageClient() {
  useMotionObservability(true);

  useEffect(() => {
    applyCraftTheme('bento-telemetry');
  }, []);
  // Telemetría real: comportamiento + content store. Todo fire-and-forget
  // — la landing funciona igual si el backend está caído.
  const { track, trackBehavior, trackSectionView, trackClick } = useLandingAnalytics(null);
  const { get: getLandingSection } = useLandingContent(null);
  const faqContent = getLandingSection('faq');

  // Activa el tracking de comportamiento (estaba importado pero nunca
  // invocado — cero telemetría salía de la landing).
  const { metrics: behaviorMetrics } = useBehaviorTracking({
    onBehaviorChange: trackBehavior,
    personalizeThreshold: 30,
    scrollThreshold: 0.5,
  });

  // Telemetría agregada de puntero/scroll ("La Mano" data layer): solo
  // métricas agregadas, opt-out vía localStorage 'byebut_telemetry_optout'
  // o navigator.doNotTrack. Alimenta el endpoint intelligence/track.
  usePointerTelemetry({
    track,
    getSection: () => behaviorMetrics.current_section,
  });

  // Vista de sección por IntersectionObserver (sections clave de la home)
  useEffect(() => {
    const SECTION_IDS = ['experiencias', 'pricing', 'faq-home'];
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
    <main
      className="public-page antialiased relative bg-[#09090b] min-h-screen text-zinc-100"
      style={{
        // Imagen de fondo sutil: overlay oscuro ~94% sobre quantum-hand-atom
        backgroundImage:
          "linear-gradient(rgba(9,9,11,0.94), rgba(9,9,11,0.97)), url('/images/brand/quantum-hand-atom.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Structured Data for SEO — Organization/WebSite los emite el layout
          raíz (una sola vez, global). Acá solo los schemas propios de la
          landing para no duplicar JSON-LD. */}
      <ProductSchema />
      <FAQSchema content={faqContent} />
      <BreadcrumbSchema />

      <UnfoldingHeader />
      <ScrollProgressBar />
      {/* Publicidad propia no intrusiva — solo si NEXT_PUBLIC_ANNOUNCEMENTS=on */}
      <AnnouncementSlot segment={null} />
      <div className="relative z-10">
        {/* Hero: narrativa del ecosistema/agents */}
        <ScrollReveal>
          <HeroAgentOrchestrator />
          <RevealOnScroll delayMs={80}>
            <IntentNavigator />
          </RevealOnScroll>
        </ScrollReveal>

        {/* Experiencias: caminos de entrada (no verticales) */}
        <section
          id="experiencias"
          className="relative py-14 sm:py-20 bg-transparent border-t border-b border-zinc-800/60 overflow-hidden"
        >
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 md:px-8 z-10">
            <div className="text-center mb-10">
              <p className="text-xs font-medium text-emerald-400 tracking-wide mb-2">
                Un motor, tres formas de ganar
              </p>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-zinc-100 tracking-tight mb-3">
                El mismo control. El mismo ahorro.
              </h2>
              <p className="text-base sm:text-lg text-zinc-400 max-w-xl mx-auto font-normal">
                Control, ahorro medible y soberanía — elegí dónde empieza el tuyo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {EXPERIENCES.map((exp, idx) => {
                const Icon = exp.icon;
                const expVertical =
                  exp.id === 'daily' ? 'family' : exp.id === 'team' ? 'enterprise' : 'developers';
                const accent = EXPERIENCE_ACCENTS[exp.id];
                return (
                  <RevealOnScroll key={exp.id} delayMs={idx * 70}>
                    <SpotlightBentoCard
                      vertical={expVertical}
                      className="h-full surface-card rounded-xl border p-0"
                    >
                      <Link
                        href={exp.href}
                        onClick={() => trackClick('experience-card', exp.id)}
                        className="group relative block h-full p-6 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      >
                        {/* Acento superior que se dibuja en hover */}
                        <span
                          aria-hidden="true"
                          className={`absolute top-0 left-6 right-6 h-px ${accent.line} scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300`}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute -top-2.5 left-6 font-mono text-[10px] font-medium text-zinc-600 group-hover:text-emerald-500/80 transition-colors"
                        >
                          0{idx + 1}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`absolute left-0 top-4 bottom-4 w-[2px] rounded-full bg-transparent ${accent.bar} transition-all duration-300`}
                        />
                        <div className="flex items-center justify-between mb-4 pl-2">
                          <span className={`font-mono text-[11px] font-medium ${accent.label}`}>
                            {exp.label}
                          </span>
                          <div
                            className={`w-9 h-9 rounded-lg bg-zinc-950/60 border border-zinc-800 flex items-center justify-center transition-all duration-300 ${accent.iconHover}`}
                          >
                            <Icon className={`w-4 h-4 transition-colors ${accent.iconIdle}`} />
                          </div>
                        </div>
                        <h3
                          className={`font-display text-base font-bold text-zinc-100 mb-1.5 pl-2 tracking-tight transition-colors ${accent.titleHover}`}
                        >
                          {exp.title}
                        </h3>
                        <p className="text-xs leading-relaxed text-zinc-400 group-hover:text-zinc-300 transition-colors pl-2 mb-4">
                          {exp.description}
                        </p>
                        <div
                          className={`pl-2 flex items-center gap-1.5 text-[11px] font-semibold ${accent.cta} opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all`}
                        >
                          <span>{exp.cta}</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </div>
                      </Link>
                    </SpotlightBentoCard>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </section>

        {/* Cómo funciona — primero el loop de valor (3 pasos) antes del catálogo */}
        <ScrollReveal>
          <HowItWorks />
        </ScrollReveal>

        {/* Superficies de producto */}
        <ScrollReveal>
          <ProductsSurface />
        </ScrollReveal>

        {/* Qué hace por vos: los motores del ecosistema traducidos a
            beneficios de billetera (control, ahorro, soberanía) */}
        <ScrollReveal>
          <PlatformFeatures />
        </ScrollReveal>

        {/* Ecosistema: herramientas + soluciones por sector en una sola
            sección (antes eran dos secciones separadas — página más corta) */}
        <ScrollReveal>
          <EcosystemCatalog />
        </ScrollReveal>

        {/* Precios */}
        <ScrollReveal>
          <PricingReal segment={null} />
        </ScrollReveal>

        {/* FAQ */}
        <ScrollReveal>
          <LandingFAQ content={faqContent} />
        </ScrollReveal>
      </div>

      <div className="relative z-10">
        <FooterPremium />
      </div>

      {/* Barra de conversión sticky: aparece tras el hero, descartable */}
      <StickyCTA />
    </main>
  );
}
