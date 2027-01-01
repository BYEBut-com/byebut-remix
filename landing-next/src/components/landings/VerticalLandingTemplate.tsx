'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import ArchitectureSection from './ArchitectureSection';
import VerticalROICalculator from './VerticalROICalculator';
import VerticalPricingCards from './VerticalPricingCards';
import VerticalTrustBenefits from './VerticalTrustBenefits';
import CrossSectorNavigation from '@/components/sectors/CrossSectorNavigation';
import SectorInnovationHub from '@/components/sectors/SectorInnovationHub';
import { type Segment } from '@/lib/segments';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';
import { useInnovationPredictor } from '@/hooks/useInnovationPredictor';

interface ProblemPoint {
  title: string;
  description: string;
}

interface SolutionFeature {
  icon: string;
  title: string;
  description: string;
}

interface PricingTier {
  name: string;
  price: string | number;
  description: string;
  features: string[];
  ctaText?: string;
  ctaLink?: string;
}

interface VerticalLandingProps {
  segment: Segment;
  hero: {
    title: string;
    subtitle: string;
    ctaText: string;
    ctaLink: string;
    gradient?: string;
  };
  problem: {
    title: string;
    subtitle: string;
    points: ProblemPoint[];
  };
  solution: {
    title: string;
    subtitle: string;
    features: SolutionFeature[];
  };
  trustBenefits: {
    shortLabel: string;
    fullLabel: string;
  }[];
  roiCalculator?: {
    inputs: Record<string, any>;
    calculate: (values: Record<string, number>) => {
      savings: number;
      unit: string;
      timeframe: string;
      co2Savings?: number;
    };
  };
  pricing?: {
    tiers: PricingTier[];
  };
  architecture?: {
    cloudFirst?: boolean;
    onPrem?: boolean;
  };
  ctaFinal?: {
    title: string;
    subtitle: string;
    ctaText: string;
    ctaLink: string;
  };
  showCrossSectorNav?: boolean;
  showInnovationHub?: boolean;
  /** Vertical del legal gate para el aviso de acceso anticipado (pending). */
  legalVertical?: string;
}

export default function VerticalLandingTemplate({
  segment,
  hero,
  problem,
  solution,
  trustBenefits,
  roiCalculator,
  pricing,
  architecture,
  ctaFinal,
  showCrossSectorNav = true,
  showInnovationHub = false,
  legalVertical,
}: VerticalLandingProps) {
  const heroGradient = hero.gradient || GRADIENTS.enterprise.hero;

  // COHESIÓN: Integración con predictor de innovación para landings verticales
  const { fetchRecommendations } = useInnovationPredictor();

  useEffect(() => {
    // Fetch recommendations basadas en el segmento actual
    fetchRecommendations({ codebase_path: `landing_${segment}` });
  }, [segment, fetchRecommendations]);

  return (
    <main className="public-page dark bg-[#09090b]">
      {/* Legal gate: aviso de acceso anticipado si la vertical está pending */}
      <VerticalLegalNotice vertical={legalVertical ?? segment} />
      <HeaderSegmentedTheme segment={segment} />

      {/* Hero Section */}
      <section className={`bg-zinc-900 ${heroGradient} text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">{hero.title}</h1>
            <p className="text-xl text-blue-100 max-w-3xl mx-auto mb-8">{hero.subtitle}</p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href={hero.ctaLink}
                className="bg-lime-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-lime-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-lime-300 transition-colors"
              >
                {hero.ctaText}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className={`${SPACING.section} bg-zinc-900`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">{problem.title}</h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">{problem.subtitle}</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {problem.points.map((point, index) => (
              <div key={index} className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-6">
                <h3 className="text-xl font-semibold text-rose-300 mb-3">{point.title}</h3>
                <p className="text-zinc-300">{point.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Solution Section */}
      <section className={`${SPACING.section} bg-zinc-950`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">{solution.title}</h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">{solution.subtitle}</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {solution.features.map((feature, index) => (
              <div key={index} className="bg-zinc-900 rounded-lg p-6 shadow-md">
                <div className="text-3xl mb-3">{feature.icon}</div>
                <h3 className="text-lg font-semibold text-zinc-100 mb-2">{feature.title}</h3>
                <p className="text-zinc-400 text-sm">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust Benefits Section */}
      <VerticalTrustBenefits benefits={trustBenefits} />

      {/* Architecture Section */}
      {architecture && (
        <ArchitectureSection cloudFirst={architecture.cloudFirst} onPrem={architecture.onPrem} />
      )}

      {/* ROI Calculator */}
      {roiCalculator && (
        <VerticalROICalculator inputs={roiCalculator.inputs} calculate={roiCalculator.calculate} />
      )}

      {/* Pricing Section */}
      {pricing && <VerticalPricingCards tiers={pricing.tiers} />}

      {/* Trust + Social Proof */}
      <TrustBuilders segment={segment} />
      <SocialProofReal segment={segment || null} />

      {/* Innovation Hub */}
      {showInnovationHub && <SectorInnovationHub segment={segment} />}

      {/* Cross-Sector Navigation */}
      {showCrossSectorNav && <CrossSectorNavigation currentSegment={segment} />}

      {/* CTA Final */}
      {ctaFinal && (
        <section className={`${SPACING.section} bg-zinc-900 ${heroGradient} text-white`}>
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl font-bold mb-4">{ctaFinal.title}</h2>
            <p className="text-xl mb-8">{ctaFinal.subtitle}</p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href={ctaFinal.ctaLink}
                className="inline-block bg-lime-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-lime-400 transition-colors"
              >
                {ctaFinal.ctaText}
              </Link>
              {/* COHESIÓN: CTA contextual al dashboard del segmento */}
              <Link
                href={`/dashboard/${segment === 'families' ? 'family' : segment === 'schools' ? 'school' : segment === 'casino' ? 'eco-timing' : segment}`}
                className="inline-block bg-transparent border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 transition-colors"
              >
                Ver Demo Dashboard
              </Link>
            </div>
          </div>
        </section>
      )}

      <FooterPremium segment={segment} />
    </main>
  );
}
