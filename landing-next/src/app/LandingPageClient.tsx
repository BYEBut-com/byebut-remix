'use client';

/**
 * LandingPageClient — Rediseño "Editorial Viva + Vitrina Cinética" (Substack × Envato)
 *
 * Ritmo de bandas claro/oscuro con FooterPremium INTACTO al final:
 * 1. UnfoldingHeader (variant="editorial") → Papel Alabastro translúcido + bermellón
 * 2. HeroEditorialV2                      → #F6F3EC + buscador real + foto 4:5 + marquee #0F0E0D
 * 3. VitrinaShowcase                      → #0F0E0D (estilo Envato, tabs filtrables + mosaico)
 * 4. ThreePathsEditorial                  → #F6F3EC (estilo Substack, reemplaza duplicados)
 * 5. ProductSurfacesEditorial             → #EFEBE2 (Cloud / Agent / CLI, layout revista)
 * 6. HowItWorksStrip                      → #F6F3EC (3 pasos con numeración editorial gigante)
 * 7. CapabilitiesLedger                   → #0F0E0D (5 motores reales en filas interactivas)
 * 8. PricingEditorialV2                   → #F6F3EC (SSOT @byebut/pricing con tabs libres)
 * 9. FaqEditorialV2                       → #EFEBE2 (acordeón nativo <details>)
 * 10. FinalCTAEditorial + FooterPremium   → #0F0E0D (footer 100% intacto)
 */

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import '@/styles/landing-editorial.css';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { useBehaviorTracking } from '@/hooks/useBehaviorTracking';
import { usePointerTelemetry } from '@/hooks/usePointerTelemetry';
import { useLandingAnalytics } from '@/hooks/useLandingAnalytics';
import { useLandingContent } from '@/hooks/useLandingContent';
import { AnnouncementSlot } from '@/components/marketing/AnnouncementSlot';
import { ProductSchema, FAQSchema, BreadcrumbSchema } from '@/components/seo/StructuredData';
import { HeroEditorialV2 } from '@/components/sections/landing-v2/HeroEditorialV2';

const VitrinaShowcase = dynamic(() =>
  import('@/components/sections/landing-v2/VitrinaShowcase').then((m) => m.VitrinaShowcase)
);
const ThreePathsEditorial = dynamic(() =>
  import('@/components/sections/landing-v2/ThreePathsEditorial').then((m) => m.ThreePathsEditorial)
);
const ProductSurfacesEditorial = dynamic(() =>
  import('@/components/sections/landing-v2/ProductSurfacesEditorial').then(
    (m) => m.ProductSurfacesEditorial
  )
);
const HowItWorksStrip = dynamic(() =>
  import('@/components/sections/landing-v2/HowItWorksStrip').then((m) => m.HowItWorksStrip)
);
const CapabilitiesLedger = dynamic(() =>
  import('@/components/sections/landing-v2/CapabilitiesLedger').then((m) => m.CapabilitiesLedger)
);
const PricingEditorialV2 = dynamic(() =>
  import('@/components/sections/landing-v2/PricingEditorialV2').then((m) => m.PricingEditorialV2)
);
const FaqEditorialV2 = dynamic(() =>
  import('@/components/sections/landing-v2/FaqEditorialV2').then((m) => m.FaqEditorialV2)
);
const FinalCTAEditorial = dynamic(() =>
  import('@/components/sections/landing-v2/FinalCTAEditorial').then((m) => m.FinalCTAEditorial)
);
const StickyCTAEditorial = dynamic(() =>
  import('@/components/sections/landing-v2/StickyCTAEditorial').then((m) => m.StickyCTAEditorial)
);
const FooterPremium = dynamic(() =>
  import('@/components/sections/FooterPremium').then((m) => m.FooterPremium)
);

export default function LandingPageClient() {
  const { track, trackBehavior, trackSectionView, trackClick } = useLandingAnalytics(null);
  const { get: getLandingSection } = useLandingContent(null);
  const faqContent = getLandingSection('faq');

  const { metrics: behaviorMetrics } = useBehaviorTracking({
    onBehaviorChange: trackBehavior,
    personalizeThreshold: 30,
    scrollThreshold: 0.5,
  });

  usePointerTelemetry({
    track,
    getSection: () => behaviorMetrics.current_section,
  });

  useEffect(() => {
    const SECTION_IDS = ['vitrina', 'experiencias', 'como-funciona', 'pricing', 'faq-home'];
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
      { threshold: 0.25 }
    );
    for (const id of SECTION_IDS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [trackSectionView]);

  // Evita flashes blancos o bordes incorrectos al hacer overscroll.
  useEffect(() => {
    const previous = document.body.style.backgroundColor;
    document.body.style.backgroundColor = '#F6F3EC';
    return () => {
      document.body.style.backgroundColor = previous;
    };
  }, []);

  return (
    <main className="landing-editorial public-page antialiased relative min-h-screen">
      {/* Structured Data SEO (Organization/WebSite viven en layout.tsx) */}
      <ProductSchema />
      <FAQSchema content={faqContent} />
      <BreadcrumbSchema />

      <UnfoldingHeader variant="editorial" />
      <AnnouncementSlot segment={null} />

      <div className="relative z-10">
        <HeroEditorialV2 />
        <VitrinaShowcase />
        <ThreePathsEditorial onSelect={(id) => trackClick('experience-card', id)} />
        <ProductSurfacesEditorial />
        <HowItWorksStrip />
        <CapabilitiesLedger />
        <PricingEditorialV2 segment={null} />
        <FaqEditorialV2 content={faqContent} />
      </div>

      {/* Cierre monumental + FooterPremium INTACTO sobre fondo obsidiana (#0F0E0D) */}
      <div className="le-band-obsidian relative z-10">
        <FinalCTAEditorial />
        <FooterPremium />
      </div>

      <StickyCTAEditorial />
    </main>
  );
}
